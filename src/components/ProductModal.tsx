import React, { useState } from 'react';
import { Check, Minus, Plus, ShoppingBag, X, Zap } from 'lucide-react';
import type { Product } from '../types';
import { ResilientImage } from './BrandMark';

interface ProductModalProps {
  product: Product | null;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onBuyNow: (product: Product, quantity: number) => void;
}

export function ProductModal({ product, onClose, onAddToCart, onBuyNow }: ProductModalProps) {
  const [qty, setQty] = useState(1);

  if (!product) return null;
  const outOfStock = product.stock <= 0;
  const maxQty = Math.max(1, product.stock);
  const discountPct =
    product.original_price && product.original_price > product.price
      ? Math.round(((product.original_price - product.price) / product.original_price) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1E0B33]/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div className="bg-[#FFFDF9] rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl border border-[#4C1D95]/15 grid grid-cols-1 md:grid-cols-2">
        <div className="relative bg-[#FAF6F0] aspect-[4/3] md:aspect-auto md:min-h-[380px]">
          <ResilientImage
            src={product.image_url}
            alt={product.name}
            fallbackTitle={product.name}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-4">
              <p className="text-xs font-medium text-[#6B4E8A]">
                {product.category_name || 'SAI SRI FANCY Collection'}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-[#5E4B73] hover:bg-[#F5F0FF] hover:text-[#3B0764]"
                aria-label="Close product details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <h2 className="font-display text-2xl font-bold text-[#241338] mt-2 leading-snug">
              {product.name}
            </h2>

            <div className="flex items-baseline gap-3 mt-4 tabular-nums">
              <span className="font-mono text-2xl font-bold text-[#3B0764]">
                ₹{product.price.toLocaleString('en-IN')}
              </span>
              {product.original_price && product.original_price > product.price && (
                <>
                  <span className="font-mono text-sm text-[#8C7A9E] line-through">
                    ₹{product.original_price.toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs font-semibold text-[#9A3412]">
                    Save {discountPct}%
                  </span>
                </>
              )}
            </div>

            <p className="text-sm text-[#4A3563] leading-relaxed mt-4">{product.description}</p>

            <div className="mt-5 pt-4 border-t border-[#4C1D95]/10 flex items-center justify-between text-xs text-[#4A3563]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Check className="w-4 h-4 text-[#047857]" />
                {outOfStock ? 'Currently Out of Stock' : `In Stock · ${product.stock} units available`}
              </span>
              <span>COD &amp; UPI Accepted</span>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            {!outOfStock && (
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#3B0764]">Select Quantity</span>
                <div className="flex items-center border border-[#4C1D95]/20 rounded-lg bg-[#FAF6F0]">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="p-2 text-[#4C1D95] hover:bg-[#EDE9FE] rounded-l-lg"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 font-mono text-sm font-semibold tabular-nums">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                    className="p-2 text-[#4C1D95] hover:bg-[#EDE9FE] rounded-r-lg"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => {
                  onAddToCart(product, qty);
                  onClose();
                }}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[#4C1D95]/30 text-[#3B0764] text-sm font-semibold hover:bg-[#F5F0FF] disabled:opacity-45 transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                Add to Cart
              </button>
              <button
                type="button"
                disabled={outOfStock}
                onClick={() => {
                  onBuyNow(product, qty);
                  onClose();
                }}
                className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-white text-sm font-semibold hover:from-[#3B0764] hover:to-[#5B21B6] disabled:opacity-45 shadow-md transition-all"
              >
                <Zap className="w-4 h-4 text-[#FCD34D]" />
                Buy Now
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
