import React, { useState } from 'react';
import { LogOut, MapPin, Package, Plus, Trash2, User as UserIcon } from 'lucide-react';
import { apiRequest, setCustomerToken } from '../lib/api';
import type { Address, CustomOrder, Order, User } from '../types';
import { CustomerAuthPanel } from './CustomerAuthModal';

interface CustomerAccountViewProps {
  user: User | null;
  addresses: Address[];
  orders: Order[];
  customOrders: CustomOrder[];
  onRefreshAccount: () => Promise<void>;
  onAuthSuccess: (user: User) => void;
  onLogout: () => void;
}

export function CustomerAccountView({
  user,
  addresses,
  orders,
  customOrders,
  onRefreshAccount,
  onAuthSuccess,
  onLogout,
}: CustomerAccountViewProps) {
  const [tab, setTab] = useState<'orders' | 'addresses' | 'profile'>('orders');
  const [nameInput, setNameInput] = useState(user?.name || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [newAddr, setNewAddr] = useState({
    full_name: user?.name || '',
    mobile: user?.mobile || '',
    line1: '',
    line2: '',
    city: '',
    state: 'Telangana',
    pincode: '',
    is_default: true,
  });
  const [addrError, setAddrError] = useState('');

  if (!user) {
    return (
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <CustomerAuthPanel onSuccess={onAuthSuccess} />
      </section>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiRequest('/api/customer/profile', {
        method: 'PUT',
        scope: 'customer',
        body: JSON.stringify({ name: nameInput }),
      });
      await onRefreshAccount();
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrError('');
    try {
      await apiRequest('/api/customer/addresses', {
        method: 'POST',
        scope: 'customer',
        body: JSON.stringify(newAddr),
      });
      setNewAddr({
        full_name: user.name,
        mobile: user.mobile,
        line1: '',
        line2: '',
        city: '',
        state: 'Telangana',
        pincode: '',
        is_default: false,
      });
      await onRefreshAccount();
    } catch (err) {
      setAddrError(err instanceof Error ? err.message : 'Unable to save address.');
    }
  };

  const handleDeleteAddress = async (id: number) => {
    await apiRequest(`/api/customer/addresses/${id}`, {
      method: 'DELETE',
      scope: 'customer',
    });
    await onRefreshAccount();
  };

  const handleLogoutClick = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST', scope: 'customer' }).catch(() => {});
    setCustomerToken(null);
    onLogout();
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="bg-white rounded-2xl border border-[#4C1D95]/10 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#6B4E8A]">Customer Account · Verified Member</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#3B0764] mt-0.5">
            {user.name}
          </h1>
          <p className="text-sm text-[#4A3563] mt-1">
            +91 {user.mobile} · {user.email}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogoutClick}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#4C1D95]/20 text-sm font-medium text-[#3B0764] hover:bg-[#F5F0FF]"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      <div className="flex items-center gap-2 p-1 bg-[#F5F0FF] rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'orders' ? 'bg-white text-[#3B0764] shadow-xs' : 'text-[#5E4B73]'
          }`}
        >
          <Package className="w-4 h-4" />
          Order History ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('addresses')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'addresses' ? 'bg-white text-[#3B0764] shadow-xs' : 'text-[#5E4B73]'
          }`}
        >
          <MapPin className="w-4 h-4" />
          Saved Addresses ({addresses.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setNameInput(user.name);
            setTab('profile');
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
            tab === 'profile' ? 'bg-white text-[#3B0764] shadow-xs' : 'text-[#5E4B73]'
          }`}
        >
          <UserIcon className="w-4 h-4" />
          Profile
        </button>
      </div>

      {tab === 'orders' && (
        <div className="space-y-6">
          {orders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#4C1D95]/10 p-10 text-center">
              <p className="font-display text-lg font-semibold text-[#3B0764]">No orders placed yet</p>
              <p className="text-sm text-[#6B4E8A] mt-1">
                Once you place an order, you can track delivery and payment details here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="bg-white rounded-2xl border border-[#4C1D95]/10 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#4C1D95]/10">
                    <div className="text-sm">
                      <span className="font-mono font-bold text-[#3B0764]">{order.order_code}</span>
                      <span className="text-[#6B4E8A] mx-2">·</span>
                      <span className="text-[#4A3563]">
                        {new Date(order.created_at).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#3B0764]">
                      {order.order_status} · {order.payment_method} ({order.payment_status})
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between text-sm text-[#4A3563] tabular-nums">
                        <span>
                          {item.name} × {item.quantity}
                        </span>
                        <span className="font-mono">₹{item.lineTotal.toLocaleString('en-IN')}</span>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-[#4C1D95]/10 flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono font-bold text-[#3B0764] tabular-nums">
                      Total: ₹{order.total_amount.toLocaleString('en-IN')}
                    </span>
                    {order.whatsapp_url && (
                      <a
                        href={order.whatsapp_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-[#047857] hover:underline"
                      >
                        Open WhatsApp Order Summary →
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {customOrders.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-xl font-bold text-[#3B0764]">
                Customized Order Inquiries
              </h2>
              {customOrders.map((inq) => (
                <div key={inq.id} className="bg-white rounded-xl border border-[#4C1D95]/10 p-4 text-sm">
                  <div className="flex justify-between font-semibold text-[#3B0764]">
                    <span>
                      {inq.inquiry_code} · {inq.category} (Qty: {inq.quantity})
                    </span>
                    <span>{inq.status}</span>
                  </div>
                  <p className="text-xs text-[#4A3563] mt-1">{inq.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'addresses' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            {addresses.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#4C1D95]/10 p-8 text-center text-sm text-[#6B4E8A]">
                No saved addresses yet. Add your primary delivery address on the right.
              </div>
            ) : (
              addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="bg-white rounded-xl border border-[#4C1D95]/10 p-4 flex items-start justify-between gap-4"
                >
                  <div className="text-sm space-y-0.5">
                    <p className="font-semibold text-[#3B0764]">
                      {addr.full_name} {addr.is_default ? '· Default' : ''}
                    </p>
                    <p className="text-xs text-[#4A3563]">+91 {addr.mobile}</p>
                    <p className="text-xs text-[#4A3563]">
                      {addr.line1}
                      {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} — {addr.pincode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(addr.id)}
                    className="p-2 text-[#9F1239] hover:bg-[#FFE4E6] rounded-lg"
                    aria-label="Delete address"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleAddAddress}
            className="bg-white rounded-2xl border border-[#4C1D95]/10 p-6 space-y-3"
          >
            <h3 className="font-display text-lg font-bold text-[#3B0764] flex items-center gap-2">
              <Plus className="w-4 h-4" /> Add New Delivery Address
            </h3>
            {addrError && <p className="text-xs text-[#9F1239]">{addrError}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={newAddr.full_name}
                onChange={(e) => setNewAddr({ ...newAddr, full_name: e.target.value })}
                placeholder="Recipient Name *"
                className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
              />
              <input
                required
                value={newAddr.mobile}
                onChange={(e) => setNewAddr({ ...newAddr, mobile: e.target.value })}
                placeholder="10-digit Mobile *"
                className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
              />
              <input
                required
                value={newAddr.line1}
                onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
                placeholder="House / Street / Area *"
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
              />
              <input
                value={newAddr.line2}
                onChange={(e) => setNewAddr({ ...newAddr, line2: e.target.value })}
                placeholder="Landmark (Optional)"
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
              />
              <input
                required
                value={newAddr.city}
                onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                placeholder="City *"
                className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
              />
              <input
                required
                value={newAddr.state}
                onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                placeholder="State *"
                className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
              />
              <input
                required
                maxLength={6}
                value={newAddr.pincode}
                onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value })}
                placeholder="PIN Code (6 digits) *"
                className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm font-mono"
              />
              <label className="flex items-center gap-2 text-xs text-[#4A3563]">
                <input
                  type="checkbox"
                  checked={newAddr.is_default}
                  onChange={(e) => setNewAddr({ ...newAddr, is_default: e.target.checked })}
                  className="accent-[#5B21B6]"
                />
                Set as default
              </label>
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold hover:bg-[#3B0764]"
            >
              Save Address
            </button>
          </form>
        </div>
      )}

      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-lg bg-white rounded-2xl border border-[#4C1D95]/10 p-6 space-y-4"
        >
          <h3 className="font-display text-lg font-bold text-[#3B0764]">Profile Details</h3>
          <div>
            <label className="block text-xs font-medium text-[#4A3563] mb-1">Full Name</label>
            <input
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs text-[#6B4E8A]">
            <div>
              <p className="font-medium">Verified Mobile</p>
              <p className="font-mono text-sm text-[#241338] mt-0.5">+91 {user.mobile}</p>
            </div>
            <div>
              <p className="font-medium">Email</p>
              <p className="text-sm text-[#241338] mt-0.5 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold hover:bg-[#3B0764]"
          >
            {savingProfile ? 'Saving...' : 'Update Profile'}
          </button>
        </form>
      )}
    </section>
  );
}
