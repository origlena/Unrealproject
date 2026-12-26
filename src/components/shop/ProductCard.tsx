import React, { useState } from 'react';
import { Product } from '../../types';
import { ShoppingBag, Check, Package } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { WishlistButton } from '../common/WishlistButton';
import { computeDiscountPercent, extractPrimaryPlatformTag, getTechPills } from '../../utils/storefront';

interface ProductCardProps {
  product: Product;
  onView: (slug: string) => void;
  badgeOverride?: 'TRENDING' | 'NEW' | null;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onView,
  badgeOverride = null,
}) => {
  const { addToCart } = useCart();
  const [added, setAdded] = useState(false);
  const [imgError, setImgError] = useState(false);

  const discountPercent = computeDiscountPercent(product.price, product.compareAtPrice);
  const hasDiscount = discountPercent > 0;
  const isOutOfStock = product.stock <= 0;
  const isLowStock = product.stock > 0 && product.stock <= 5;
  const isNew = Boolean(
    product.createdAt && Date.now() - new Date(product.createdAt).getTime() <= 30 * 24 * 60 * 60 * 1000
  );

  const topLeftBadge = hasDiscount
    ? { label: `SAVE ${discountPercent}%`, className: 'bg-[#059669] text-white' }
    : badgeOverride === 'TRENDING' || product.featured
    ? { label: 'TRENDING', className: 'bg-[#0F172A] text-white' }
    : badgeOverride === 'NEW' || isNew
    ? { label: 'NEW', className: 'bg-[#1D4ED8] text-white' }
    : null;

  const platformTag = extractPrimaryPlatformTag(
    `${product.name} ${product.categoryName || ''} ${product.shortDescription || ''}`
  );
  const techPills = getTechPills(platformTag, product.difficulty, true);

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    const res = addToCart(product, 1);
    if (res.success) {
      setAdded(true);
      setTimeout(() => setAdded(false), 1600);
    }
  };

  return (
    <article
      id={`product-card-${product.id}`}
      onClick={() => onView(product.slug)}
      className="group flex flex-col bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#CBD5E1] hover:shadow-[0_10px_28px_rgba(15,23,42,0.06)] transition-all duration-200 overflow-hidden cursor-pointer h-full"
    >
      {/* 4:3 Clean Framed Image */}
      <div className="relative aspect-[4/3] w-full bg-[#F1F5F9] border-b border-[#E2E8F0] overflow-hidden">
        {product.thumbnail && !imgError ? (
          <img
            src={product.thumbnail}
            alt={product.name}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            referrerPolicy="no-referrer"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full technical-grid flex flex-col items-center justify-center p-4 text-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center text-[#64748B]">
              <Package className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#64748B]">
              {product.categoryName || 'HARDWARE KIT'}
            </span>
          </div>
        )}

        {/* Top-Left Compact Badge */}
        {topLeftBadge && (
          <span
            className={`absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-wider ${topLeftBadge.className}`}
          >
            {topLeftBadge.label}
          </span>
        )}

        {/* Top-Right Circular Wishlist Heart */}
        <div className="absolute top-2.5 right-2.5 z-10">
          <WishlistButton
            type="product"
            id={product.id}
            itemTitle={product.name}
            size="sm"
            className="bg-white/95 border border-[#E2E8F0] text-[#334155]"
          />
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-col flex-1 p-4 gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#64748B] truncate">
            {product.categoryName || 'STEM HARDWARE'}
          </span>
          <span
            className={`text-[10px] font-mono font-semibold shrink-0 ${
              isOutOfStock
                ? 'text-[#DC2626]'
                : isLowStock
                ? 'text-[#EA580C]'
                : 'text-[#059669]'
            }`}
          >
            {isOutOfStock ? 'Out of stock' : isLowStock ? `${product.stock} left` : 'In Stock'}
          </span>
        </div>

        <h3 className="text-[15px] font-bold text-[#0F172A] leading-snug line-clamp-2 min-h-[2.6em] group-hover:text-[#1D4ED8] transition-colors">
          {product.name}
        </h3>

        {/* 2 Crisp Technical Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {techPills.map((pill) => (
            <span
              key={pill}
              className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#334155] text-[10px] font-mono font-medium"
            >
              {pill}
            </span>
          ))}
        </div>

        {/* Price Row */}
        <div className="pt-2.5 mt-auto border-t border-[#E2E8F0] space-y-2.5">
          <div className="flex items-baseline flex-wrap gap-2">
            <span className="text-lg font-mono font-bold text-[#0F172A] tabular-nums leading-none">
              {product.currency || '₹'}{product.price.toLocaleString('en-IN')}
            </span>
            {hasDiscount && (
              <>
                <span className="text-xs font-mono text-[#64748B] line-through tabular-nums">
                  {product.currency || '₹'}{product.compareAtPrice!.toLocaleString('en-IN')}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#059669] text-[10px] font-mono font-bold tabular-nums">
                  {discountPercent}% OFF
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            id={`add-to-cart-btn-${product.id}`}
            onClick={handleAddToCart}
            disabled={isOutOfStock}
            className={`w-full h-10 px-4 rounded-xl text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
              isOutOfStock
                ? 'bg-[#F1F5F9] text-[#64748B] border border-[#E2E8F0] cursor-not-allowed'
                : added
                ? 'bg-[#059669] text-white cursor-pointer'
                : 'bg-[#0F172A] hover:bg-[#1E293B] text-white cursor-pointer'
            }`}
          >
            {added ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Added to Cart</span>
              </>
            ) : isOutOfStock ? (
              <span>Sold Out</span>
            ) : (
              <>
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>Add to Cart</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
};
