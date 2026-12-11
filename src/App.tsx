import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  MessageCircle,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { LotusEmblem, ResilientImage } from './components/BrandMark';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutModal } from './components/CheckoutModal';
import { CustomerAccountView } from './components/CustomerAccountView';
import { CustomOrderPage } from './components/CustomOrderPage';
import { Navbar, type AppView } from './components/Navbar';
import { ProductCard } from './components/ProductCard';
import { ProductModal } from './components/ProductModal';
import { TrackOrderPage } from './components/TrackOrderPage';
import { WelcomeSplash } from './components/WelcomeSplash';
import { apiRequest } from './lib/api';
import type { Address, CartItem, Category, CustomOrder, Offer, Order, Product, User } from './types';

interface StorefrontResponse {
  categories: Category[];
  products: Product[];
  offers: Offer[];
  config: {
    brandName: string;
    adminWhatsappDisplay: string;
    adminWhatsappDigits: string;
    razorpayKeyId: string | null;
    razorpayConfigured: boolean;
    whatsappCloudConfigured: boolean;
  };
}

const CATEGORY_IMAGES: Record<string, string> = {
  'stationery-student-essentials': '/src/assets/images/cat_stationery_essentials_1796996474594.jpg',
  'ladies-fancy-items': '/src/assets/images/cat_ladies_fancy_1796996475215.jpg',
  'marriage-wedding-collections': '/src/assets/images/cat_wedding_coconuts_1796996473464.jpg',
  'vinayaka-chavithi-collections': '/src/assets/images/cat_vinayaka_utti_1796996475251.jpg',
};

