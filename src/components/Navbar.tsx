import React, { useState } from 'react';
import { Menu, Search, ShoppingBag, X } from 'lucide-react';
import { LotusEmblem } from './BrandMark';

export type AppView = 'home' | 'custom-orders' | 'track-order' | 'account' | 'admin';

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView, anchor?: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  onOpenSearch: () => void;
  customerName?: string;
}

export function Navbar({
  activeView,
  onNavigate,
  cartCount,
  onOpenCart,
  onOpenSearch,
  customerName,
}: NavbarProps) {
  const [bannerVisible, setBannerVisible] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (view: AppView, anchor?: string) => {
    setMobileMenuOpen(false);
    onNavigate(view, anchor);
  };

  return (
    <div className="sticky top-0 z-40">
      {bannerVisible && (
        <div className="h-8 bg-[#3B0764] text-[#FFFDF9] flex items-center justify-between px-4 text-xs overflow-hidden">
          <div className="flex-1 overflow-hidden mr-3">
            <div className="animate-marquee whitespace-nowrap flex items-center gap-10">
              <span>Welcome to SAI SRI FANCY — Luxury Indian Stationery, Ladies&apos; Fancy &amp; Festive Boutique</span>
              <span aria-hidden="true">·</span>
              <span>Festive Offer: Use code FESTIVE10 for 10% off orders above ₹999</span>
              <span aria-hidden="true">·</span>
              <span>Direct WhatsApp Concierge: +91 8790234274</span>
              <span aria-hidden="true">·</span>
              <span>Welcome to SAI SRI FANCY — Cash on Delivery &amp; UPI / Razorpay Available</span>
              <span aria-hidden="true">·</span>
              <span>Welcome to SAI SRI FANCY — Luxury Indian Stationery, Ladies&apos; Fancy &amp; Festive Boutique</span>
              <span aria-hidden="true">·</span>
              <span>Festive Offer: Use code FESTIVE10 for 10% off orders above ₹999</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBannerVisible(false)}
            className="text-[#EDE9FE] hover:text-white p-1 shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
            aria-label="Dismiss announcement bar"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="bg-[#FFFDF9]/95 backdrop-blur-md border-b border-[#4C1D95]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Title */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#5B21B6] rounded"
          >
            <LotusEmblem className="w-6 h-6 text-[#5B21B6] shrink-0" />
            <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#3B0764] whitespace-nowrap">
              SAI SRI FANCY
            </span>
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#4A3563]">
            <button
              type="button"
              onClick={() => handleNav('home', 'catalog')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#3B0764] hover:underline underline-offset-4 ${
                activeView === 'home' ? 'text-[#3B0764] font-semibold' : ''
              }`}
            >
              Collections
            </button>
            <button
              type="button"
              onClick={() => handleNav('custom-orders')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#3B0764] hover:underline underline-offset-4 ${
                activeView === 'custom-orders' ? 'text-[#3B0764] font-semibold underline' : ''
              }`}
            >
              Custom Orders
            </button>
            <button
              type="button"
              onClick={() => handleNav('track-order')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#3B0764] hover:underline underline-offset-4 ${
                activeView === 'track-order' ? 'text-[#3B0764] font-semibold underline' : ''
              }`}
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => handleNav('account')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#3B0764] hover:underline underline-offset-4 ${
                activeView === 'account' ? 'text-[#3B0764] font-semibold underline' : ''
              }`}
            >
              {customerName ? `Hi, ${customerName.split(' ')[0]}` : 'Customer Login'}
            </button>
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#3B0764] hover:underline underline-offset-4 ${
                activeView === 'admin' ? 'text-[#3B0764] font-semibold underline' : ''
              }`}
            >
              Admin
            </button>
          </nav>

          {/* Zone 3: Search + Primary Shopping Bag Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              className="p-2.5 rounded-lg text-[#4A3563] hover:text-[#3B0764] hover:bg-[#F5F0FF] transition-colors focus-visible:outline-2 focus-visible:outline-[#5B21B6]"
              aria-label="Search products"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4C1D95] text-[#FFFDF9] text-sm font-medium hover:bg-[#3B0764] transition-all shadow-sm whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
            >
              <ShoppingBag className="w-4 h-4 text-[#FCD34D]" />
              <span className="tabular-nums">Bag ({cartCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2.5 rounded-lg text-[#3B0764] hover:bg-[#F5F0FF] transition-colors"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#4C1D95]/10 bg-[#FFFDF9] px-4 py-3 flex flex-col gap-2 text-sm font-medium text-[#3B0764]">
            <button
              type="button"
              onClick={() => handleNav('home', 'catalog')}
              className="py-2.5 px-3 text-left rounded-lg hover:bg-[#F5F0FF]"
            >
              Collections
            </button>
            <button
              type="button"
              onClick={() => handleNav('custom-orders')}
              className="py-2.5 px-3 text-left rounded-lg hover:bg-[#F5F0FF]"
            >
              Custom Orders
            </button>
            <button
              type="button"
              onClick={() => handleNav('track-order')}
              className="py-2.5 px-3 text-left rounded-lg hover:bg-[#F5F0FF]"
            >
              Track Order
            </button>
            <button
              type="button"
              onClick={() => handleNav('account')}
              className="py-2.5 px-3 text-left rounded-lg hover:bg-[#F5F0FF]"
            >
              {customerName ? `Account (${customerName})` : 'Customer Login & Register'}
            </button>
            <button
              type="button"
              onClick={() => handleNav('admin')}
              className="py-2.5 px-3 text-left rounded-lg hover:bg-[#F5F0FF]"
            >
              Admin Dashboard
            </button>
          </div>
        )}
      </header>
    </div>
  );
}
