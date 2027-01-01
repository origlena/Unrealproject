import React, { memo, useState } from 'react';
import { Product } from '../../types';
import { Package } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { WishlistButton } from '../common/WishlistButton';
import { computeDiscountPercent } from '../../utils/storefront';
import { normalizeDisplayCurrency } from '../../utils/catalog';
import { getPrefetchHandlers } from '../../utils/prefetch';
import { MorphCartControl } from '../ui/TactileUI';

interface ProductCardProps {
  product: Product;
  onView: (slug: string) => void;
  badgeOverride?: 'TRENDING' | 'NEW' | null;
}

export const ProductCard: React.FC<ProductCardProps> = memo(({
  product,
  onView,
  badgeOverride,
}) => {
  const { items, addToCart, updateQuantity } = useCart();
  const [imgError, setImgError] = useState(false);

  const discountPercent = computeDiscountPercent(product.price, product.compareAtPrice);
  const hasDiscount = discountPercent > 0;
  const maxStock = Math.max(0, Math.floor(product.stock || 0));
  const isOutOfStock = maxStock <= 0;
  const cartItem = items.find((i) => i.product.id === product.id);
  const currentQty = cartItem?.quantity || 0;

  const topBadge = isOutOfStock
    ? { label: 'Sold Out', className: 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]' }
    : hasDiscount
    ? { label: `${discountPercent}% OFF`, className: 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]' }
    : badgeOverride === 'TRENDING'
    ? { label: 'Popular', className: 'bg-[#C4F82A] text-[#0F172A] border border-[#9BCC14]' }
    : badgeOverride === 'NEW'
    ? { label: 'New', className: 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]' }
    : null;

  const subtitleText =
    product.shortDescription || product.categoryName || product.difficulty || 'Tested electronics hardware';

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    addToCart(product, 1);
  };

  const handleDecrement = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentQty <= 0) return;
    updateQuantity(product.id, currentQty - 1);
  };

  const handleIncrement = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentQty >= maxStock) return;
    updateQuantity(product.id, currentQty + 1);
  };

  return (
    <article
      id={`product-card-${product.id}`}
      onClick={() => onView(product.slug)}
      {...getPrefetchHandlers(`/product/${product.slug}`, product.thumbnail)}
      className="group flex flex-col clay-card rounded-2xl hover:-translate-y-0.5 overflow-hidden cursor-pointer h-full"
    >
      {/* Clean 4:3 Product Image */}
      <div className="relative aspect-[4/3] w-full bg-[#F1F5F9] overflow-hidden">
        {product.thumbnail && !imgError ? (
          <img
            src={product.thumbnail}
            alt={
              product.productType === 'part' || product.product_type === 'part'
                ? `${product.name} — Buy Electronic Components Online India | CraftoLearn`
                : `${product.name} — CraftoLearn DIY Electronics Kit India`
            }
            width={400}
            height={300}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full technical-grid flex flex-col items-center justify-center p-4 text-center gap-1.5">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#E5E7EB] flex items-center justify-center text-[#2563EB] shadow-2xs">
              <Package className="w-4.5 h-4.5" strokeWidth={2} />
            </div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#64748B]">
              {product.categoryName || 'Hardware'}
            </span>
          </div>
        )}

        {topBadge && (
          <span
            className={`absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold tracking-tight ${topBadge.className}`}
          >
            {topBadge.label}
          </span>
        )}

        <div className="absolute top-2 right-2 z-10">
          <WishlistButton
            type="product"
            id={product.id}
            itemTitle={product.name}
            size="sm"
          />
        </div>
      </div>

      {/* Clean Body */}
      <div className="flex flex-col flex-1 p-3 sm:p-3.5 gap-1.5">
        <h3 className="text-[13px] sm:text-sm font-bold text-[#0F172A] leading-snug line-clamp-2 min-h-[2.45em] group-hover:text-[#2563EB] transition-colors">
          <a
            href={`/product/${encodeURIComponent(product.slug)}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onView(product.slug);
            }}
            className="hover:underline focus-visible:outline-none focus-visible:underline"
          >
            {product.name}
          </a>
        </h3>

        <p className="text-[11px] font-medium text-[#64748B] line-clamp-1">
          {subtitleText}
        </p>

        <div className="pt-2 mt-auto flex flex-col gap-2.5">
          <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
            <span className="text-[15px] sm:text-base font-mono font-extrabold text-[#0F172A] tabular-nums leading-none">
              {normalizeDisplayCurrency(product.currency)}
              {product.price.toLocaleString('en-IN')}
            </span>
            {hasDiscount && product.compareAtPrice && (
              <span className="text-[11px] font-mono text-[#64748B] line-through tabular-nums leading-none">
                {normalizeDisplayCurrency(product.currency)}
                {product.compareAtPrice.toLocaleString('en-IN')}
              </span>
            )}
          </div>

          <MorphCartControl
            quantity={currentQty}
            inStock={!isOutOfStock}
            onAdd={handleAddToCart}
            onIncrement={handleIncrement}
            onDecrement={handleDecrement}
            addLabel="Add"
            disabled={currentQty >= maxStock}
          />
        </div>
      </div>
    </article>
  );
});

ProductCard.displayName = 'ProductCard';