const SECTION_TABS = [
  { id: 'all', label: 'All Items' },
  { id: 'featured', label: 'Featured' },
  { id: 'bestseller', label: 'Best Sellers' },
  { id: 'new_arrival', label: 'New Arrivals' },
  { id: 'wedding', label: 'Wedding' },
  { id: 'festival', label: 'Vinayaka Chavithi' },
] as const;

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loadingStore, setLoadingStore] = useState(true);

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedSection, setSelectedSection] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('ssf_cart');
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Customer session state
  const [customer, setCustomer] = useState<User | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [customerCustomOrders, setCustomerCustomOrders] = useState<CustomOrder[]>([]);

  const catalogRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  const fetchStorefront = useCallback(async () => {
    try {
      const data = await apiRequest<StorefrontResponse>('/api/storefront');
      setCategories(data.categories);
      setProducts(data.products);
      setOffers(data.offers);
    } finally {
      setLoadingStore(false);
    }
  }, []);

  const fetchCustomerAccount = useCallback(async () => {
    try {
      const data = await apiRequest<{
        user: User;
        addresses: Address[];
        orders: Order[];
        customOrders: CustomOrder[];
      }>('/api/customer/me', { scope: 'customer' });
      setCustomer(data.user);
      setAddresses(data.addresses);
      setCustomerOrders(data.orders);
      setCustomerCustomOrders(data.customOrders);
    } catch {
      // Not signed in
    }
  }, []);

  useEffect(() => {
    void fetchStorefront();
    void fetchCustomerAccount();
  }, [fetchStorefront, fetchCustomerAccount]);

  useEffect(() => {
    try {
      localStorage.setItem('ssf_cart', JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart]);

  const handleNavigate = (view: AppView, anchor?: string) => {
    setActiveView(view);
    if (view === 'home' && anchor === 'catalog') {
      window.setTimeout(() => {
        catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenSearch = () => {
    setActiveView('home');
    window.setTimeout(() => {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      searchInputRef.current?.focus();
    }, 80);
  };

  const handleAddToCart = (product: Product, quantity: number) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id
            ? { ...i, quantity: Math.min(product.stock, i.quantity + quantity) }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          price: product.price,
          imageUrl: product.image_url,
          categoryName: product.category_name || 'SAI SRI FANCY',
          quantity: Math.min(product.stock, quantity),
          stock: product.stock,
        },
      ];
    });
    showToast(`Added ${product.name} to your bag`);
  };

  const handleBuyNow = (product: Product, quantity: number) => {
    handleAddToCart(product, quantity);
    setCartOpen(false);
    setCheckoutOpen(true);
  };

  const handleUpdateCartQty = (productId: number, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, quantity } : i))
    );
  };

  const handleRemoveCartItem = (productId: number) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const handleOrderComplete = (_order: Order) => {
    setCart([]);
    void fetchStorefront();
    if (customer) {
      void fetchCustomerAccount();
    }
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.category_slug !== selectedCategory) return false;
      if (selectedSection !== 'all' && p.section_tag !== selectedSection) return false;
      if (q) {
        const hay = `${p.name} ${p.description} ${p.category_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, selectedCategory, selectedSection, searchQuery]);

  const totalBagCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFDF9] text-[#241338]">
      <WelcomeSplash />

      <Navbar
        activeView={activeView}
        onNavigate={handleNavigate}
        cartCount={totalBagCount}
        onOpenCart={() => setCartOpen(true)}
        onOpenSearch={handleOpenSearch}
        customerName={customer?.name}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-[#3B0764] text-[#FFFDF9] px-5 py-2.5 rounded-xl shadow-lg text-xs font-medium flex items-center gap-2 border border-[#FCD34D]/35"
        >
          <Check className="w-4 h-4 text-[#FCD34D]" />
          <span>{toast}</span>
        </div>
      )}

      <main className="flex-1">
        {activeView === 'home' && (
          <>
            {/* 1. Split-Screen Editorial Hero */}
            <section className="relative overflow-hidden bg-gradient-to-br from-[#FFFDF9] via-[#FDF2F8] to-[#F5F0FF] border-b border-[#4C1D95]/10">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                    <div className="animate-float-gentle inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] uppercase text-[#B45309]">
                      <Sparkles className="w-4 h-4 text-[#D97706]" />
                      <span>Welcome to SAI SRI FANCY</span>
                    </div>

                    <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold text-[#3B0764] leading-[1.1] text-balance">
                      Adornments, Stationery &amp; Sacred Wedding Craft
                    </h1>

                    <p className="text-base text-[#4A3563] leading-relaxed max-w-xl">
                      Discover curated Indian beauty &amp; silk-thread fancy essentials, refined student
                      stationery, hand-embellished marriage coconuts, bride &amp; groom return gifts, and
                      traditional Vinayaka Chavithi Utti canopies.
                    </p>

                    <div className="flex flex-wrap items-center gap-3.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleNavigate('home', 'catalog')}
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#4C1D95] via-[#5B21B6] to-[#6D28D9] text-[#FFFDF9] text-sm font-semibold shadow-md hover:shadow-lg hover:from-[#3B0764] hover:to-[#5B21B6] transition-all"
                      >
                        <span>Shop Collections</span>
                        <ArrowRight className="w-4 h-4 text-[#FCD34D]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleNavigate('custom-orders')}
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-[#4C1D95]/25 bg-white/80 text-[#3B0764] text-sm font-semibold hover:bg-[#F5F0FF] transition-colors"
                      >
                        Request Custom Design
                      </button>
                    </div>

                    <div className="pt-4 border-t border-[#4C1D95]/10 grid grid-cols-3 gap-4 text-xs text-[#5E4B73]">
                      <div>
                        <p className="font-semibold text-[#3B0764]">Cash on Delivery</p>
                        <p>Pay at your doorstep</p>
                      </div>
                      <div>
                        <p className="font-semibold text-[#3B0764]">UPI &amp; Razorpay</p>
                        <p>GPay, PhonePe &amp; Cards</p>
                      </div>
                      <div>
                        <p className="font-semibold text-[#3B0764]">Custom Artisanal</p>
                        <p>Weddings &amp; Utti Decor</p>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div className="relative h-full min-h-[300px] lg:min-h-[460px] rounded-2xl overflow-hidden shadow-xl border border-[#D4AF37]/25">
                      <ResilientImage
                        src="/src/assets/images/hero_sai_sri_fancy_1796996473540.jpg"
                        alt="SAI SRI FANCY golden marriage coconut, silk bangles, and brass festive diya"
                        className="w-full h-full object-cover lg:h-full"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1E0B33]/85 via-[#1E0B33]/35 to-transparent p-6 text-[#FFFDF9]">
                        <p className="text-xs uppercase tracking-[0.18em] text-[#FCD34D]">
                          Signature Craftsmanship
                        </p>
                        <p className="font-display text-xl font-semibold mt-1">
                          Handcrafted Marriage Coconuts &amp; Bridal Return Gifts
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* 2. Four Core Collections Strip */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
              <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#B45309]">
                    Curated Departments
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#3B0764] mt-1">
                    Shop by Collection
                  </h2>
                </div>
                {selectedCategory !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className="text-xs font-semibold text-[#5B21B6] hover:underline"
                  >
                    Show All Categories
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {categories.map((cat) => {
                  const isActive = selectedCategory === cat.slug;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.slug);
                        setSelectedSection('all');
                        catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className={`group text-left rounded-2xl overflow-hidden border transition-all duration-200 hover:-translate-y-0.5 bg-white ${
                        isActive
                          ? 'border-[#5B21B6] ring-2 ring-[#5B21B6]/20 shadow-md'
                          : 'border-[#4C1D95]/10 hover:shadow-md'
                      }`}
                    >
                      <div className="aspect-[4/3] bg-[#FAF6F0] overflow-hidden">
                        <ResilientImage
                          src={
                            CATEGORY_IMAGES[cat.slug] ||
                            '/src/assets/images/hero_sai_sri_fancy_1796996473540.jpg'
                          }
                          alt={cat.name}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-4">
                        <h3 className="font-display text-base font-bold text-[#3B0764] group-hover:text-[#5B21B6]">
                          {cat.name}
                        </h3>
                        <p className="text-xs text-[#5E4B73] mt-1 line-clamp-2">{cat.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Interactive Product Catalog (Search + Filters + Grid) */}
            <section
              ref={catalogRef}
              id="catalog"
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-14 space-y-6"
            >
              <div className="bg-[#FAF6F0] rounded-2xl border border-[#4C1D95]/10 p-4 sm:p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="relative flex-1 max-w-md">
                    <Search className="w-4 h-4 text-[#6B4E8A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      ref={searchInputRef}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search pens, bangles, marriage coconuts, Utti..."
                      className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-[#4C1D95]/15 bg-white text-sm focus:outline-none focus:border-[#5B21B6]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B4E8A] hover:text-[#3B0764]"
                        aria-label="Clear search"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {SECTION_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSelectedSection(tab.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          selectedSection === tab.id
                            ? 'bg-[#4C1D95] text-white'
                            : 'bg-white text-[#4A3563] border border-[#4C1D95]/10 hover:bg-[#F5F0FF]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#4C1D95]/10">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      selectedCategory === 'all'
                        ? 'bg-[#EDE9FE] text-[#3B0764] font-semibold'
                        : 'text-[#5E4B73] hover:text-[#3B0764]'
                    }`}
                  >
                    All Categories
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.slug}
                      type="button"
                      onClick={() => setSelectedCategory(cat.slug)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        selectedCategory === cat.slug
                          ? 'bg-[#EDE9FE] text-[#3B0764] font-semibold'
                          : 'text-[#5E4B73] hover:text-[#3B0764]'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>

              {loadingStore ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div
                      key={n}
                      className="h-96 rounded-xl bg-[#FAF6F0] animate-pulse border border-[#4C1D95]/10"
                    />
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#4C1D95]/10 p-12 text-center space-y-3">
                  <p className="font-display text-xl font-semibold text-[#3B0764]">
                    No matching products found
                  </p>
                  <p className="text-sm text-[#6B4E8A]">
                    Try clearing your search or explore all SAI SRI FANCY collections.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('all');
                      setSelectedSection('all');
                    }}
                    className="px-5 py-2 rounded-xl bg-[#4C1D95] text-white text-xs font-semibold"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onSelect={setSelectedProduct}
                      onAddToCart={handleAddToCart}
                      onBuyNow={handleBuyNow}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* 4. Festive Offers & Bespoke Craft Showcase */}
            <section className="bg-gradient-to-br from-[#F5F0FF] via-[#FDF2F8] to-[#FFF5EB] border-y border-[#4C1D95]/10 py-14">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7 space-y-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#B45309]">
                    Special Store Offers &amp; Custom Craft
                  </p>
                  <h2 className="font-display text-3xl font-bold text-[#3B0764] text-balance">
                    Planning a Wedding, Return Gift Hamper, or Vinayaka Chavithi Celebration?
                  </h2>
                  <p className="text-sm text-[#4A3563] leading-relaxed max-w-2xl">
                    Apply our festive promo codes at checkout or upload your own reference photo on our
                    Customized Orders page for tailored marriage coconuts, bride &amp; groom hampers, and
                    silk-braided Utti canopies.
                  </p>

                  {offers.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      {offers.map((offer) => (
                        <div
                          key={offer.id}
                          className="bg-white/90 rounded-xl border border-[#4C1D95]/15 p-3.5 flex flex-col justify-between gap-2"
                        >
                          <div>
                            <p className="text-xs font-semibold text-[#3B0764]">{offer.title}</p>
                            <p className="text-xs text-[#5E4B73] mt-0.5">
                              {offer.discount_percent}% off above ₹{offer.min_order}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(offer.code).catch(() => {});
                              setCopiedCode(offer.code);
                              window.setTimeout(() => setCopiedCode(null), 2000);
                            }}
                            className="inline-flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#F5F0FF] text-xs font-mono font-bold text-[#4C1D95] hover:bg-[#EDE9FE]"
                          >
                            <span>{offer.code}</span>
                            {copiedCode === offer.code ? (
                              <Check className="w-3.5 h-3.5 text-[#047857]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => handleNavigate('custom-orders')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4C1D95] text-white text-sm font-semibold hover:bg-[#3B0764]"
                    >
                      Design a Custom Order
                      <ArrowRight className="w-4 h-4 text-[#FCD34D]" />
                    </button>
                    <a
                      href="https://wa.me/918790234274?text=Hello%20SAI%20SRI%20FANCY%2C%20I%20would%20like%20to%20inquire%20about%20products%20and%20custom%20orders."
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46]"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp Us (+91 8790234274)
                    </a>
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <div className="rounded-2xl overflow-hidden border border-[#D4AF37]/30 shadow-lg bg-white">
                    <div className="aspect-[4/3]">
                      <ResilientImage
                        src="/src/assets/images/cat_return_gifts_1796996474871.jpg"
                        alt="Bride and Groom Return Gift Hampers at SAI SRI FANCY"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeView === 'custom-orders' && <CustomOrderPage user={customer} />}

        {activeView === 'track-order' && <TrackOrderPage />}

        {activeView === 'account' && (
          <CustomerAccountView
            user={customer}
            addresses={addresses}
            orders={customerOrders}
            customOrders={customerCustomOrders}
            onRefreshAccount={fetchCustomerAccount}
            onAuthSuccess={(u) => {
              setCustomer(u);
              void fetchCustomerAccount();
            }}
            onLogout={() => {
              setCustomer(null);
              setAddresses([]);
              setCustomerOrders([]);
              setCustomerCustomOrders([]);
            }}
          />
        )}

        {activeView === 'admin' && <AdminDashboard onStorefrontUpdated={fetchStorefront} />}
      </main>

      <footer className="bg-[#241338] text-[#EDE9FE] py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5">
              <LotusEmblem className="w-6 h-6 text-[#FCD34D]" />
              <span className="font-display text-xl font-bold text-[#FFFDF9]">SAI SRI FANCY</span>
            </div>
            <p className="text-xs text-[#C4B5FD] max-w-md leading-relaxed">
              Your trusted Indian boutique for student stationery, ladies&apos; fancy collections,
              handcrafted marriage coconuts, bride &amp; groom return gifts, and Vinayaka Chavithi Utti
              designs.
            </p>
            <p className="text-xs text-[#FCD34D] font-mono">
              WhatsApp Concierge: +91 8790234274 · India (₹ INR)
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold text-white uppercase tracking-wider">Storefront</p>
            <div className="flex flex-col gap-1.5 text-[#C4B5FD]">
              <button
                type="button"
                onClick={() => handleNavigate('home', 'catalog')}
                className="text-left hover:text-white"
              >
                All Collections
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('custom-orders')}
                className="text-left hover:text-white"
              >
                Customized Orders
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('track-order')}
                className="text-left hover:text-white"
              >
                Track Order
              </button>
            </div>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold text-white uppercase tracking-wider">Accounts &amp; Support</p>
            <div className="flex flex-col gap-1.5 text-[#C4B5FD]">
              <button
                type="button"
                onClick={() => handleNavigate('account')}
                className="text-left hover:text-white"
              >
                Customer Login &amp; Orders
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                className="text-left hover:text-white"
              >
                Administrator Portal
              </button>
              <a
                href="https://wa.me/918790234274"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white"
              >
                WhatsApp +91 8790234274
              </a>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-[#A78BFA]">
          <span>© {new Date().getFullYear()} SAI SRI FANCY. All rights reserved.</span>
          <span>Cash on Delivery · UPI · Google Pay · PhonePe · Razorpay</span>
        </div>
      </footer>

      {/* Floating WhatsApp Contact Button */}
      <a
        href="https://wa.me/918790234274?text=Hello%20SAI%20SRI%20FANCY%2C%20I%20have%20a%20question."
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Contact SAI SRI FANCY on WhatsApp"
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#047857] text-white text-xs font-semibold shadow-lg hover:bg-[#065F46] transition-transform hover:scale-105"
      >
        <MessageCircle className="w-4 h-4" />
        <span className="hidden sm:inline">WhatsApp</span>
      </a>

      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemove={handleRemoveCartItem}
        onProceedToCheckout={() => {
          setCartOpen(false);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        items={cart}
        offers={offers}
        user={customer}
        savedAddresses={addresses}
        onClose={() => setCheckoutOpen(false)}
        onOrderComplete={handleOrderComplete}
      />
    </div>
  );
}
