import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'saisrifancy.db'), {
  enableForeignKeyConstraints: true,
});

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    mobile TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer',
    is_verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS otp_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    identifier TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    purpose TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS addresses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    full_name TEXT NOT NULL,
    mobile TEXT NOT NULL,
    line1 TEXT NOT NULL,
    line2 TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL,
    state TEXT NOT NULL,
    pincode TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_slug TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    price INTEGER NOT NULL,
    original_price INTEGER,
    stock INTEGER NOT NULL DEFAULT 0,
    image_url TEXT NOT NULL,
    section_tag TEXT NOT NULL DEFAULT 'standard',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (category_slug) REFERENCES categories(slug) ON UPDATE CASCADE
  );

  CREATE TABLE IF NOT EXISTS offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    discount_percent INTEGER NOT NULL,
    min_order INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT NOT NULL UNIQUE,
    user_id INTEGER,
    customer_name TEXT NOT NULL,
    customer_mobile TEXT NOT NULL,
    customer_email TEXT NOT NULL DEFAULT '',
    delivery_address_json TEXT NOT NULL,
    items_json TEXT NOT NULL,
    subtotal INTEGER NOT NULL,
    discount_amount INTEGER NOT NULL DEFAULT 0,
    total_amount INTEGER NOT NULL,
    offer_code TEXT,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL DEFAULT 'Pending',
    order_status TEXT NOT NULL DEFAULT 'New',
    razorpay_order_id TEXT,
    razorpay_payment_id TEXT,
    whatsapp_status TEXT NOT NULL DEFAULT 'Pending',
    whatsapp_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS custom_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inquiry_code TEXT NOT NULL UNIQUE,
    user_id INTEGER,
    customer_name TEXT NOT NULL,
    customer_mobile TEXT NOT NULL,
    category TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    description TEXT NOT NULL,
    customization_details TEXT NOT NULL,
    required_date TEXT NOT NULL,
    reference_image_url TEXT,
    status TEXT NOT NULL DEFAULT 'New',
    admin_notes TEXT,
    whatsapp_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS admin_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

