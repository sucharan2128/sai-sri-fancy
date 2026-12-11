import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { db, seedInitialCatalog } from './server/db.ts';
import {
  clearAuthCookie,
  extractToken,
  hashOtp,
  hashPassword,
  saveUploadedImage,
  setAuthCookie,
  signPreviewGatewayOrder,
  signToken,
  verifyOriginForCookieMutation,
  verifyOtpHash,
  verifyPassword,
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature,
  verifyToken,
  type SessionPayload,
} from './server/security.ts';
import {
  ADMIN_WHATSAPP_DIGITS,
  ADMIN_WHATSAPP_DISPLAY,
  dispatchAdminWhatsAppMessage,
  formatCustomOrderWhatsAppMessage,
  formatOrderWhatsAppMessage,
} from './server/whatsapp.ts';
import type { CustomOrder, DeliveryAddress, Order, OrderItemSnapshot } from './src/types/index.ts';

seedInitialCatalog();

const PORT = Number(process.env.PORT || 3000);
const CUSTOMER_COOKIE = 'ssf_customer_token';
const ADMIN_COOKIE = 'ssf_admin_token';
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface AuthedRequest extends Request {
  customer?: SessionPayload;
  admin?: SessionPayload;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return digits;
}

function hydrateOrder(row: Record<string, unknown>): Order {
  return {
    id: Number(row.id),
    order_code: String(row.order_code),
    user_id: row.user_id !== null && row.user_id !== undefined ? Number(row.user_id) : null,
    customer_name: String(row.customer_name),
    customer_mobile: String(row.customer_mobile),
    customer_email: String(row.customer_email || ''),
    delivery_address: JSON.parse(String(row.delivery_address_json)) as DeliveryAddress,
    items: JSON.parse(String(row.items_json)) as OrderItemSnapshot[],
    subtotal: Number(row.subtotal),
    discount_amount: Number(row.discount_amount),
    total_amount: Number(row.total_amount),
    offer_code: row.offer_code ? String(row.offer_code) : null,
    payment_method: row.payment_method as 'COD' | 'ONLINE',
    payment_status: row.payment_status as Order['payment_status'],
    order_status: row.order_status as Order['order_status'],
    razorpay_order_id: row.razorpay_order_id ? String(row.razorpay_order_id) : null,
    razorpay_payment_id: row.razorpay_payment_id ? String(row.razorpay_payment_id) : null,
    whatsapp_status: String(row.whatsapp_status || 'Pending'),
    whatsapp_url: String(row.whatsapp_url || ''),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

function getAdminSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM admin_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

function setAdminSetting(key: string, value: string): void {
  db.prepare(
    'INSERT INTO admin_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

function getAdminCredentialsStatus(): {
  configured: boolean;
  envConfigured: boolean;
  adminEmail: string | null;
} {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  const envEmail = process.env.ADMIN_EMAIL?.trim() || 'admin@saisrifancy.in';
  if (envPass) {
    return { configured: true, envConfigured: true, adminEmail: envEmail };
  }
  const claimedHash = getAdminSetting('admin_password_hash');
  const claimedEmail = getAdminSetting('admin_email');
  return {
    configured: Boolean(claimedHash && claimedEmail),
    envConfigured: false,
    adminEmail: claimedEmail,
  };
}

function attachCustomerIfPresent(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractToken(req, CUSTOMER_COOKIE);
  const payload = verifyToken(token);
  if (payload && payload.role === 'customer') {
    req.customer = payload;
  }
  next();
}

function requireCustomer(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractToken(req, CUSTOMER_COOKIE);
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'customer') {
    res.status(401).json({ error: 'Please sign in to your customer account.' });
    return;
  }
  req.customer = payload;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractToken(req, ADMIN_COOKIE);
  const payload = verifyToken(token);
  if (!payload || payload.role !== 'admin') {
    res.status(403).json({ error: 'Administrator authentication required.' });
    return;
  }
  req.admin = payload;
  next();
}

function csrfGuard(req: Request, res: Response, next: NextFunction): void {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    if (!verifyOriginForCookieMutation(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
  }
  next();
}

function finalizePaidOrderAndNotify(orderId: number, razorpayPaymentId: string): Promise<Order> {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    throw new Error('Order not found.');
  }

  const existingOrder = hydrateOrder(row);
  if (existingOrder.payment_status === 'Paid') {
    return Promise.resolve(existingOrder);
  }

  // Decrement stock safely
  const decStock = db.prepare(
    'UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?'
  );
  for (const item of existingOrder.items) {
    decStock.run(item.quantity, item.productId);
  }

  db.prepare(
    `UPDATE orders
     SET payment_status = 'Paid',
         order_status = 'Confirmed',
         razorpay_payment_id = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(razorpayPaymentId, orderId);

  const updatedRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<
    string,
    unknown
  >;
  const updatedOrder = hydrateOrder(updatedRow);
  const msg = formatOrderWhatsAppMessage(updatedOrder);
  return dispatchAdminWhatsAppMessage(msg).then((wa) => {
    const waStatus = wa.sentViaApi ? 'Sent via WhatsApp Cloud API' : 'Ready (Click-to-Chat Fallback)';
    db.prepare('UPDATE orders SET whatsapp_status = ?, whatsapp_url = ? WHERE id = ?').run(
      waStatus,
      wa.whatsappUrl,
      orderId
    );
    return {
      ...updatedOrder,
      whatsapp_status: waStatus,
      whatsapp_url: wa.whatsappUrl,
    };
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);

  // Webhook endpoint MUST receive raw body for Razorpay HMAC verification
  app.post(
    '/api/webhooks/razorpay',
    express.raw({ type: 'application/json' }),
    async (req: Request, res: Response) => {
      try {
        const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
        const sigHeader = req.headers['x-razorpay-signature'];
        if (!webhookSecret || typeof sigHeader !== 'string') {
          res.status(400).json({ error: 'Webhook verification unavailable or signature missing.' });
          return;
        }
        const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body || ''));
        if (!verifyRazorpayWebhookSignature(rawBody, sigHeader, webhookSecret)) {
          res.status(401).json({ error: 'Invalid Razorpay webhook signature.' });
          return;
        }

        const event = JSON.parse(rawBody.toString('utf8')) as {
          event?: string;
          payload?: {
            payment?: {
              entity?: {
                id?: string;
                order_id?: string;
                status?: string;
              };
            };
          };
        };

        if (event.event === 'payment.captured' || event.event === 'order.paid') {
          const paymentEntity = event.payload?.payment?.entity;
          const rzpOrderId = paymentEntity?.order_id;
          const rzpPaymentId = paymentEntity?.id || `webhook_${Date.now()}`;
          if (rzpOrderId) {
            const orderRow = db
              .prepare('SELECT id FROM orders WHERE razorpay_order_id = ?')
              .get(rzpOrderId) as { id: number } | undefined;
            if (orderRow) {
              await finalizePaidOrderAndNotify(orderRow.id, rzpPaymentId);
            }
          }
        }
        res.json({ received: true });
      } catch (err) {
        res.status(500).json({ error: err instanceof Error ? err.message : 'Webhook processing failed' });
      }
    }
  );

  app.use(express.json({ limit: '5mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Public Health & Storefront
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, brand: 'SAI SRI FANCY' });
  });

  app.get('/api/storefront', (_req, res) => {
    const categories = db
      .prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC')
      .all();
    const products = db
      .prepare(
        `SELECT p.*, c.name AS category_name
         FROM products p
         LEFT JOIN categories c ON p.category_slug = c.slug
         WHERE p.is_active = 1
         ORDER BY p.id DESC`
      )
      .all();
    const offers = db.prepare('SELECT * FROM offers WHERE is_active = 1 ORDER BY id ASC').all();

    res.json({
      categories,
      products,
      offers,
      config: {
        brandName: 'SAI SRI FANCY',
        adminWhatsappDisplay: ADMIN_WHATSAPP_DISPLAY,
        adminWhatsappDigits: ADMIN_WHATSAPP_DIGITS,
        razorpayKeyId: process.env.RAZORPAY_KEY_ID?.trim() || null,
        razorpayConfigured: Boolean(
          process.env.RAZORPAY_KEY_ID?.trim() && process.env.RAZORPAY_KEY_SECRET?.trim()
        ),
        whatsappCloudConfigured: Boolean(
          process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() && process.env.WHATSAPP_ACCESS_TOKEN?.trim()
        ),
      },
    });
  });

  app.get('/api/products', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const section = typeof req.query.section === 'string' ? req.query.section.trim() : '';

    let sql = `
      SELECT p.*, c.name AS category_name
      FROM products p
      LEFT JOIN categories c ON p.category_slug = c.slug
      WHERE p.is_active = 1
    `;
    const params: Array<string | number | null> = [];

    if (category && category !== 'all') {
      sql += ' AND p.category_slug = ?';
      params.push(category);
    }
    if (section && section !== 'all') {
      sql += ' AND p.section_tag = ?';
      params.push(section);
    }
    if (q) {
      sql += ' AND (p.name LIKE ? OR p.description LIKE ? OR c.name LIKE ?)';
      const like = `%${q}%`;
      params.push(like, like, like);
    }

    sql += ' ORDER BY p.id DESC';
    const products = db.prepare(sql).all(...params);
    res.json({ products });
  });

  // Image Upload Endpoint (Product Photos & Custom Order Reference Images)
  app.post('/api/uploads', csrfGuard, (req, res) => {
    try {
      const { imageData } = req.body as { imageData?: string };
      if (!imageData) {
        res.status(400).json({ error: 'No image data provided.' });
        return;
      }
      const url = saveUploadedImage(imageData, UPLOADS_DIR);
      res.status(201).json({ url });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
    }
  });

  // Customer Authentication Routes
  app.post('/api/auth/register', csrfGuard, (req, res) => {
    const { name, email, mobile, password } = req.body as {
      name?: string;
      email?: string;
      mobile?: string;
      password?: string;
    };

    if (!name?.trim() || !email?.trim() || !mobile?.trim() || !password) {
      res.status(400).json({ error: 'Name, email, mobile number, and password are required.' });
      return;
    }

    const cleanEmail = normalizeEmail(email);
    const cleanMobile = normalizeMobile(mobile);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
      res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const existing = db
      .prepare('SELECT id, is_verified FROM users WHERE email = ? OR mobile = ?')
      .get(cleanEmail, cleanMobile) as { id: number; is_verified: number } | undefined;

    if (existing && existing.is_verified === 1) {
      res.status(409).json({ error: 'An account with this email or mobile number already exists.' });
      return;
    }

    const passwordHash = hashPassword(password);
    if (existing) {
      db.prepare('UPDATE users SET name = ?, email = ?, mobile = ?, password_hash = ? WHERE id = ?').run(
        name.trim(),
        cleanEmail,
        cleanMobile,
        passwordHash,
        existing.id
      );
    } else {
      db.prepare(
        'INSERT INTO users (name, email, mobile, password_hash, role, is_verified) VALUES (?, ?, ?, ?, ?, 0)'
      ).run(name.trim(), cleanEmail, cleanMobile, passwordHash, 'customer');
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const expiresAt = Math.floor(Date.now() / 1000) + 600;
    db.prepare('INSERT INTO otp_codes (identifier, code_hash, purpose, expires_at) VALUES (?, ?, ?, ?)').run(
      cleanMobile,
      hashOtp(otp),
      'register',
      expiresAt
    );

    res.status(201).json({
      message: 'OTP generated for mobile & email verification.',
      identifier: cleanMobile,
      previewOtp: process.env.OTP_PROVIDER ? undefined : otp,
    });
  });

  app.post('/api/auth/verify-otp', csrfGuard, (req, res) => {
    const { identifier, otp } = req.body as { identifier?: string; otp?: string };
    if (!identifier?.trim() || !otp?.trim()) {
      res.status(400).json({ error: 'Identifier and 6-digit OTP are required.' });
      return;
    }

    const cleanMobile = normalizeMobile(identifier);
    const cleanEmail = normalizeEmail(identifier);
    const user = db
      .prepare('SELECT id, name, email, mobile, role, is_verified, created_at FROM users WHERE mobile = ? OR email = ?')
      .get(cleanMobile, cleanEmail) as
      | {
          id: number;
          name: string;
          email: string;
          mobile: string;
          role: 'customer' | 'admin';
          is_verified: number;
          created_at: string;
        }
      | undefined;

    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const otpRow = db
      .prepare(
        `SELECT id, code_hash, expires_at FROM otp_codes
         WHERE (identifier = ? OR identifier = ?) AND purpose = 'register' AND used = 0
         ORDER BY id DESC LIMIT 1`
      )
      .get(user.mobile, user.email) as
      | { id: number; code_hash: string; expires_at: number }
      | undefined;

    if (!otpRow || otpRow.expires_at < nowSec || !verifyOtpHash(otp.trim(), otpRow.code_hash)) {
      res.status(400).json({ error: 'Invalid or expired verification OTP.' });
      return;
    }

    db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otpRow.id);
    db.prepare('UPDATE users SET is_verified = 1 WHERE id = ?').run(user.id);

    const token = signToken({ sub: user.id, email: user.email, role: 'customer' });
    setAuthCookie(res, CUSTOMER_COOKIE, token);
    res.json({
      token,
      user: { ...user, is_verified: 1 },
    });
  });

  app.post('/api/auth/resend-otp', csrfGuard, (req, res) => {
    const { identifier, purpose } = req.body as { identifier?: string; purpose?: 'register' | 'reset' };
    if (!identifier?.trim()) {
      res.status(400).json({ error: 'Email or mobile number is required.' });
      return;
    }
    const cleanMobile = normalizeMobile(identifier);
    const cleanEmail = normalizeEmail(identifier);
    const user = db
      .prepare('SELECT id, mobile, email FROM users WHERE mobile = ? OR email = ?')
      .get(cleanMobile, cleanEmail) as { id: number; mobile: string; email: string } | undefined;
    if (!user) {
      res.status(404).json({ error: 'No account found with that email or mobile number.' });
      return;
    }
    const otp = String(crypto.randomInt(100000, 999999));
    const expiresAt = Math.floor(Date.now() / 1000) + 600;
    db.prepare('INSERT INTO otp_codes (identifier, code_hash, purpose, expires_at) VALUES (?, ?, ?, ?)').run(
      user.mobile,
      hashOtp(otp),
      purpose === 'reset' ? 'reset' : 'register',
      expiresAt
    );
    res.json({
      message: 'A new 6-digit OTP has been sent.',
      identifier: user.mobile,
      previewOtp: process.env.OTP_PROVIDER ? undefined : otp,
    });
  });

  app.post('/api/auth/login', csrfGuard, (req, res) => {
    const { identifier, password } = req.body as { identifier?: string; password?: string };
    if (!identifier?.trim() || !password) {
      res.status(400).json({ error: 'Email/mobile and password are required.' });
      return;
    }

    const cleanMobile = normalizeMobile(identifier);
    const cleanEmail = normalizeEmail(identifier);
    const user = db
      .prepare(
        'SELECT id, name, email, mobile, password_hash, role, is_verified, created_at FROM users WHERE (email = ? OR mobile = ?) AND role = ?'
      )
      .get(cleanEmail, cleanMobile, 'customer') as
      | {
          id: number;
          name: string;
          email: string;
          mobile: string;
          password_hash: string;
          role: 'customer';
          is_verified: number;
          created_at: string;
        }
      | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email/mobile or password.' });
      return;
    }

    if (user.is_verified !== 1) {
      const otp = String(crypto.randomInt(100000, 999999));
      const expiresAt = Math.floor(Date.now() / 1000) + 600;
      db.prepare('INSERT INTO otp_codes (identifier, code_hash, purpose, expires_at) VALUES (?, ?, ?, ?)').run(
        user.mobile,
        hashOtp(otp),
        'register',
        expiresAt
      );
      res.status(403).json({
        error: 'Mobile/email verification required.',
        requiresOtp: true,
        identifier: user.mobile,
        previewOtp: process.env.OTP_PROVIDER ? undefined : otp,
      });
      return;
    }

    const token = signToken({ sub: user.id, email: user.email, role: 'customer' });
    setAuthCookie(res, CUSTOMER_COOKIE, token);
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        mobile: user.mobile,
        role: user.role,
        is_verified: user.is_verified,
        created_at: user.created_at,
      },
    });
  });

  app.post('/api/auth/forgot-password', csrfGuard, (req, res) => {
    const { identifier } = req.body as { identifier?: string };
    if (!identifier?.trim()) {
      res.status(400).json({ error: 'Please enter your registered email or mobile number.' });
      return;
    }
    const cleanMobile = normalizeMobile(identifier);
    const cleanEmail = normalizeEmail(identifier);
    const user = db
      .prepare('SELECT id, mobile, email FROM users WHERE email = ? OR mobile = ?')
      .get(cleanEmail, cleanMobile) as { id: number; mobile: string; email: string } | undefined;

    if (!user) {
      res.status(404).json({ error: 'No account found with that email or mobile number.' });
      return;
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const expiresAt = Math.floor(Date.now() / 1000) + 600;
    db.prepare('INSERT INTO otp_codes (identifier, code_hash, purpose, expires_at) VALUES (?, ?, ?, ?)').run(
      user.mobile,
      hashOtp(otp),
      'reset',
      expiresAt
    );

    res.json({
      message: 'Password reset OTP generated.',
      identifier: user.mobile,
      previewOtp: process.env.OTP_PROVIDER ? undefined : otp,
    });
  });

  app.post('/api/auth/reset-password', csrfGuard, (req, res) => {
    const { identifier, otp, newPassword } = req.body as {
      identifier?: string;
      otp?: string;
      newPassword?: string;
    };
    if (!identifier?.trim() || !otp?.trim() || !newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'Valid OTP and new password (6+ characters) are required.' });
      return;
    }

    const cleanMobile = normalizeMobile(identifier);
    const cleanEmail = normalizeEmail(identifier);
    const user = db
      .prepare('SELECT id, mobile, email FROM users WHERE email = ? OR mobile = ?')
      .get(cleanEmail, cleanMobile) as { id: number; mobile: string; email: string } | undefined;

    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const otpRow = db
      .prepare(
        `SELECT id, code_hash, expires_at FROM otp_codes
         WHERE (identifier = ? OR identifier = ?) AND purpose = 'reset' AND used = 0
         ORDER BY id DESC LIMIT 1`
      )
      .get(user.mobile, user.email) as
      | { id: number; code_hash: string; expires_at: number }
      | undefined;

    if (!otpRow || otpRow.expires_at < nowSec || !verifyOtpHash(otp.trim(), otpRow.code_hash)) {
      res.status(400).json({ error: 'Invalid or expired reset OTP.' });
      return;
    }

    db.prepare('UPDATE otp_codes SET used = 1 WHERE id = ?').run(otpRow.id);
    db.prepare('UPDATE users SET password_hash = ?, is_verified = 1 WHERE id = ?').run(
      hashPassword(newPassword),
      user.id
    );
    res.json({ message: 'Password updated successfully. You can now log in.' });
  });

  app.post('/api/auth/logout', csrfGuard, (_req, res) => {
    clearAuthCookie(res, CUSTOMER_COOKIE);
    res.json({ ok: true });
  });

  // Customer Profile, Addresses & Order History
  app.get('/api/customer/me', requireCustomer, (req: AuthedRequest, res) => {
    const user = db
      .prepare('SELECT id, name, email, mobile, role, is_verified, created_at FROM users WHERE id = ?')
      .get(req.customer!.sub);
    if (!user) {
      res.status(404).json({ error: 'Customer account not found.' });
      return;
    }
    const addresses = db
      .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
      .all(req.customer!.sub);
    const orderRows = db
      .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC')
      .all(req.customer!.sub);
    const customOrders = db
      .prepare('SELECT * FROM custom_orders WHERE user_id = ? ORDER BY id DESC')
      .all(req.customer!.sub);

    res.json({
      user,
      addresses,
      orders: orderRows.map((r) => hydrateOrder(r)),
      customOrders,
    });
  });

  app.put('/api/customer/profile', csrfGuard, requireCustomer, (req: AuthedRequest, res) => {
    const { name } = req.body as { name?: string };
    if (!name?.trim()) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name.trim(), req.customer!.sub);
    const updated = db
      .prepare('SELECT id, name, email, mobile, role, is_verified, created_at FROM users WHERE id = ?')
      .get(req.customer!.sub);
    res.json({ user: updated });
  });

  app.post('/api/customer/addresses', csrfGuard, requireCustomer, (req: AuthedRequest, res) => {
    const { full_name, mobile, line1, line2, city, state, pincode, is_default } = req.body as {
      full_name?: string;
      mobile?: string;
      line1?: string;
      line2?: string;
      city?: string;
      state?: string;
      pincode?: string;
      is_default?: boolean;
    };

    if (!full_name?.trim() || !mobile?.trim() || !line1?.trim() || !city?.trim() || !state?.trim() || !pincode?.trim()) {
      res.status(400).json({ error: 'Complete delivery address fields are required.' });
      return;
    }
    if (!/^\d{6}$/.test(pincode.trim())) {
      res.status(400).json({ error: 'Please enter a valid 6-digit Indian PIN code.' });
      return;
    }

    if (is_default) {
      db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(req.customer!.sub);
    }

    const result = db
      .prepare(
        `INSERT INTO addresses (user_id, full_name, mobile, line1, line2, city, state, pincode, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.customer!.sub,
        full_name.trim(),
        normalizeMobile(mobile),
        line1.trim(),
        (line2 || '').trim(),
        city.trim(),
        state.trim(),
        pincode.trim(),
        is_default ? 1 : 0
      );

    const created = db.prepare('SELECT * FROM addresses WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ address: created });
  });

  app.delete('/api/customer/addresses/:id', csrfGuard, requireCustomer, (req: AuthedRequest, res) => {
    const addressId = Number(req.params.id);
    db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(addressId, req.customer!.sub);
    res.json({ ok: true });
  });

  // Checkout & Online Payment Routes
  app.post('/api/orders/checkout', csrfGuard, attachCustomerIfPresent, async (req: AuthedRequest, res) => {
    try {
      const { items, deliveryAddress, paymentMethod, offerCode } = req.body as {
        items?: Array<{ productId: number; quantity: number }>;
        deliveryAddress?: DeliveryAddress;
        paymentMethod?: 'COD' | 'ONLINE';
        offerCode?: string;
      };

      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Your shopping cart is empty.' });
        return;
      }

      if (
        !deliveryAddress ||
        !deliveryAddress.fullName?.trim() ||
        !deliveryAddress.mobile?.trim() ||
        !deliveryAddress.line1?.trim() ||
        !deliveryAddress.city?.trim() ||
        !deliveryAddress.state?.trim() ||
        !deliveryAddress.pincode?.trim()
      ) {
        res.status(400).json({ error: 'Please provide a complete delivery address.' });
        return;
      }

      const cleanMobile = normalizeMobile(deliveryAddress.mobile);
      if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
        res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
        return;
      }
      if (!/^\d{6}$/.test(deliveryAddress.pincode.trim())) {
        res.status(400).json({ error: 'Please enter a valid 6-digit PIN code.' });
        return;
      }
      if (paymentMethod !== 'COD' && paymentMethod !== 'ONLINE') {
        res.status(400).json({ error: 'Select Cash on Delivery or Online Payment.' });
        return;
      }

      const snapshots: OrderItemSnapshot[] = [];
      let subtotal = 0;

      for (const reqItem of items) {
        const qty = Math.floor(Number(reqItem.quantity));
        if (!Number.isFinite(qty) || qty <= 0) {
          res.status(400).json({ error: 'Invalid product quantity.' });
          return;
        }
        const product = db
          .prepare('SELECT id, name, price, stock, image_url, is_active FROM products WHERE id = ?')
          .get(Number(reqItem.productId)) as
          | {
              id: number;
              name: string;
              price: number;
              stock: number;
              image_url: string;
              is_active: number;
            }
          | undefined;

        if (!product || product.is_active !== 1) {
          res.status(404).json({ error: 'One or more products are no longer available.' });
          return;
        }
        if (product.stock < qty) {
          res.status(400).json({ error: `Insufficient stock for ${product.name}. Only ${product.stock} left.` });
          return;
        }
        const lineTotal = product.price * qty;
        subtotal += lineTotal;
        snapshots.push({
          productId: product.id,
          name: product.name,
          price: product.price,
          quantity: qty,
          lineTotal,
          imageUrl: product.image_url,
        });
      }

      let discountAmount = 0;
      let appliedOfferCode: string | null = null;
      if (offerCode?.trim()) {
        const offer = db
          .prepare('SELECT * FROM offers WHERE UPPER(code) = UPPER(?) AND is_active = 1')
          .get(offerCode.trim()) as
          | { code: string; discount_percent: number; min_order: number }
          | undefined;
        if (offer && subtotal >= offer.min_order) {
          discountAmount = Math.round((subtotal * offer.discount_percent) / 100);
          appliedOfferCode = offer.code;
        }
      }

      const totalAmount = Math.max(1, subtotal - discountAmount);
      const nextNumRow = db.prepare('SELECT COALESCE(MAX(id), 0) + 1001 AS nextNum FROM orders').get() as {
        nextNum: number;
      };
      const orderCode = `#SSF${nextNumRow.nextNum}`;
      const cleanAddress: DeliveryAddress = {
        fullName: deliveryAddress.fullName.trim(),
        mobile: cleanMobile,
        email: (deliveryAddress.email || '').trim(),
        line1: deliveryAddress.line1.trim(),
        line2: (deliveryAddress.line2 || '').trim(),
        city: deliveryAddress.city.trim(),
        state: deliveryAddress.state.trim(),
        pincode: deliveryAddress.pincode.trim(),
      };

      const insertRes = db
        .prepare(
          `INSERT INTO orders
            (order_code, user_id, customer_name, customer_mobile, customer_email, delivery_address_json,
             items_json, subtotal, discount_amount, total_amount, offer_code, payment_method, payment_status, order_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          orderCode,
          req.customer?.sub ?? null,
          cleanAddress.fullName,
          cleanAddress.mobile,
          cleanAddress.email,
          JSON.stringify(cleanAddress),
          JSON.stringify(snapshots),
          subtotal,
          discountAmount,
          totalAmount,
          appliedOfferCode,
          paymentMethod,
          'Pending',
          paymentMethod === 'COD' ? 'Confirmed' : 'New'
        );

      const orderId = Number(insertRes.lastInsertRowid);

      if (paymentMethod === 'COD') {
        const decStock = db.prepare('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?');
        for (const item of snapshots) {
          decStock.run(item.quantity, item.productId);
        }

        const createdRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<
          string,
          unknown
        >;
        const order = hydrateOrder(createdRow);
        const msg = formatOrderWhatsAppMessage(order);
        const wa = await dispatchAdminWhatsAppMessage(msg);
        const waStatus = wa.sentViaApi ? 'Sent via WhatsApp Cloud API' : 'Ready (Click-to-Chat Fallback)';
        db.prepare('UPDATE orders SET whatsapp_status = ?, whatsapp_url = ? WHERE id = ?').run(
          waStatus,
          wa.whatsappUrl,
          orderId
        );

        res.status(201).json({
          order: { ...order, whatsapp_status: waStatus, whatsapp_url: wa.whatsappUrl },
          whatsapp: wa,
        });
        return;
      }

      // ONLINE PAYMENT: Create Razorpay Order on server
      const rzpKeyId = process.env.RAZORPAY_KEY_ID?.trim();
      const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
      const amountPaise = totalAmount * 100;

      if (rzpKeyId && rzpKeySecret) {
        const authBasic = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString('base64');
        const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authBasic}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: amountPaise,
            currency: 'INR',
            receipt: orderCode,
            notes: {
              order_code: orderCode,
              customer_name: cleanAddress.fullName,
              customer_mobile: cleanAddress.mobile,
            },
          }),
        });

        if (!rzpResponse.ok) {
          const errText = await rzpResponse.text();
          res.status(502).json({ error: `Payment gateway initialization failed: ${errText.slice(0, 120)}` });
          return;
        }

        const rzpData = (await rzpResponse.json()) as { id: string; amount: number; currency: string };
        db.prepare('UPDATE orders SET razorpay_order_id = ? WHERE id = ?').run(rzpData.id, orderId);
        const updatedRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<
          string,
          unknown
        >;

        res.status(201).json({
          order: hydrateOrder(updatedRow),
          gatewayMode: 'live',
          razorpayOrder: {
            id: rzpData.id,
            amount: rzpData.amount,
            currency: rzpData.currency,
            keyId: rzpKeyId,
          },
        });
        return;
      }

      // Gateway Preview Mode (when Razorpay keys are not yet configured in .env)
      const previewOrderId = `order_preview_${orderCode.replace('#', '')}_${Date.now()}`;
      const previewSignature = signPreviewGatewayOrder(previewOrderId, amountPaise);
      db.prepare('UPDATE orders SET razorpay_order_id = ? WHERE id = ?').run(previewOrderId, orderId);
      const updatedRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<
        string,
        unknown
      >;

      res.status(201).json({
        order: hydrateOrder(updatedRow),
        gatewayMode: 'preview',
        razorpayOrder: {
          id: previewOrderId,
          amount: amountPaise,
          currency: 'INR',
          previewToken: previewSignature,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Checkout failed.' });
    }
  });

  app.post('/api/payments/razorpay/verify', csrfGuard, async (req, res) => {
    try {
      const {
        orderId,
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        previewToken,
        paymentMethodDetail,
      } = req.body as {
        orderId?: number;
        razorpay_order_id?: string;
        razorpay_payment_id?: string;
        razorpay_signature?: string;
        previewToken?: string;
        paymentMethodDetail?: string;
      };

      if (!orderId || !razorpay_order_id) {
        res.status(400).json({ error: 'Missing payment verification details.' });
        return;
      }

      const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(Number(orderId)) as
        | Record<string, unknown>
        | undefined;
      if (!row || String(row.razorpay_order_id) !== razorpay_order_id) {
        res.status(404).json({ error: 'Matching order not found.' });
        return;
      }

      const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
      if (rzpKeySecret) {
        if (!razorpay_payment_id || !razorpay_signature) {
          res.status(400).json({ error: 'Missing Razorpay signature.' });
          return;
        }
        const valid = verifyRazorpaySignature(
          razorpay_order_id,
          razorpay_payment_id,
          razorpay_signature,
          rzpKeySecret
        );
        if (!valid) {
          db.prepare("UPDATE orders SET payment_status = 'Failed', updated_at = datetime('now') WHERE id = ?").run(
            Number(orderId)
          );
          res.status(400).json({ error: 'Payment signature verification failed.' });
          return;
        }
        const finalized = await finalizePaidOrderAndNotify(Number(orderId), razorpay_payment_id);
        res.json({ verified: true, order: finalized });
        return;
      }

      // Server-signed preview token verification when Razorpay keys are not yet configured
      const expectedPreviewToken = signPreviewGatewayOrder(
        razorpay_order_id,
        Number(row.total_amount) * 100
      );
      if (!previewToken || previewToken !== expectedPreviewToken) {
        res.status(400).json({ error: 'Invalid payment verification token.' });
        return;
      }
      const simulatedPaymentId = `pay_preview_${(paymentMethodDetail || 'upi').toLowerCase()}_${Date.now()}`;
      const finalized = await finalizePaidOrderAndNotify(Number(orderId), simulatedPaymentId);
      res.json({ verified: true, order: finalized });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Payment verification failed.' });
    }
  });

  app.get('/api/orders/track', (req, res) => {
    const orderCode = typeof req.query.orderCode === 'string' ? req.query.orderCode.trim().toUpperCase() : '';
    const mobile = typeof req.query.mobile === 'string' ? normalizeMobile(req.query.mobile) : '';

    if (!orderCode || !mobile) {
      res.status(400).json({ error: 'Provide both Order ID (e.g. #SSF1001) and mobile number.' });
      return;
    }

    const formattedCode = orderCode.startsWith('#') ? orderCode : `#${orderCode}`;
    const row = db
      .prepare('SELECT * FROM orders WHERE UPPER(order_code) = ? AND customer_mobile = ?')
      .get(formattedCode, mobile) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'No matching order found for that Order ID and mobile number.' });
      return;
    }

    res.json({ order: hydrateOrder(row) });
  });

  // Customized Orders Routes
  app.post('/api/custom-orders', csrfGuard, attachCustomerIfPresent, async (req: AuthedRequest, res) => {
    try {
      const {
        customerName,
        customerMobile,
        category,
        quantity,
        description,
        customizationDetails,
        requiredDate,
        referenceImageUrl,
      } = req.body as {
        customerName?: string;
        customerMobile?: string;
        category?: string;
        quantity?: number;
        description?: string;
        customizationDetails?: string;
        requiredDate?: string;
        referenceImageUrl?: string | null;
      };

      if (
        !customerName?.trim() ||
        !customerMobile?.trim() ||
        !category?.trim() ||
        !description?.trim() ||
        !customizationDetails?.trim() ||
        !requiredDate?.trim()
      ) {
        res.status(400).json({ error: 'Please complete all customization inquiry details.' });
        return;
      }

      const cleanMobile = normalizeMobile(customerMobile);
      if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
        res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
        return;
      }

      const qty = Math.max(1, Math.floor(Number(quantity) || 1));
      const nextNum = Number(
        (db.prepare('SELECT COALESCE(MAX(id), 0) + 501 AS nextNum FROM custom_orders').get() as { nextNum: number })
          .nextNum
      );
      const inquiryCode = `#CUST${nextNum}`;

      const insertRes = db
        .prepare(
          `INSERT INTO custom_orders
            (inquiry_code, user_id, customer_name, customer_mobile, category, quantity, description,
             customization_details, required_date, reference_image_url, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New')`
        )
        .run(
          inquiryCode,
          req.customer?.sub ?? null,
          customerName.trim(),
          cleanMobile,
          category.trim(),
          qty,
          description.trim(),
          customizationDetails.trim(),
          requiredDate.trim(),
          referenceImageUrl || null
        );

      const created = db
        .prepare('SELECT * FROM custom_orders WHERE id = ?')
        .get(Number(insertRes.lastInsertRowid)) as unknown as CustomOrder;

      const msg = formatCustomOrderWhatsAppMessage(created);
      const wa = await dispatchAdminWhatsAppMessage(msg);
      db.prepare('UPDATE custom_orders SET whatsapp_url = ? WHERE id = ?').run(
        wa.whatsappUrl,
        created.id
      );

      res.status(201).json({
        inquiry: { ...created, whatsapp_url: wa.whatsappUrl },
        whatsapp: wa,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to submit inquiry.' });
    }
  });

  // Separate Admin Authentication & Dashboard Routes
  app.get('/api/admin/status', (req, res) => {
    const creds = getAdminCredentialsStatus();
    const token = extractToken(req, ADMIN_COOKIE);
    const payload = verifyToken(token);
    res.json({
      configured: creds.configured,
      envConfigured: creds.envConfigured,
      loggedIn: Boolean(payload && payload.role === 'admin'),
      adminEmail: payload?.role === 'admin' ? payload.email : creds.adminEmail,
    });
  });

  app.post('/api/admin/bootstrap', csrfGuard, (req, res) => {
    const creds = getAdminCredentialsStatus();
    if (creds.configured) {
      res.status(409).json({ error: 'Administrator account is already configured.' });
      return;
    }

    const { email, password } = req.body as { email?: string; password?: string };
    if (!email?.trim() || !password || password.length < 8) {
      res.status(400).json({ error: 'Provide an admin email and password (minimum 8 characters).' });
      return;
    }

    const cleanEmail = normalizeEmail(email);
    setAdminSetting('admin_email', cleanEmail);
    setAdminSetting('admin_password_hash', hashPassword(password));

    const token = signToken({ sub: 0, email: cleanEmail, role: 'admin' });
    setAuthCookie(res, ADMIN_COOKIE, token);
    res.status(201).json({ token, adminEmail: cleanEmail });
  });

  app.post('/api/admin/login', csrfGuard, (req, res) => {
    const creds = getAdminCredentialsStatus();
    if (!creds.configured) {
      res.status(400).json({ error: 'Administrator account has not been set up yet.' });
      return;
    }

    const { email, password } = req.body as { email?: string; password?: string };
    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Admin email and password are required.' });
      return;
    }

    const cleanEmail = normalizeEmail(email);
    const envPass = process.env.ADMIN_PASSWORD?.trim();
    const envEmail = normalizeEmail(process.env.ADMIN_EMAIL?.trim() || 'admin@saisrifancy.in');

    if (envPass) {
      const passA = Buffer.from(password);
      const passB = Buffer.from(envPass);
      const passMatch = passA.length === passB.length && crypto.timingSafeEqual(passA, passB);
      if (cleanEmail !== envEmail || !passMatch) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }
      const token = signToken({ sub: 0, email: cleanEmail, role: 'admin' });
      setAuthCookie(res, ADMIN_COOKIE, token);
      res.json({ token, adminEmail: cleanEmail });
      return;
    }

    const storedEmail = getAdminSetting('admin_email');
    const storedHash = getAdminSetting('admin_password_hash');
    if (!storedEmail || !storedHash || cleanEmail !== storedEmail || !verifyPassword(password, storedHash)) {
      res.status(401).json({ error: 'Invalid administrator credentials.' });
      return;
    }

    const token = signToken({ sub: 0, email: cleanEmail, role: 'admin' });
    setAuthCookie(res, ADMIN_COOKIE, token);
    res.json({ token, adminEmail: cleanEmail });
  });

  app.post('/api/admin/logout', csrfGuard, (_req, res) => {
    clearAuthCookie(res, ADMIN_COOKIE);
    res.json({ ok: true });
  });

  app.get('/api/admin/dashboard', requireAdmin, (_req, res) => {
    const orderRows = db.prepare('SELECT * FROM orders ORDER BY id DESC').all();
    const orders = orderRows.map((r) => hydrateOrder(r));

    const kpis = {
      totalOrders: orders.length,
      newOrders: orders.filter((o) => o.order_status === 'New' || o.order_status === 'Confirmed').length,
      pendingOrders: orders.filter((o) =>
        ['New', 'Confirmed', 'Preparing', 'Shipped'].includes(o.order_status)
      ).length,
      completedOrders: orders.filter((o) => o.order_status === 'Completed').length,
      cancelledOrders: orders.filter((o) => o.order_status === 'Cancelled').length,
      totalSales: orders
        .filter((o) => o.order_status !== 'Cancelled')
        .reduce((sum, o) => sum + o.total_amount, 0),
    };

    const customers = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.mobile, u.is_verified, u.created_at,
                COUNT(o.id) AS order_count,
                COALESCE(SUM(CASE WHEN o.order_status != 'Cancelled' THEN o.total_amount ELSE 0 END), 0) AS total_spent
         FROM users u
         LEFT JOIN orders o ON o.user_id = u.id
         WHERE u.role = 'customer'
         GROUP BY u.id
         ORDER BY u.id DESC`
      )
      .all();

    const products = db
      .prepare(
        `SELECT p.*, c.name AS category_name
         FROM products p
         LEFT JOIN categories c ON p.category_slug = c.slug
         ORDER BY p.id DESC`
      )
      .all();
    const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, id ASC').all();
    const offers = db.prepare('SELECT * FROM offers ORDER BY id DESC').all();
    const customOrders = db.prepare('SELECT * FROM custom_orders ORDER BY id DESC').all();

    res.json({ kpis, customers, products, categories, offers, orders, customOrders });
  });

  // Admin Product CRUD
  app.post('/api/admin/products', csrfGuard, requireAdmin, (req, res) => {
    const { category_slug, name, description, price, original_price, stock, image_url, section_tag } =
      req.body as {
        category_slug?: string;
        name?: string;
        description?: string;
        price?: number;
        original_price?: number | null;
        stock?: number;
        image_url?: string;
        section_tag?: string;
      };

    if (!category_slug || !name?.trim() || !description?.trim() || Number(price) <= 0) {
      res.status(400).json({ error: 'Category, product name, description, and valid price are required.' });
      return;
    }

    const result = db
      .prepare(
        `INSERT INTO products (category_slug, name, description, price, original_price, stock, image_url, section_tag, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        category_slug,
        name.trim(),
        description.trim(),
        Math.round(Number(price)),
        original_price ? Math.round(Number(original_price)) : null,
        Math.max(0, Math.floor(Number(stock) || 0)),
        image_url?.trim() || '/src/assets/images/hero_sai_sri_fancy_1796996473540.jpg',
        section_tag || 'standard'
      );

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ product });
  });

  app.put('/api/admin/products/:id', csrfGuard, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const { category_slug, name, description, price, original_price, stock, image_url, section_tag, is_active } =
      req.body as {
        category_slug?: string;
        name?: string;
        description?: string;
        price?: number;
        original_price?: number | null;
        stock?: number;
        image_url?: string;
        section_tag?: string;
        is_active?: number;
      };

    if (!category_slug?.trim() || !name?.trim() || !description?.trim() || Number(price) <= 0) {
      res.status(400).json({ error: 'Category, product name, description, and valid price are required.' });
      return;
    }

    db.prepare(
      `UPDATE products
       SET category_slug = ?, name = ?, description = ?, price = ?, original_price = ?,
           stock = ?, image_url = ?, section_tag = ?, is_active = ?
       WHERE id = ?`
    ).run(
      category_slug.trim(),
      name.trim(),
      description.trim(),
      Math.round(Number(price)),
      original_price ? Math.round(Number(original_price)) : null,
      Math.max(0, Math.floor(Number(stock) || 0)),
      image_url?.trim() || '/src/assets/images/hero_sai_sri_fancy_1796996473540.jpg',
      section_tag || 'standard',
      is_active === 0 ? 0 : 1,
      id
    );

    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    res.json({ product });
  });

  app.delete('/api/admin/products/:id', csrfGuard, requireAdmin, (req, res) => {
    db.prepare('DELETE FROM products WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Admin Categories
  app.post('/api/admin/categories', csrfGuard, requireAdmin, (req, res) => {
    const { name, description } = req.body as { name?: string; description?: string };
    if (!name?.trim() || !description?.trim()) {
      res.status(400).json({ error: 'Category name and description are required.' });
      return;
    }
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const result = db
      .prepare('INSERT INTO categories (slug, name, description, sort_order) VALUES (?, ?, ?, 10)')
      .run(slug, name.trim(), description.trim());
    const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ category });
  });

  app.delete('/api/admin/categories/:id', csrfGuard, requireAdmin, (req, res) => {
    const cat = db.prepare('SELECT slug FROM categories WHERE id = ?').get(Number(req.params.id)) as
      | { slug: string }
      | undefined;
    if (!cat) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const count = Number(
      (db.prepare('SELECT COUNT(*) AS cnt FROM products WHERE category_slug = ?').get(cat.slug) as { cnt: number })
        .cnt
    );
    if (count > 0) {
      res.status(400).json({ error: 'Reassign or delete products in this category first.' });
      return;
    }
    db.prepare('DELETE FROM categories WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Admin Offers
  app.post('/api/admin/offers', csrfGuard, requireAdmin, (req, res) => {
    const { title, code, discount_percent, min_order, description } = req.body as {
      title?: string;
      code?: string;
      discount_percent?: number;
      min_order?: number;
      description?: string;
    };
    if (!title?.trim() || !code?.trim() || Number(discount_percent) <= 0) {
      res.status(400).json({ error: 'Offer title, coupon code, and discount percentage are required.' });
      return;
    }
    const result = db
      .prepare(
        'INSERT INTO offers (title, code, discount_percent, min_order, description, is_active) VALUES (?, ?, ?, ?, ?, 1)'
      )
      .run(
        title.trim(),
        code.trim().toUpperCase(),
        Math.min(90, Math.max(1, Math.round(Number(discount_percent)))),
        Math.max(0, Math.round(Number(min_order) || 0)),
        (description || '').trim()
      );
    const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ offer });
  });

  app.put('/api/admin/offers/:id', csrfGuard, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const { is_active } = req.body as { is_active?: number };
    db.prepare('UPDATE offers SET is_active = ? WHERE id = ?').run(is_active ? 1 : 0, id);
    const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(id);
    res.json({ offer });
  });

  app.delete('/api/admin/offers/:id', csrfGuard, requireAdmin, (req, res) => {
    db.prepare('DELETE FROM offers WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  });

  // Admin Order & Custom Order Management
  app.patch('/api/admin/orders/:id', csrfGuard, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const { order_status, payment_status } = req.body as {
      order_status?: Order['order_status'];
      payment_status?: Order['payment_status'];
    };
    if (order_status) {
      db.prepare("UPDATE orders SET order_status = ?, updated_at = datetime('now') WHERE id = ?").run(
        order_status,
        id
      );
    }
    if (payment_status) {
      db.prepare("UPDATE orders SET payment_status = ?, updated_at = datetime('now') WHERE id = ?").run(
        payment_status,
        id
      );
    }
    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown>;
    res.json({ order: hydrateOrder(updated) });
  });

  app.patch('/api/admin/custom-orders/:id', csrfGuard, requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const { status, admin_notes } = req.body as {
      status?: CustomOrder['status'];
      admin_notes?: string;
    };
    db.prepare('UPDATE custom_orders SET status = COALESCE(?, status), admin_notes = COALESCE(?, admin_notes) WHERE id = ?').run(
      status ?? null,
      admin_notes ?? null,
      id
    );
    const updated = db.prepare('SELECT * FROM custom_orders WHERE id = ?').get(id);
    res.json({ customOrder: updated });
  });

  // Mount Vite middleware in dev, or serve dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SAI SRI FANCY server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
