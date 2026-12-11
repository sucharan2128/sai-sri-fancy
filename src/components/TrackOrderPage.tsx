import React, { useState } from 'react';
import { Loader2, MessageCircle, PackageSearch } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { Order } from '../types';

export function TrackOrderPage() {
  const [orderCode, setOrderCode] = useState('');
  const [mobile, setMobile] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<Order | null>(null);

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOrder(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ order: Order }>(
        `/api/orders/track?orderCode=${encodeURIComponent(orderCode)}&mobile=${encodeURIComponent(mobile)}`
      );
      setOrder(res.order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to find order.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <div className="text-center space-y-2">
        <h1 className="font-display text-3xl font-bold text-[#3B0764]">Track Your Order</h1>
        <p className="text-sm text-[#4A3563]">
          Enter your Order ID (e.g. #SSF1001) and registered 10-digit mobile number to check live status.
        </p>
      </div>

      <form
        onSubmit={handleTrack}
        className="bg-white rounded-2xl border border-[#4C1D95]/15 p-6 grid grid-cols-1 sm:grid-cols-3 gap-3 shadow-sm"
      >
        <input
          required
          value={orderCode}
          onChange={(e) => setOrderCode(e.target.value)}
          placeholder="Order ID (#SSF1001)"
          className="px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm font-mono uppercase"
        />
        <input
          required
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          placeholder="10-Digit Mobile Number"
          className="px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold hover:bg-[#3B0764]"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackageSearch className="w-4 h-4" />}
          Check Status
        </button>
      </form>

      {error && (
        <p className="text-sm text-center text-[#9F1239] bg-[#FFE4E6] py-3 px-4 rounded-xl">{error}</p>
      )}

      {order && (
        <div className="bg-white rounded-2xl border border-[#4C1D95]/15 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#4C1D95]/10">
            <div>
              <p className="font-mono text-lg font-bold text-[#3B0764]">{order.order_code}</p>
              <p className="text-xs text-[#6B4E8A]">
                Placed on {new Date(order.created_at).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="text-right text-xs font-semibold text-[#3B0764]">
              <p>Order Status: {order.order_status}</p>
              <p className="text-[#6B4E8A]">
                {order.payment_method === 'ONLINE' ? 'Online Payment' : 'Cash on Delivery'} ·{' '}
                {order.payment_status}
              </p>
            </div>
          </div>

          <div className="space-y-1.5 text-sm">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex justify-between tabular-nums text-[#4A3563]">
                <span>
                  {item.name} × {item.quantity}
                </span>
                <span className="font-mono">₹{item.lineTotal.toLocaleString('en-IN')}</span>
              </div>
            ))}
            <div className="pt-2 border-t border-[#4C1D95]/10 flex justify-between font-bold text-[#3B0764] tabular-nums">
              <span>Total Amount</span>
              <span className="font-mono">₹{order.total_amount.toLocaleString('en-IN')}</span>
            </div>
          </div>

          {order.whatsapp_url && (
            <a
              href={order.whatsapp_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#047857] hover:underline"
            >
              <MessageCircle className="w-4 h-4" />
              Contact SAI SRI FANCY on WhatsApp (+91 8790234274)
            </a>
          )}
        </div>
      )}
    </section>
  );
}
