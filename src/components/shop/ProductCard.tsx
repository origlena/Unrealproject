import React, { memo, useState } from 'react';
import { Product } from '../../types';
import { ShoppingBag, Check, Package, Sparkles } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { WishlistButton } from '../common/WishlistButton';
import { computeDiscountPercent } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';

interface ProductCardProps {
  product: Product;
  onView: (slug: string) => void;
  badgeOverride?: 'TRENDING' | 'NEW' | null;
}

export const ProductCard: React.FC<ProductCardProps> = memo(({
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
  const isNew = Boolean(
    product.createdAt && Date.now() - new Date(product.createdAt).getTime() <= 30 * 24 * 60 * 60 * 1000
  );

  const topLeftBadge = product.featured || badgeOverride === 'TRENDING'
    ? { label: 'Bestseller', className: 'bg-[#0B5D2A] text-white' }
    : badgeOverride === 'NEW' || isNew
    ? { label: 'New', className: 'bg-[#4D9A1D] text-white' }
    : hasDiscount
    ? { label: `${discountPercent}% OFF`, className: 'bg-[#FEE2E2] text-[#DC2626]' }
    : null;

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
      {...getPrefetchHandlers(`/product/${product.slug}`)}
      className="group flex flex-col bg-white rounded-2xl border border-[#E2E8E4] hover:border-[#0B5D2A]/35 hover:shadow-[0_10px_28px_rgba(6,44,21,0.08)] active:scale-[0.985] transition-[border-color,box-shadow,transform] duration-150 overflow-hidden cursor-pointer h-full"
    >
      {/* Clean 4:3 Product Image */}
      <div className="relative aspect-[4/3] w-full bg-[#F5F7F6] overflow-hidden">
        {product.thumbnail && !imgError ? (
          <img
            src={product.thumbnail}
            alt={product.name}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full technical-grid flex flex-col items-center justify-center p-4 text-center gap-1.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8E4] flex items-center justify-center text-[#0B5D2A]">
              <Package className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A948E]">
              {product.categoryName || 'Hardware Kit'}
            </span>
          </div>
        )}

        {/* Top-Left Pill Badge */}
        {topLeftBadge && (
          <span
            className={`absolute top-2 left-2 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide shadow-2xs ${topLeftBadge.className}`}
          >
            {topLeftBadge.label}
          </span>
        )}

        {/* Top-Right Wishlist Heart */}
        <div className="absolute top-2 right-2 z-10">
          <WishlistButton
            type="product"
            id={product.id}
            itemTitle={product.name}
            size="sm"
            className="bg-white/95 border border-[#E2E8E4] text-[#5A655E]"
          />
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-col flex-1 p-3 sm:p-3.5 gap-1.5">
        <h3 className="text-[13px] sm:text-sm font-bold text-[#111814] leading-snug line-clamp-2 min-h-[2.45em] group-hover:text-[#0B5D2A] transition-colors">
          {product.name}
        </h3>

        <p className="text-[11px] text-[#5A655E] line-clamp-1">
          {product.shortDescription || product.categoryName || 'Tested electronics kit'}
        </p>

        {/* Honest Status Line (no fake ratings) */}
        <div className="flex items-center justify-between gap-1.5 pt-0.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#5A655E] truncate">
            {isNew ? (
              <>
                <Sparkles className="w-3 h-3 text-[#4D9A1D] shrink-0" />
                <span className="text-[#0B5D2A]">New Launch</span>
              </>
            ) : (
              <span>{product.difficulty || product.categoryName || 'STEM Kit'}</span>
            )}
          </span>
          <span
            className={`text-[10px] font-semibold shrink-0 ${
              isOutOfStock ? 'text-[#DC2626]' : 'text-[#0B5D2A]'
            }`}
          >
            {isOutOfStock ? 'Out of stock' : product.stock <= 5 ? `${product.stock} left` : 'In Stock'}
          </span>
        </div>

        {/* Price + Stacked Full-Width Add Button */}
        <div className="pt-2 mt-auto space-y-2 border-t border-[#F0F3F1]">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-sm sm:text-base font-extrabold text-[#111814] tabular-nums leading-none">
              {product.currency || '₹'}{product.price.toLocaleString('en-IN')}
            </span>
            {hasDiscount && (
              <span className="text-[11px] text-[#8A948E] line-through tabular-nums leading-none">
                {product.currency || '₹'}{product.compareAtPrice!.toLocaleString('en-IN')}
              </span>
            )}
            {hasDiscount && (
              <span className="ml-auto px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#DC2626] text-[9px] font-bold tabular-nums leading-none">
                -{discountPercent}%
              </span>
            )}
          </div>

          <button
            type="button"
            id={`add-to-cart-btn-${product.id}`}
            onClick={handleAddToCart}
            disabled={isOutOfStock}
            className={`w-full h-9 px-3 rounded-xl text-xs font-bold transition-[background-color,transform] duration-150 inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
              isOutOfStock
                ? 'bg-[#EDF1EE] text-[#8A948E] cursor-not-allowed'
                : added
                ? 'bg-[#4D9A1D] text-white cursor-pointer active:scale-[0.97]'
                : 'bg-[#0B5D2A] hover:bg-[#07421D] text-white cursor-pointer active:scale-[0.97]'
            }`}
          >
            {added ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Added</span>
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
});

ProductCard.displayName = 'ProductCard';