export function seedInitialCatalog(): void {
  const categoryCount = Number(
    (db.prepare('SELECT COUNT(*) AS cnt FROM categories').get() as { cnt: number }).cnt
  );

  if (categoryCount === 0) {
    const insertCategory = db.prepare(
      'INSERT INTO categories (slug, name, description, sort_order) VALUES (?, ?, ?, ?)'
    );
    insertCategory.run(
      'stationery-student-essentials',
      'Stationery & Student Essentials',
      'Pens, pencils, sharpeners, erasers, notebooks, school supplies, and drawing materials.',
      1
    );
    insertCategory.run(
      'ladies-fancy-items',
      "Ladies' Fancy Items",
      'Silk-thread bangles, lipsticks, jhumka earrings, beauty products, and bridal hair accessories.',
      2
    );
    insertCategory.run(
      'marriage-wedding-collections',
      'Marriage & Wedding Collections',
      'Handcrafted marriage coconut designs, bride & groom return gifts, and traditional wedding decor.',
      3
    );
    insertCategory.run(
      'vinayaka-chavithi-collections',
      'Vinayaka Chavithi Collections',
      'Handmade Vinayaka Chavithi Utti, braided silk canopies, brass bells, and festive decor.',
      4
    );
  }

  const productCount = Number(
    (db.prepare('SELECT COUNT(*) AS cnt FROM products').get() as { cnt: number }).cnt
  );

  if (productCount === 0) {
    const insertProduct = db.prepare(`
      INSERT INTO products
        (category_slug, name, description, price, original_price, stock, image_url, section_tag, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const seedProducts: Array<[string, string, string, number, number | null, number, string, string]> = [
      [
        'marriage-wedding-collections',
        'Royal Golden Zari Marriage Coconut Pair',
        'Hand-embellished South Indian auspicious wedding coconut pair wrapped in baby pink velvet, pearl garlands, and royal zari peacock motifs.',
        1450,
        1800,
        24,
        '/src/assets/images/cat_wedding_coconuts_1796996473464.jpg',
        'featured',
      ],
      [
        'ladies-fancy-items',
        'Kundan & Silk-Thread Bridal Bangle Set',
        'Handcrafted royal purple and baby pink raw-silk bangles studded with delicate gold-plated kundan stones and micro pearls (Set of 6).',
        680,
        850,
        42,
        '/src/assets/images/cat_ladies_fancy_1796996475215.jpg',
        'bestseller',
      ],
      [
        'vinayaka-chavithi-collections',
        'Handcrafted Braided Silk Vinayaka Chavithi Utti',
        'Traditional Ganesh Chaturthi hanging Utti canopy braided in royal purple, peach, and gold threads with antique brass bells and mango leaves.',
        1250,
        1550,
        18,
        '/src/assets/images/cat_vinayaka_utti_1796996475251.jpg',
        'festival',
      ],
      [
        'stationery-student-essentials',
        'Pastel Linen Hardcover Journal & Gold Pen Duo',
        'A5 stitched cream-paper notebook in lavender and peach linen paired with two weighted brass-finish 0.5mm gel pens.',
        390,
        490,
        65,
        '/src/assets/images/cat_stationery_essentials_1796996474594.jpg',
        'featured',
      ],
      [
        'marriage-wedding-collections',
        'Bride Return Gift Silk Potli Hamper (Set of 10)',
        'Royal purple and peach embroidered silk potli pouches with golden tassels, mini brass kumkum box, and gift tag customization.',
        2400,
        2950,
        15,
        '/src/assets/images/cat_return_gifts_1796996474871.jpg',
        'wedding',
      ],
      [
        'ladies-fancy-items',
        'Antique Temple Pearl Jhumka & Hair Pin Suite',
        'Matte gold temple-finish jhumka earrings paired with twin pearl-cluster bridal hair clips in a keepsake velvet box.',
        540,
        690,
        38,
        '/src/assets/images/cat_ladies_fancy_1796996475215.jpg',
        'new_arrival',
      ],
      [
        'stationery-student-essentials',
        'Student Brass Compass & Artist Pencil Box',
        'Precision brass-alloy geometry divider, wooden-handle sharpener, dust-free eraser, and 12 artist-grade colored pencils.',
        320,
        410,
        80,
        '/src/assets/images/cat_stationery_essentials_1796996474594.jpg',
        'bestseller',
      ],
      [
        'marriage-wedding-collections',
        'Groom Return Gift Sandalwood & Brass Box (Set of 10)',
        'Carved sheesham keepsake boxes with antique brass kumkum bowls, pocket mirror, and golden organza ribbon wrap.',
        2650,
        3200,
        12,
        '/src/assets/images/cat_return_gifts_1796996474871.jpg',
        'wedding',
      ],
      [
        'ladies-fancy-items',
        'Velvet Matte Rose Lip Tint & Kajal Studio Set',
        'Long-wear matte rose-berry lipstick in an engraved golden case paired with smudge-proof herbal kajal.',
        450,
        550,
        55,
        '/src/assets/images/cat_ladies_fancy_1796996475215.jpg',
        'new_arrival',
      ],
      [
        'marriage-wedding-collections',
        'Pearl & Gold Foil Kalyana Coconut Centerpiece',
        'Hand-painted gold leaf coconut finished with delicate ivory pearl lace for Muhurtham, Nalugu, and Talambralu rituals.',
        890,
        1100,
        30,
        '/src/assets/images/hero_sai_sri_fancy_1796996473540.jpg',
        'wedding',
      ],
      [
        'vinayaka-chavithi-collections',
        'Festive Brass Diya & Marigold Mandapam Garland Set',
        'Handcrafted ghungroo brass oil diya paired with reusable velvet marigold floral strings and golden mango leaf toran.',
        760,
        920,
        34,
        '/src/assets/images/hero_sai_sri_fancy_1796996473540.jpg',
        'festival',
      ],
      [
        'stationery-student-essentials',
        'Academic Exam Kit — Pens, Scale, Erasers & Grid Pad',
        'Complete student daily pack featuring 5 waterproof gel pens, 30cm brass-edged scale, 4 soft erasers, and 200-page ruled register.',
        260,
        340,
        110,
        '/src/assets/images/cat_stationery_essentials_1796996474594.jpg',
        'new_arrival',
      ],
    ];

    for (const p of seedProducts) {
      insertProduct.run(...p);
    }
  }

  const offerCount = Number(
    (db.prepare('SELECT COUNT(*) AS cnt FROM offers').get() as { cnt: number }).cnt
  );
  if (offerCount === 0) {
    const insertOffer = db.prepare(
      'INSERT INTO offers (title, code, discount_percent, min_order, description, is_active) VALUES (?, ?, ?, ?, ?, 1)'
    );
    insertOffer.run(
      'Festive Celebration Offer',
      'FESTIVE10',
      10,
      999,
      'Enjoy 10% off orders above ₹999 across festive and fancy collections.'
    );
    insertOffer.run(
      'Grand Wedding Bulk Savings',
      'WEDDING15',
      15,
      2999,
      'Save 15% on marriage coconut designs and return gift hampers above ₹2,999.'
    );
    insertOffer.run(
      'Welcome to SAI SRI FANCY',
      'WELCOME5',
      5,
      499,
      'Flat 5% welcome discount on stationery, bangles, and daily essentials above ₹499.'
    );
  }
}
