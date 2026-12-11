import React, { useEffect, useState } from 'react';
import {
  Check,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, setAdminToken, uploadImageFile } from '../lib/api';
import type { AdminDashboardData, CustomOrder, Order, Product, SectionTag } from '../types';
import { ResilientImage } from './BrandMark';

interface AdminDashboardProps {
  onStorefrontUpdated: () => Promise<void>;
}

type AdminTab = 'orders' | 'products' | 'custom-orders' | 'categories-offers' | 'customers';

const ORDER_STATUSES: Order['order_status'][] = [
  'New',
  'Confirmed',
  'Preparing',
  'Shipped',
  'Completed',
  'Cancelled',
];

const PAYMENT_STATUSES: Order['payment_status'][] = ['Pending', 'Paid', 'Failed', 'Refunded'];
const CUSTOM_STATUSES: CustomOrder['status'][] = [
  'New',
  'Quoted',
  'In Progress',
  'Completed',
  'Cancelled',
];

export function AdminDashboard({ onStorefrontUpdated }: AdminDashboardProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [adminStatus, setAdminStatus] = useState<{
    configured: boolean;
    envConfigured: boolean;
    loggedIn: boolean;
    adminEmail: string | null;
  } | null>(null);

  const [email, setEmail] = useState('admin@saisrifancy.in');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orderFilter, setOrderFilter] = useState<string>('ALL');

  // Product Form State
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState({
    category_slug: 'stationery-student-essentials',
    name: '',
    description: '',
    price: '',
    original_price: '',
    stock: '20',
    image_url: '/src/assets/images/hero_sai_sri_fancy_1796996473540.jpg',
    section_tag: 'featured' as SectionTag,
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [productMessage, setProductMessage] = useState('');

  // Category & Offer Form State
  const [catForm, setCatForm] = useState({ name: '', description: '' });
  const [offerForm, setOfferForm] = useState({
    title: '',
    code: '',
    discount_percent: '10',
    min_order: '999',
    description: '',
  });
  const [actionError, setActionError] = useState('');

  const loadAdminStatusAndData = async () => {
    setStatusLoading(true);
    try {
      const status = await apiRequest<{
        configured: boolean;
        envConfigured: boolean;
        loggedIn: boolean;
        adminEmail: string | null;
      }>('/api/admin/status', { scope: 'admin' });
      setAdminStatus(status);
      if (status.adminEmail) {
        setEmail(status.adminEmail);
      }
      if (status.loggedIn) {
        const data = await apiRequest<AdminDashboardData>('/api/admin/dashboard', { scope: 'admin' });
        setDashboard(data);
      }
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    void loadAdminStatusAndData();
  }, []);

  const refreshDashboard = async () => {
    const data = await apiRequest<AdminDashboardData>('/api/admin/dashboard', { scope: 'admin' });
    setDashboard(data);
    await onStorefrontUpdated();
  };

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const endpoint = adminStatus?.configured ? '/api/admin/login' : '/api/admin/bootstrap';
      const res = await apiRequest<{ token: string; adminEmail: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAdminToken(res.token);
      setPassword('');
      await loadAdminStatusAndData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await apiRequest('/api/admin/logout', { method: 'POST', scope: 'admin' }).catch(() => {});
    setAdminToken(null);
    setDashboard(null);
    await loadAdminStatusAndData();
  };

  const handleProductPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setActionError('');
    try {
      const url = await uploadImageFile(file);
      setProductForm((prev) => ({ ...prev, image_url: url }));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    setProductMessage('');
    try {
      const payload = {
        ...productForm,
        price: Number(productForm.price),
        original_price: productForm.original_price ? Number(productForm.original_price) : null,
        stock: Number(productForm.stock),
      };
      if (editingProduct) {
        await apiRequest(`/api/admin/products/${editingProduct.id}`, {
          method: 'PUT',
          scope: 'admin',
          body: JSON.stringify(payload),
        });
        setProductMessage('Product updated successfully.');
      } else {
        await apiRequest('/api/admin/products', {
          method: 'POST',
          scope: 'admin',
          body: JSON.stringify(payload),
        });
        setProductMessage('Product added to catalog.');
      }
      setEditingProduct(null);
      setProductForm({
        category_slug: dashboard?.categories[0]?.slug || 'stationery-student-essentials',
        name: '',
        description: '',
        price: '',
        original_price: '',
        stock: '20',
        image_url: '/src/assets/images/hero_sai_sri_fancy_1796996473540.jpg',
        section_tag: 'featured',
      });
      await refreshDashboard();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to save product.');
    }
  };

  const handleDeleteProduct = async (id: number) => {
    await apiRequest(`/api/admin/products/${id}`, { method: 'DELETE', scope: 'admin' });
    await refreshDashboard();
  };

  const handleOrderUpdate = async (
    orderId: number,
    updates: { order_status?: Order['order_status']; payment_status?: Order['payment_status'] }
  ) => {
    await apiRequest(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      scope: 'admin',
      body: JSON.stringify(updates),
    });
    await refreshDashboard();
  };

  const handleCustomOrderUpdate = async (
    id: number,
    updates: { status?: CustomOrder['status']; admin_notes?: string }
  ) => {
    await apiRequest(`/api/admin/custom-orders/${id}`, {
      method: 'PATCH',
      scope: 'admin',
      body: JSON.stringify(updates),
    });
    await refreshDashboard();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        scope: 'admin',
        body: JSON.stringify(catForm),
      });
      setCatForm({ name: '', description: '' });
      await refreshDashboard();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create category.');
    }
  };

  const handleDeleteCategory = async (id: number) => {
    setActionError('');
    try {
      await apiRequest(`/api/admin/categories/${id}`, { method: 'DELETE', scope: 'admin' });
      await refreshDashboard();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Cannot delete category.');
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    try {
      await apiRequest('/api/admin/offers', {
        method: 'POST',
        scope: 'admin',
        body: JSON.stringify({
          ...offerForm,
          discount_percent: Number(offerForm.discount_percent),
          min_order: Number(offerForm.min_order),
        }),
      });
      setOfferForm({ title: '', code: '', discount_percent: '10', min_order: '999', description: '' });
      await refreshDashboard();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create offer.');
    }
  };

  const handleToggleOffer = async (id: number, currentActive: number) => {
    await apiRequest(`/api/admin/offers/${id}`, {
      method: 'PUT',
      scope: 'admin',
      body: JSON.stringify({ is_active: currentActive === 1 ? 0 : 1 }),
    });
    await refreshDashboard();
  };

  const handleDeleteOffer = async (id: number) => {
    await apiRequest(`/api/admin/offers/${id}`, { method: 'DELETE', scope: 'admin' });
    await refreshDashboard();
  };

  if (statusLoading) {
    return (
      <div className="py-24 flex items-center justify-center text-[#5B21B6]">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  if (!adminStatus?.loggedIn || !dashboard) {
    const isSetup = !adminStatus?.configured;
    return (
      <section className="max-w-md mx-auto px-4 py-14">
        <div className="bg-white rounded-2xl border border-[#4C1D95]/15 shadow-xl overflow-hidden">
          <div className="px-6 py-5 bg-[#241338] text-white">
            <div className="flex items-center gap-2 text-xs text-[#FCD34D] mb-1">
              <Shield className="w-4 h-4" />
              <span>Authorized Administrators Only</span>
            </div>
            <h1 className="font-display text-2xl font-bold">
              {isSetup ? 'Claim Store Admin Access' : 'SAI SRI FANCY Admin Login'}
            </h1>
          </div>

          <form onSubmit={handleAdminAuth} className="p-6 space-y-4">
            {isSetup ? (
              <p className="text-xs text-[#4A3563] bg-[#F5F0FF] p-3 rounded-lg border border-[#4C1D95]/15">
                First-run setup: choose your administrator email and password (minimum 8 characters) to
                claim store management access. You can also override this anytime via server environment
                secrets.
              </p>
            ) : (
              <p className="text-xs text-[#6B4E8A]">
                Separate administrator sign-in for store orders, inventory, pricing, offers, and custom
                inquiries.
              </p>
            )}

            {authError && (
              <p className="text-xs bg-[#FFE4E6] text-[#9F1239] px-3 py-2 rounded-lg font-medium">
                {authError}
              </p>
            )}

            <div>
              <label className="block text-xs font-medium text-[#4A3563] mb-1">Admin Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4A3563] mb-1">
                {isSetup ? 'Create Admin Password (min 8 chars)' : 'Admin Password'}
              </label>
              <input
                required
                type="password"
                minLength={isSetup ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#4C1D95]/20 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-2.5 px-4 rounded-xl bg-[#3B0764] text-white text-sm font-semibold hover:bg-[#241338] inline-flex items-center justify-center gap-2"
            >
              {authSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              {isSetup ? 'Claim Admin Dashboard' : 'Sign In to Admin Dashboard'}
            </button>
          </form>
        </div>
      </section>
    );
  }

  const filteredOrders =
    orderFilter === 'ALL'
      ? dashboard.orders
      : dashboard.orders.filter((o) => o.order_status === orderFilter);

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#B45309] uppercase tracking-wider">
            Store Management Console
          </p>
          <h1 className="font-display text-3xl font-bold text-[#3B0764]">
            SAI SRI FANCY — Admin Dashboard
          </h1>
          <p className="text-xs text-[#6B4E8A] mt-0.5">Signed in as {adminStatus.adminEmail}</p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#4C1D95]/20 text-sm font-medium text-[#3B0764] hover:bg-[#F5F0FF]"
        >
          <LogOut className="w-4 h-4" />
          Admin Sign Out
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'Total Orders', value: dashboard.kpis.totalOrders },
          { label: 'New Orders', value: dashboard.kpis.newOrders },
          { label: 'Pending', value: dashboard.kpis.pendingOrders },
          { label: 'Completed', value: dashboard.kpis.completedOrders },
          { label: 'Cancelled', value: dashboard.kpis.cancelledOrders },
          { label: 'Total Sales', value: `₹${dashboard.kpis.totalSales.toLocaleString('en-IN')}` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white rounded-xl border border-[#4C1D95]/10 p-4 space-y-1"
          >
            <p className="text-xs text-[#6B4E8A]">{kpi.label}</p>
            <p className="font-mono text-2xl font-bold text-[#3B0764] tabular-nums">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F5F0FF] rounded-xl w-fit">
        {(
          [
            { id: 'orders', label: `Orders (${dashboard.orders.length})` },
            { id: 'products', label: `Products (${dashboard.products.length})` },
            { id: 'custom-orders', label: `Custom & Wedding (${dashboard.customOrders.length})` },
            { id: 'categories-offers', label: 'Categories & Offers' },
            { id: 'customers', label: `Customers (${dashboard.customers.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === t.id ? 'bg-white text-[#3B0764] shadow-xs' : 'text-[#5E4B73]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {actionError && (
        <p className="text-xs bg-[#FFE4E6] text-[#9F1239] px-4 py-2.5 rounded-xl font-medium">
          {actionError}
        </p>
      )}

      {/* ORDERS TAB */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', ...ORDER_STATUSES] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setOrderFilter(status)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  orderFilter === status
                    ? 'bg-[#3B0764] text-white border-[#3B0764]'
                    : 'bg-white text-[#4A3563] border-[#4C1D95]/15 hover:bg-[#F5F0FF]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-[#4C1D95]/10 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#4C1D95]/10 bg-[#FAF6F0] text-xs text-[#6B4E8A]">
                  <th className="py-3 px-4 font-semibold">Order</th>
                  <th className="py-3 px-4 font-semibold">Customer &amp; Address</th>
                  <th className="py-3 px-4 font-semibold">Items</th>
                  <th className="py-3 px-4 font-semibold">Total</th>
                  <th className="py-3 px-4 font-semibold">Payment Status</th>
                  <th className="py-3 px-4 font-semibold">Order Status</th>
                  <th className="py-3 px-4 font-semibold">WhatsApp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#4C1D95]/10">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-[#6B4E8A]">
                      No orders matching this filter yet.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => (
                    <tr key={order.id} className="align-top hover:bg-[#FAF6F0]/60">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-mono font-bold text-[#3B0764]">{order.order_code}</p>
                        <p className="text-xs text-[#6B4E8A]">
                          {new Date(order.created_at).toLocaleDateString('en-IN')}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="font-semibold text-[#241338]">{order.customer_name}</p>
                        <p className="text-xs font-mono text-[#5E4B73]">+91 {order.customer_mobile}</p>
                        <p className="text-xs text-[#6B4E8A] mt-0.5">
                          {order.delivery_address.line1}, {order.delivery_address.city} -{' '}
                          {order.delivery_address.pincode}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#4A3563] max-w-xs">
                        {order.items.map((item, idx) => (
                          <div key={idx}>
                            {item.name} × {item.quantity}
                          </div>
                        ))}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-[#3B0764] tabular-nums whitespace-nowrap">
                        ₹{order.total_amount.toLocaleString('en-IN')}
                        <p className="text-[11px] font-sans font-normal text-[#6B4E8A]">
                          {order.payment_method}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={order.payment_status}
                          onChange={(e) =>
                            handleOrderUpdate(order.id, {
                              payment_status: e.target.value as Order['payment_status'],
                            })
                          }
                          className="px-2 py-1.5 rounded-lg border border-[#4C1D95]/20 text-xs bg-white"
                        >
                          {PAYMENT_STATUSES.map((ps) => (
                            <option key={ps} value={ps}>
                              {ps}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={order.order_status}
                          onChange={(e) =>
                            handleOrderUpdate(order.id, {
                              order_status: e.target.value as Order['order_status'],
                            })
                          }
                          className="px-2 py-1.5 rounded-lg border border-[#4C1D95]/20 text-xs bg-white"
                        >
                          {ORDER_STATUSES.map((os) => (
                            <option key={os} value={os}>
                              {os}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {order.whatsapp_url && (
                          <a
                            href={order.whatsapp_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857] hover:underline"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Notify
                          </a>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PRODUCTS TAB */}
      {activeTab === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <form
            onSubmit={handleSaveProduct}
            className="bg-white rounded-2xl border border-[#4C1D95]/15 p-6 space-y-3.5"
          >
            <h2 className="font-display text-xl font-bold text-[#3B0764]">
              {editingProduct ? `Edit: ${editingProduct.name}` : 'Add New Product'}
            </h2>
            {productMessage && (
              <p className="text-xs bg-[#ECFDF5] text-[#047857] px-3 py-2 rounded-lg font-medium flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> {productMessage}
              </p>
            )}
            <div>
              <label className="block text-xs font-medium text-[#4A3563] mb-1">Category</label>
              <select
                value={productForm.category_slug}
                onChange={(e) => setProductForm({ ...productForm, category_slug: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm bg-white"
              >
                {dashboard.categories.map((cat) => (
                  <option key={cat.slug} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              value={productForm.name}
              onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
              placeholder="Product Name *"
              className="w-full px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
            />
            <textarea
              required
              rows={3}
              value={productForm.description}
              onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
              placeholder="Description *"
              className="w-full px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                required
                type="number"
                min={1}
                value={productForm.price}
                onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                placeholder="Price ₹ *"
                className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm font-mono"
              />
              <input
                type="number"
                min={0}
                value={productForm.original_price}
                onChange={(e) => setProductForm({ ...productForm, original_price: e.target.value })}
                placeholder="MRP ₹"
                className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm font-mono"
              />
              <input
                required
                type="number"
                min={0}
                value={productForm.stock}
                onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
                placeholder="Stock *"
                className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4A3563] mb-1">Homepage Section</label>
              <select
                value={productForm.section_tag}
                onChange={(e) =>
                  setProductForm({ ...productForm, section_tag: e.target.value as SectionTag })
                }
                className="w-full px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm bg-white"
              >
                <option value="featured">Featured Products</option>
                <option value="bestseller">Best Sellers</option>
                <option value="new_arrival">New Arrivals</option>
                <option value="wedding">Wedding Collections</option>
                <option value="festival">Vinayaka Chavithi / Festival</option>
                <option value="standard">Standard Catalog</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-[#4A3563]">Product Photo</label>
              <div className="flex items-center gap-3">
                <img
                  src={productForm.image_url}
                  alt="Preview"
                  className="w-12 h-12 rounded-lg object-cover border border-[#4C1D95]/15"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#4C1D95]/25 text-xs font-semibold text-[#3B0764] hover:bg-[#F5F0FF] cursor-pointer">
                  {uploadingPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Upload Photo
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleProductPhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold hover:bg-[#3B0764]"
              >
                {editingProduct ? 'Save Changes' : 'Add Product'}
              </button>
              {editingProduct && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setProductForm({
                      category_slug: dashboard.categories[0]?.slug || 'stationery-student-essentials',
                      name: '',
                      description: '',
                      price: '',
                      original_price: '',
                      stock: '20',
                      image_url: '/src/assets/images/hero_sai_sri_fancy_1796996473540.jpg',
                      section_tag: 'featured',
                    });
                  }}
                  className="px-4 py-2.5 rounded-xl border border-[#4C1D95]/20 text-xs font-semibold"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-2 bg-white rounded-2xl border border-[#4C1D95]/10 overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#4C1D95]/10 bg-[#FAF6F0] text-xs text-[#6B4E8A]">
                  <th className="py-3 px-4 font-semibold">Product</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Price</th>
                  <th className="py-3 px-4 font-semibold">Stock</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#4C1D95]/10">
                {dashboard.products.map((prod) => (
                  <tr key={prod.id} className="hover:bg-[#FAF6F0]/60">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-lg overflow-hidden bg-[#FAF6F0] shrink-0">
                          <ResilientImage
                            src={prod.image_url}
                            alt={prod.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-[#241338] truncate max-w-[200px]">
                            {prod.name}
                          </p>
                          <p className="text-xs text-[#6B4E8A]">{prod.section_tag}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4A3563]">{prod.category_name}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#3B0764] tabular-nums">
                      ₹{prod.price.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs">{prod.stock}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(prod);
                          setProductForm({
                            category_slug: prod.category_slug,
                            name: prod.name,
                            description: prod.description,
                            price: String(prod.price),
                            original_price: prod.original_price ? String(prod.original_price) : '',
                            stock: String(prod.stock),
                            image_url: prod.image_url,
                            section_tag: prod.section_tag,
                          });
                        }}
                        className="p-1.5 text-[#5B21B6] hover:bg-[#F5F0FF] rounded-lg mr-1"
                        aria-label={`Edit ${prod.name}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(prod.id)}
                        className="p-1.5 text-[#9F1239] hover:bg-[#FFE4E6] rounded-lg"
                        aria-label={`Delete ${prod.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CUSTOMIZED ORDERS TAB */}
      {activeTab === 'custom-orders' && (
        <div className="space-y-4">
          {dashboard.customOrders.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#4C1D95]/10 p-10 text-center text-sm text-[#6B4E8A]">
              No customized wedding, return gift, or Vinayaka Chavithi Utti inquiries yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {dashboard.customOrders.map((inq) => (
                <div
                  key={inq.id}
                  className="bg-white rounded-2xl border border-[#4C1D95]/15 p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs font-bold text-[#B45309]">{inq.inquiry_code}</p>
                      <h3 className="font-display text-lg font-bold text-[#3B0764]">{inq.category}</h3>
                      <p className="text-xs text-[#4A3563]">
                        {inq.customer_name} · +91 {inq.customer_mobile}
                      </p>
                    </div>
                    <select
                      value={inq.status}
                      onChange={(e) =>
                        handleCustomOrderUpdate(inq.id, {
                          status: e.target.value as CustomOrder['status'],
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-[#4C1D95]/20 text-xs bg-white font-semibold"
                    >
                      {CUSTOM_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="text-xs text-[#4A3563] space-y-1">
                    <p>
                      <strong>Quantity:</strong> {inq.quantity} · <strong>Required Date:</strong>{' '}
                      {inq.required_date}
                    </p>
                    <p>
                      <strong>Description:</strong> {inq.description}
                    </p>
                    <p>
                      <strong>Customization:</strong> {inq.customization_details}
                    </p>
                  </div>

                  {inq.reference_image_url && (
                    <div className="pt-1">
                      <img
                        src={inq.reference_image_url}
                        alt="Customer reference"
                        className="w-28 h-28 rounded-xl object-cover border border-[#4C1D95]/15"
                      />
                    </div>
                  )}

                  {inq.whatsapp_url && (
                    <a
                      href={inq.whatsapp_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857] hover:underline"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Open Inquiry in WhatsApp
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CATEGORIES & OFFERS TAB */}
      {activeTab === 'categories-offers' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-[#4C1D95]/15 p-6 space-y-5">
            <h2 className="font-display text-xl font-bold text-[#3B0764]">Product Categories</h2>
            <div className="space-y-2.5">
              {dashboard.categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#4C1D95]/10 bg-[#FAF6F0]"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#241338]">{cat.name}</p>
                    <p className="text-xs text-[#6B4E8A]">{cat.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat.id)}
                    className="p-1.5 text-[#9F1239] hover:bg-[#FFE4E6] rounded-lg"
                    aria-label={`Delete category ${cat.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleCreateCategory} className="pt-3 border-t border-[#4C1D95]/10 space-y-2.5">
              <p className="text-xs font-semibold text-[#3B0764]">Add New Category</p>
              <input
                required
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                placeholder="Category Name *"
                className="w-full px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
              />
              <input
                required
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                placeholder="Short Description *"
                className="w-full px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4C1D95] text-white text-xs font-semibold hover:bg-[#3B0764]"
              >
                <Plus className="w-3.5 h-3.5" /> Add Category
              </button>
            </form>
          </div>

          <div className="bg-white rounded-2xl border border-[#4C1D95]/15 p-6 space-y-5">
            <h2 className="font-display text-xl font-bold text-[#3B0764]">Festive &amp; Store Offers</h2>
            <div className="space-y-2.5">
              {dashboard.offers.map((offer) => (
                <div
                  key={offer.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#4C1D95]/10 bg-[#FAF6F0]"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#241338]">
                      <span className="font-mono text-[#5B21B6]">{offer.code}</span> · {offer.discount_percent}%
                      Off
                    </p>
                    <p className="text-xs text-[#6B4E8A]">
                      {offer.title} (Min ₹{offer.min_order})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleOffer(offer.id, offer.is_active)}
                      className="px-2.5 py-1 rounded-lg border border-[#4C1D95]/20 text-xs font-semibold bg-white"
                    >
                      {offer.is_active ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteOffer(offer.id)}
                      className="p-1.5 text-[#9F1239] hover:bg-[#FFE4E6] rounded-lg"
                      aria-label={`Delete offer ${offer.code}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleCreateOffer} className="pt-3 border-t border-[#4C1D95]/10 space-y-2.5">
              <p className="text-xs font-semibold text-[#3B0764]">Create Promo Offer</p>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={offerForm.title}
                  onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })}
                  placeholder="Offer Title *"
                  className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
                />
                <input
                  required
                  value={offerForm.code}
                  onChange={(e) => setOfferForm({ ...offerForm, code: e.target.value })}
                  placeholder="Code (e.g. DIWALI15) *"
                  className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm font-mono uppercase"
                />
                <input
                  required
                  type="number"
                  min={1}
                  max={90}
                  value={offerForm.discount_percent}
                  onChange={(e) => setOfferForm({ ...offerForm, discount_percent: e.target.value })}
                  placeholder="Discount %"
                  className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm font-mono"
                />
                <input
                  required
                  type="number"
                  min={0}
                  value={offerForm.min_order}
                  onChange={(e) => setOfferForm({ ...offerForm, min_order: e.target.value })}
                  placeholder="Min Order ₹"
                  className="px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm font-mono"
                />
              </div>
              <input
                value={offerForm.description}
                onChange={(e) => setOfferForm({ ...offerForm, description: e.target.value })}
                placeholder="Offer description"
                className="w-full px-3 py-2 rounded-lg border border-[#4C1D95]/20 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4C1D95] text-white text-xs font-semibold hover:bg-[#3B0764]"
              >
                <Plus className="w-3.5 h-3.5" /> Create Offer
              </button>
            </form>
          </div>
        </div>
      )}

      {/* CUSTOMERS TAB */}
      {activeTab === 'customers' && (
        <div className="bg-white rounded-2xl border border-[#4C1D95]/10 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#4C1D95]/10 bg-[#FAF6F0] text-xs text-[#6B4E8A]">
                <th className="py-3 px-4 font-semibold">Customer Name</th>
                <th className="py-3 px-4 font-semibold">Mobile</th>
                <th className="py-3 px-4 font-semibold">Email</th>
                <th className="py-3 px-4 font-semibold">Verified</th>
                <th className="py-3 px-4 font-semibold">Orders</th>
                <th className="py-3 px-4 font-semibold">Total Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#4C1D95]/10">
              {dashboard.customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-[#6B4E8A]">
                    No registered customers yet.
                  </td>
                </tr>
              ) : (
                dashboard.customers.map((c) => (
                  <tr key={c.id} className="hover:bg-[#FAF6F0]/60">
                    <td className="py-3 px-4 font-semibold text-[#241338]">{c.name}</td>
                    <td className="py-3 px-4 font-mono text-xs">+91 {c.mobile}</td>
                    <td className="py-3 px-4 text-xs text-[#4A3563]">{c.email}</td>
                    <td className="py-3 px-4 text-xs">
                      {c.is_verified ? 'Verified' : 'Pending OTP'}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">{c.order_count}</td>
                    <td className="py-3 px-4 font-mono font-semibold text-[#3B0764] tabular-nums">
                      ₹{Number(c.total_spent).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
