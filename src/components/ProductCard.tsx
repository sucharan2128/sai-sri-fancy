import React, { useState } from 'react';
import { Minus, Plus, ShoppingBag, Zap } from 'lucide-react';
import type { Product } from '../types';
import { ResilientImage } from './BrandMark';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
  onAddToCart: (product: Product, quantity: number) => void;
  onBuyNow: (product: Product, quantity: number) => void;
}

export function ProductCard({ product, onSelect, onAddToCart, onBuyNow }: ProductCardProps) {
  const [qty, setQty] = useState(1);
  const outOfStock = product.stock <= 0;
  const maxQty = Math.max(1, product.stock);

  const sectionLabelMap: Record<string, string> = {
    featured: 'Featured',
    bestseller: 'Best Seller',
    new_arrival: 'New Arrival',
    wedding: 'Wedding Special',
    festival: 'Festive Edition',
  };

  return (
    <article className="group bg-white rounded-xl border border-[#4C1D95]/10 overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[#4C1D95]/8">
      {/* 70% imagery focus */}
      <button
        type="button"
        onClick={() => onSelect(product)}
        className="relative aspect-[4/3] w-full bg-[#FAF6F0] overflow-hidden text-left focus-visible:outline-2 focus-visible:outline-[#5B21B6]"
      >
        <ResilientImage
          src={product.image_url}
          alt={product.name}
          fallbackTitle={product.name}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      </button>

      <div className="p-4 sm:p-5 flex-1 flex flex-col">
        {/* Clean unboxed metadata (Zero-Pill Discipline) */}
        <div className="flex items-center justify-between gap-2 text-xs text-[#6B4E8A] mb-1.5">
          <span className="truncate">{product.category_name || 'Boutique Collection'}</span>
          <span className="shrink-0 font-medium text-[#9A3412]">
            {outOfStock
              ? 'Out of Stock'
              : sectionLabelMap[product.section_tag] || `${product.stock} in stock`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onSelect(product)}
          className="text-left focus-visible:outline-2 focus-visible:outline-[#5B21B6] rounded"
        >
          <h3 className="text-base font-semibold text-[#241338] leading-snug line-clamp-2 group-hover:text-[#5B21B6] transition-colors">
            {product.name}
          </h3>
        </button>

        <p className="text-xs text-[#5E4B73] mt-1.5 line-clamp-2 leading-relaxed">
          {product.description}
        </p>

        <div className="mt-auto pt-4">
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="font-mono text-base font-semibold text-[#3B0764]">
                ₹{product.price.toLocaleString('en-IN')}
              </span>
              {product.original_price && product.original_price > product.price && (
                <span className="font-mono text-xs text-[#8C7A9E] line-through">
                  ₹{product.original_price.toLocaleString('en-IN')}
                </span>
              )}
            </div>
            {!outOfStock && (
              <div className="flex items-center border border-[#4C1D95]/15 rounded-lg bg-[#FAF6F0]">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="p-1.5 text-[#4C1D95] hover:bg-[#EDE9FE] rounded-l-lg transition-colors"
                  aria-label={`Decrease quantity for ${product.name}`}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-2.5 text-xs font-mono font-medium tabular-nums text-[#241338]">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                  className="p-1.5 text-[#4C1D95] hover:bg-[#EDE9FE] rounded-r-lg transition-colors"
                  aria-label={`Increase quantity for ${product.name}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => onAddToCart(product, qty)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#4C1D95]/25 text-[#3B0764] text-xs font-semibold hover:bg-[#F5F0FF] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              <span>Add to Cart</span>
            </button>
            <button
              type="button"
              disabled={outOfStock}
              onClick={() => onBuyNow(product, qty)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] text-[#FFFDF9] text-xs font-semibold hover:from-[#3B0764] hover:to-[#5B21B6] disabled:opacity-45 disabled:cursor-not-allowed transition-all shadow-sm whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5 text-[#FCD34D] shrink-0" />
              <span>Buy Now</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
