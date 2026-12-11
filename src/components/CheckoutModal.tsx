import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  MessageCircle,
  ShieldCheck,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Address, CartItem, Offer, Order, User } from '../types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

interface CheckoutModalProps {
  open: boolean;
  items: CartItem[];
  offers: Offer[];
  user: User | null;
  savedAddresses: Address[];
  onClose: () => void;
  onOrderComplete: (order: Order) => void;
}

export function CheckoutModal({
  open,
  items,
  offers,
  user,
  savedAddresses,
  onClose,
  onOrderComplete,
}: CheckoutModalProps) {
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Telangana');
  const [pincode, setPincode] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'ONLINE'>('ONLINE');
  const [offerCode, setOfferCode] = useState('');
  const [appliedOffer, setAppliedOffer] = useState<Offer | null>(null);
  const [offerError, setOfferError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  // Preview Gateway modal state (when RAZORPAY_KEY_ID is not yet configured in .env)
  const [previewGateway, setPreviewGateway] = useState<{
    order: Order;
    razorpayOrderId: string;
    previewToken: string;
    amountPaise: number;
  } | null>(null);
  const [previewChannel, setPreviewChannel] = useState<'UPI / Google Pay / PhonePe' | 'Debit / Credit Card' | 'NetBanking'>(
    'UPI / Google Pay / PhonePe'
  );

  useEffect(() => {
    if (!open) {
      setError('');
      setConfirmedOrder(null);
      setPreviewGateway(null);
      return;
    }
    if (user) {
      setFullName((prev) => prev || user.name);
      setMobile((prev) => prev || user.mobile);
      setEmail((prev) => prev || user.email);
    }
    const defaultAddr = savedAddresses.find((a) => a.is_default === 1) || savedAddresses[0];
    if (defaultAddr) {
      setFullName(defaultAddr.full_name);
      setMobile(defaultAddr.mobile);
      setLine1(defaultAddr.line1);
      setLine2(defaultAddr.line2 || '');
      setCity(defaultAddr.city);
      setStateName(defaultAddr.state);
      setPincode(defaultAddr.pincode);
    }
  }, [open, user, savedAddresses]);

  if (!open) return null;

  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const discountAmount =
    appliedOffer && subtotal >= appliedOffer.min_order
      ? Math.round((subtotal * appliedOffer.discount_percent) / 100)
      : 0;
  const totalAmount = Math.max(1, subtotal - discountAmount);

  const handleApplyCoupon = () => {
    setOfferError('');
    const code = offerCode.trim().toUpperCase();
    if (!code) {
      setAppliedOffer(null);
      return;
    }
    const found = offers.find((o) => o.code.toUpperCase() === code && o.is_active === 1);
    if (!found) {
      setAppliedOffer(null);
      setOfferError('Coupon code not found or inactive.');
      return;
    }
    if (subtotal < found.min_order) {
      setAppliedOffer(null);
      setOfferError(`Minimum order of ₹${found.min_order.toLocaleString('en-IN')} required for ${found.code}.`);
      return;
    }
    setAppliedOffer(found);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await apiRequest<{
        order: Order;
        gatewayMode?: 'live' | 'preview';
        razorpayOrder?: {
          id: string;
          amount: number;
          currency: string;
          keyId?: string;
          previewToken?: string;
        };
      }>('/api/orders/checkout', {
        method: 'POST',
        scope: user ? 'customer' : 'public',
        body: JSON.stringify({
          items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          deliveryAddress: {
            fullName,
            mobile,
            email,
            line1,
            line2,
            city,
            state: stateName,
            pincode,
          },
          paymentMethod,
          offerCode: appliedOffer?.code || undefined,
        }),
      });

      if (paymentMethod === 'COD') {
        setConfirmedOrder(res.order);
        onOrderComplete(res.order);
        setSubmitting(false);
        return;
      }

      if (res.gatewayMode === 'live' && res.razorpayOrder?.keyId && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: res.razorpayOrder.keyId,
          amount: res.razorpayOrder.amount,
          currency: res.razorpayOrder.currency,
          name: 'SAI SRI FANCY',
          description: `Order ${res.order.order_code}`,
          order_id: res.razorpayOrder.id,
          prefill: {
            name: fullName,
            email: email || undefined,
            contact: mobile,
          },
          theme: {
            color: '#4C1D95',
          },
          handler: async (response: {
            razorpay_payment_id: string;
            razorpay_order_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verified = await apiRequest<{ verified: boolean; order: Order }>(
                '/api/payments/razorpay/verify',
                {
                  method: 'POST',
                  body: JSON.stringify({
                    orderId: res.order.id,
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_signature: response.razorpay_signature,
                  }),
                }
              );
              setConfirmedOrder(verified.order);
              onOrderComplete(verified.order);
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Payment verification failed.');
            } finally {
              setSubmitting(false);
            }
          },
          modal: {
            ondismiss: () => {
              setSubmitting(false);
              setError('Payment window was closed before completion.');
            },
          },
        });
        rzp.open();
        return;
      }

      // Gateway Preview Mode (when Razorpay keys are not yet configured)
      if (res.razorpayOrder?.previewToken) {
        setPreviewGateway({
          order: res.order,
          razorpayOrderId: res.razorpayOrder.id,
          previewToken: res.razorpayOrder.previewToken,
          amountPaise: res.razorpayOrder.amount,
        });
        setSubmitting(false);
        return;
      }

      throw new Error('Online payment gateway script could not initialize.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order.');
      setSubmitting(false);
    }
  };

  const handleConfirmPreviewPayment = async () => {
    if (!previewGateway) return;
    setSubmitting(true);
    setError('');
    try {
      const verified = await apiRequest<{ verified: boolean; order: Order }>(
        '/api/payments/razorpay/verify',
        {
          method: 'POST',
          body: JSON.stringify({
            orderId: previewGateway.order.id,
            razorpay_order_id: previewGateway.razorpayOrderId,
            previewToken: previewGateway.previewToken,
            paymentMethodDetail: previewChannel,
          }),
        }
      );
      setPreviewGateway(null);
      setConfirmedOrder(verified.order);
      onOrderComplete(verified.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1E0B33]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Checkout"
    >
      <div className="bg-[#FFFDF9] rounded-2xl max-w-4xl w-full shadow-2xl border border-[#4C1D95]/15 overflow-hidden my-auto">
        <div className="px-6 py-4 bg-[#3B0764] text-[#FFFDF9] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-[#FCD34D]" />
            <h2 className="font-display text-lg font-semibold">
              {confirmedOrder
                ? `Order Confirmed — ${confirmedOrder.order_code}`
                : previewGateway
                  ? 'Razorpay Online Checkout Preview'
                  : 'SAI SRI FANCY — Secure Checkout'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#EDE9FE] hover:text-white hover:bg-white/10"
            aria-label="Close checkout"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmedOrder ? (
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4 bg-[#F5F0FF] p-5 rounded-xl border border-[#4C1D95]/15">
              <CheckCircle2 className="w-8 h-8 text-[#047857] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display text-xl font-bold text-[#241338]">
                  Thank you, {confirmedOrder.customer_name}!
                </h3>
                <p className="text-sm text-[#4A3563] mt-1">
                  Order <span className="font-mono font-semibold text-[#3B0764]">{confirmedOrder.order_code}</span> is{' '}
                  <strong>{confirmedOrder.order_status}</strong> · Payment:{' '}
                  <strong>
                    {confirmedOrder.payment_method === 'ONLINE' ? 'Online Payment' : 'Cash on Delivery'} (
                    {confirmedOrder.payment_status})
                  </strong>
                </p>
                <p className="text-xs text-[#6B4E8A] mt-1.5">
                  Admin WhatsApp Status (+91 8790234274): {confirmedOrder.whatsapp_status}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="p-4 rounded-xl border border-[#4C1D95]/10 bg-white space-y-2">
                <p className="font-semibold text-[#3B0764]">Items Ordered</p>
                {confirmedOrder.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-xs text-[#4A3563] tabular-nums">
                    <span>
                      {item.name} × {item.quantity}
                    </span>
                    <span className="font-mono">₹{item.lineTotal.toLocaleString('en-IN')}</span>
                  </div>
                ))}
                <div className="pt-2 border-t border-[#4C1D95]/10 flex justify-between font-semibold text-[#3B0764] tabular-nums">
                  <span>Total Paid / Payable</span>
                  <span className="font-mono">₹{confirmedOrder.total_amount.toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-[#4C1D95]/10 bg-white space-y-1.5">
                <p className="font-semibold text-[#3B0764]">Delivery Address</p>
                <p className="text-xs text-[#4A3563]">{confirmedOrder.delivery_address.fullName}</p>
                <p className="text-xs text-[#4A3563]">+91 {confirmedOrder.delivery_address.mobile}</p>
                <p className="text-xs text-[#4A3563]">
                  {confirmedOrder.delivery_address.line1}
                  {confirmedOrder.delivery_address.line2 ? `, ${confirmedOrder.delivery_address.line2}` : ''}
                </p>
                <p className="text-xs text-[#4A3563]">
                  {confirmedOrder.delivery_address.city}, {confirmedOrder.delivery_address.state} —{' '}
                  {confirmedOrder.delivery_address.pincode}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <a
                href={confirmedOrder.whatsapp_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Send Order Summary to Store WhatsApp (+91 8790234274)
              </a>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl border border-[#4C1D95]/25 text-sm font-semibold text-[#3B0764] hover:bg-[#F5F0FF]"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        ) : previewGateway ? (
          <div className="p-6 sm:p-8 max-w-xl mx-auto space-y-5">
            <div className="p-4 rounded-xl bg-[#FDF2F8] border border-[#DB2777]/20 text-xs text-[#831843]">
              Gateway Preview Mode is active because live Razorpay API credentials are not yet set in environment
              secrets. Completing this step performs real server-side HMAC signature verification.
            </div>

            <div className="p-5 rounded-xl border border-[#4C1D95]/15 bg-white space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#6B4E8A]">SAI SRI FANCY · {previewGateway.order.order_code}</p>
                  <p className="font-mono text-2xl font-bold text-[#3B0764] tabular-nums">
                    ₹{(previewGateway.amountPaise / 100).toLocaleString('en-IN')}
                  </p>
                </div>
                <ShieldCheck className="w-8 h-8 text-[#5B21B6]" />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#3B0764]">Choose Online Payment Method</p>
                {(['UPI / Google Pay / PhonePe', 'Debit / Credit Card', 'NetBanking'] as const).map((method) => (
                  <label
                    key={method}
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      previewChannel === method
                        ? 'border-[#5B21B6] bg-[#F5F0FF]'
                        : 'border-[#4C1D95]/15 hover:bg-[#FAF6F0]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="previewChannel"
                      checked={previewChannel === method}
                      onChange={() => setPreviewChannel(method)}
                      className="accent-[#5B21B6]"
                    />
                    <span className="text-sm font-medium text-[#241338]">{method}</span>
                  </label>
                ))}
              </div>

              {error && <p className="text-xs text-[#9F1239] font-medium">{error}</p>}

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmPreviewPayment}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-white text-sm font-semibold hover:from-[#3B0764] hover:to-[#5B21B6] disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Verify &amp; Complete Payment
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewGateway(null)}
                  className="px-4 py-3 rounded-xl border border-[#4C1D95]/20 text-sm text-[#4A3563] hover:bg-[#F5F0FF]"
                >
                  Back
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-5">
            <div className="lg:col-span-3 p-6 space-y-5 border-b lg:border-b-0 lg:border-r border-[#4C1D95]/10">
              {savedAddresses.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#3B0764] mb-1.5">
                    Use Saved Address
                  </label>
                  <select
                    onChange={(e) => {
                      const found = savedAddresses.find((a) => String(a.id) === e.target.value);
                      if (found) {
                        setFullName(found.full_name);
                        setMobile(found.mobile);
                        setLine1(found.line1);
                        setLine2(found.line2 || '');
                        setCity(found.city);
                        setStateName(found.state);
                        setPincode(found.pincode);
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#4C1D95]/20 bg-white text-sm"
                  >
                    {savedAddresses.map((addr) => (
                      <option key={addr.id} value={addr.id}>
                        {addr.full_name} — {addr.line1}, {addr.city} ({addr.pincode})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <h3 className="text-sm font-semibold text-[#3B0764] mb-3">Delivery Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name *"
                    className="px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 bg-white text-sm focus:outline-none focus:border-[#5B21B6]"
                  />
                  <input
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="10-Digit Mobile Number *"
                    className="px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 bg-white text-sm focus:outline-none focus:border-[#5B21B6]"
                  />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email Address (for receipt)"
                    className="sm:col-span-2 px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 bg-white text-sm focus:outline-none focus:border-[#5B21B6]"
                  />
                  <input
                    required
                    value={line1}
                    onChange={(e) => setLine1(e.target.value)}
                    placeholder="House / Flat No., Street, Area *"
                    className="sm:col-span-2 px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 bg-white text-sm focus:outline-none focus:border-[#5B21B6]"
                  />
                  <input
                    value={line2}
                    onChange={(e) => setLine2(e.target.value)}
                    placeholder="Landmark (Optional)"
                    className="sm:col-span-2 px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 bg-white text-sm focus:outline-none focus:border-[#5B21B6]"
                  />
                  <input
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City / Town *"
                    className="px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 bg-white text-sm focus:outline-none focus:border-[#5B21B6]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="State *"
                      className="px-3 py-2.5 rounded-lg border border-[#4C1D95]/20 bg-white text-sm focus:outline-none focus:border-[#5B21B6]"
                    />
                    <input
                      required
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="PIN Code *"
                      maxLength={6}
                      className="px-3 py-2.5 rounded-lg border border-[#4C1D95]/20 bg-white text-sm font-mono focus:outline-none focus:border-[#5B21B6]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[#3B0764] mb-3">Payment Method</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    className={`p-4 rounded-xl border cursor-pointer transition-all ${
                      paymentMethod === 'ONLINE'
                        ? 'border-[#5B21B6] bg-[#F5F0FF]'
                        : 'border-[#4C1D95]/15 bg-white hover:bg-[#FAF6F0]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#241338]">
                        <CreditCard className="w-4 h-4 text-[#5B21B6]" />
                        Online Payment
                      </span>
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === 'ONLINE'}
                        onChange={() => setPaymentMethod('ONLINE')}
                        className="accent-[#5B21B6]"
                      />
                    </div>
                    <p className="text-xs text-[#6B4E8A] mt-1.5">
                      UPI, Google Pay, PhonePe, Debit &amp; Credit Cards via Razorpay.
                    </p>
                  </label>

                  <label
                    className={`p-4 rounded-xl border cursor-pointer transition-all ${
                      paymentMethod === 'COD'
                        ? 'border-[#5B21B6] bg-[#F5F0FF]'
                        : 'border-[#4C1D95]/15 bg-white hover:bg-[#FAF6F0]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#241338]">
                        <Truck className="w-4 h-4 text-[#B45309]" />
                        Cash on Delivery
                      </span>
                      <input
                        type="radio"
                        name="paymentMethod"
                        checked={paymentMethod === 'COD'}
                        onChange={() => setPaymentMethod('COD')}
                        className="accent-[#5B21B6]"
                      />
                    </div>
                    <p className="text-xs text-[#6B4E8A] mt-1.5">
                      Pay in cash or UPI when your order arrives at your doorstep.
                    </p>
                  </label>
                </div>
              </div>
            </div>

            <div className="lg:col-span-2 p-6 bg-[#FAF6F0] flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-[#3B0764]">Order Summary</h3>

                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {items.map((item) => (
                    <div key={item.productId} className="flex justify-between text-xs text-[#4A3563] tabular-nums">
                      <span className="truncate pr-2">
                        {item.name} × {item.quantity}
                      </span>
                      <span className="font-mono font-medium shrink-0">
                        ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#4C1D95]/10">
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-3.5 h-3.5 text-[#6B4E8A] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={offerCode}
                        onChange={(e) => setOfferCode(e.target.value)}
                        placeholder="Promo code (e.g. FESTIVE10)"
                        className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#4C1D95]/20 bg-white text-xs uppercase font-mono"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      className="px-3 py-2 rounded-lg bg-[#EDE9FE] text-[#3B0764] text-xs font-semibold hover:bg-[#DDD6FE]"
                    >
                      Apply
                    </button>
                  </div>
                  {offerError && <p className="text-xs text-[#9F1239] mt-1">{offerError}</p>}
                  {appliedOffer && (
                    <p className="text-xs text-[#047857] mt-1 font-medium">
                      {appliedOffer.code} applied ({appliedOffer.discount_percent}% off)
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-[#4C1D95]/10 space-y-1.5 text-sm tabular-nums">
                  <div className="flex justify-between text-[#5E4B73]">
                    <span>Subtotal</span>
                    <span className="font-mono">₹{subtotal.toLocaleString('en-IN')}</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-[#047857]">
                      <span>Offer Discount</span>
                      <span className="font-mono">-₹{discountAmount.toLocaleString('en-IN')}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#5E4B73]">
                    <span>Shipping</span>
                    <span className="text-[#047857] font-medium">Complimentary</span>
                  </div>
                  <div className="pt-2 border-t border-[#4C1D95]/10 flex justify-between font-bold text-[#3B0764] text-base">
                    <span>Total Payable</span>
                    <span className="font-mono">₹{totalAmount.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {error && (
                  <p className="text-xs text-[#9F1239] bg-[#FFE4E6] px-3 py-2 rounded-lg font-medium">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-white text-sm font-semibold hover:from-[#3B0764] hover:to-[#5B21B6] shadow-md disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-all"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {paymentMethod === 'ONLINE'
                    ? `Pay ₹${totalAmount.toLocaleString('en-IN')} Online`
                    : `Confirm COD Order (₹${totalAmount.toLocaleString('en-IN')})`}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
