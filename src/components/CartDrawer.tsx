import React from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { CartItem } from '../types';
import { ResilientImage } from './BrandMark';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (productId: number, quantity: number) => void;
  onRemove: (productId: number) => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  open,
  items,
  onClose,
  onUpdateQty,
  onRemove,
  onProceedToCheckout,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1E0B33]/50 backdrop-blur-xs">
      <div
        className="w-full max-w-md bg-[#FFFDF9] h-full flex flex-col shadow-2xl border-l border-[#4C1D95]/15"
        role="dialog"
        aria-modal="true"
        aria-label="Shopping Bag"
      >
        <div className="px-6 py-5 border-b border-[#4C1D95]/10 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-[#3B0764]">Your Shopping Bag</h2>
            <p className="text-xs text-[#6B4E8A] tabular-nums">{totalQty} item(s) selected</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#5E4B73] hover:bg-[#F5F0FF] hover:text-[#3B0764]"
            aria-label="Close bag"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-14 h-14 rounded-full bg-[#F5F0FF] flex items-center justify-center text-[#5B21B6] mb-4">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <p className="font-display text-lg font-semibold text-[#3B0764]">Your bag is empty</p>
              <p className="text-sm text-[#6B4E8A] mt-1 max-w-xs">
                Explore our stationery, silk bangles, marriage coconuts, and Vinayaka Chavithi collections.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.productId}
                className="flex gap-3.5 pb-4 border-b border-[#4C1D95]/10 last:border-b-0"
              >
                <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#FAF6F0] shrink-0">
                  <ResilientImage
                    src={item.imageUrl}
                    alt={item.name}
                    fallbackTitle={item.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-[#6B4E8A] truncate">{item.categoryName}</p>
                  <h3 className="text-sm font-semibold text-[#241338] truncate mt-0.5">{item.name}</h3>
                  <p className="font-mono text-sm font-semibold text-[#3B0764] mt-1 tabular-nums">
                    ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                  </p>
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center border border-[#4C1D95]/15 rounded-lg bg-[#FAF6F0]">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.productId, item.quantity - 1)}
                        className="p-1 text-[#4C1D95] hover:bg-[#EDE9FE] rounded-l-lg"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2.5 text-xs font-mono tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.productId, Math.min(item.stock, item.quantity + 1))}
                        className="p-1 text-[#4C1D95] hover:bg-[#EDE9FE] rounded-r-lg"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(item.productId)}
                      className="text-xs text-[#9F1239] hover:text-[#881337] inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="p-6 border-t border-[#4C1D95]/10 bg-[#FAF6F0] space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#4A3563]">Subtotal</span>
              <span className="font-mono text-lg font-bold text-[#3B0764] tabular-nums">
                ₹{subtotal.toLocaleString('en-IN')}
              </span>
            </div>
            <p className="text-xs text-[#6B4E8A]">
              Cash on Delivery and Online Payments (UPI, Google Pay, PhonePe, Cards) supported at checkout.
            </p>
            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full py-3 px-5 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-white text-sm font-semibold hover:from-[#3B0764] hover:to-[#5B21B6] shadow-md transition-all"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
