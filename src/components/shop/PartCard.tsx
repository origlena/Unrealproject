import React, { memo, useState } from 'react';
import { Cpu, Minus, Package, Plus } from 'lucide-react';
import { Product } from '../../types';
import { useCart } from '../../context/CartContext';
import { extractProductSpecs, safeNumber, safeString } from '../../utils/catalog';
import { computeDiscountPercent } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';
import { WishlistButton } from '../common/WishlistButton';

interface PartCardProps {
  product: Product;
  onView: (slug: string) => void;
}

export const PartCard: React.FC<PartCardProps> = memo(({ product, onView }) => {
  const { items, addToCart, updateQuantity } = useCart();
  const [imgError, setImgError] = useState(false);

  const safeName = safeString(product?.name, 'Hardware Component');
  const safeSlug = safeString(product?.slug || product?.id);
  const safeCategory = safeString(product?.categoryName);
  const safeCurrency = safeString(product?.currency, '₹') || '₹';
  const safePrice = Math.max(0, safeNumber(product?.price, 0));
  const safeCompareAt =
    product?.compareAtPrice !== undefined && product?.compareAtPrice !== null
      ? safeNumber(product.compareAtPrice, 0)
      : undefined;

  const cartItem = items.find((i) => i.product.id === product.id);
  const currentQty = cartItem?.quantity || 0;
  const maxStock = Math.max(0, Math.floor(safeNumber(product?.stock, 0)));
  const isOutOfStock = maxStock <= 0;

  const discountPercent = computeDiscountPercent(safePrice, safeCompareAt);
  const hasDiscount = discountPercent > 0 && typeof safeCompareAt === 'number' && safeCompareAt > safePrice;
  const specs = extractProductSpecs(product, 2);
  const subtitleText =
    specs.length > 0
      ? specs.join(' · ')
      : safeString(product.shortDescription) || safeCategory || 'Bench-tested component';
  const detailPath = `/product/${safeSlug}`;

  const topBadge = isOutOfStock
    ? { label: 'Out of Stock', className: 'bg-[#FEF2F2] text-[#DC2626]' }
    : hasDiscount
    ? { label: `${discountPercent}% OFF`, className: 'bg-[#EEF6F1] text-[#0B5D2A]' }
    : null;

  const handleAdd = (e: React.MouseEvent) => {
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
      id={`part-card-${product.id}`}
      onClick={() => onView(safeSlug)}
      {...getPrefetchHandlers(detailPath, product.thumbnail)}
      className="group flex flex-col bg-white rounded-xl border border-[#EAECEB] hover:border-[#0B5D2A]/35 hover:-translate-y-0.5 transition-[border-color,transform] duration-150 overflow-hidden cursor-pointer h-full will-change-transform"
    >
      {/* Clean 4:3 Image Frame */}
      <div className="relative aspect-[4/3] w-full bg-[#F6F7F6] overflow-hidden">
        {product.thumbnail && !imgError ? (
          <img
            src={product.thumbnail}
            alt={safeName}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center gap-1.5">
            <div className="w-9 h-9 rounded-lg bg-white border border-[#EAECEB] flex items-center justify-center text-[#0B5D2A]">
              {safeCategory.toLowerCase().includes('mcu') ||
              safeName.toLowerCase().includes('esp') ||
              safeName.toLowerCase().includes('arduino') ? (
                <Cpu className="w-4.5 h-4.5" />
              ) : (
                <Package className="w-4.5 h-4.5" />
              )}
            </div>
            <span className="text-[10px] font-medium uppercase tracking-wider text-[#8A948E]">
              {safeCategory || 'Part'}
            </span>
          </div>
        )}

        {topBadge && (
          <span
            className={`absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold tracking-tight ${topBadge.className}`}
          >
            {topBadge.label}
          </span>
        )}

        <div className="absolute top-2 right-2 z-10">
          <WishlistButton
            type="product"
            id={product.id}
            itemTitle={safeName}
            size="sm"
            className="bg-white/95 border border-[#EAECEB] text-[#647068]"
          />
        </div>
      </div>

      {/* Minimal Body */}
      <div className="flex flex-col flex-1 p-3 gap-1">
        <h3 className="text-[13px] sm:text-sm font-semibold text-[#111613] leading-snug line-clamp-2 min-h-[2.45em] group-hover:text-[#0B5D2A] transition-colors">
          {safeName}
        </h3>

        <p className="text-[11px] text-[#647068] line-clamp-1">
          {subtitleText}
        </p>

        {/* Bottom Price + Compact Add / Stepper */}
        <div className="pt-2.5 mt-auto flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
            <span className="text-sm sm:text-[15px] font-mono font-bold text-[#111613] tabular-nums leading-none">
              {safeCurrency}
              {safePrice.toLocaleString('en-IN')}
            </span>
            {hasDiscount && (
              <span className="text-[11px] font-mono text-[#8A948E] line-through tabular-nums leading-none">
                {safeCurrency}
                {safeCompareAt.toLocaleString('en-IN')}
              </span>
            )}
          </div>

          <div className="shrink-0">
            {currentQty > 0 ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center h-8 rounded-lg bg-[#0B5D2A] text-white overflow-hidden"
              >
                <button
                  type="button"
                  onClick={handleDecrement}
                  aria-label={`Decrease quantity of ${product.name}`}
                  className="w-7 h-8 flex items-center justify-center hover:bg-[#07421D] active:scale-95 transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-5 text-center text-xs font-mono font-bold tabular-nums select-none">
                  {currentQty}
                </span>
                <button
                  type="button"
                  onClick={handleIncrement}
                  disabled={currentQty >= maxStock}
                  aria-label={`Increase quantity of ${product.name}`}
                  className="w-7 h-8 flex items-center justify-center hover:bg-[#07421D] disabled:opacity-45 disabled:cursor-not-allowed active:scale-95 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                id={`quick-add-part-${product.id}`}
                onClick={handleAdd}
                disabled={isOutOfStock}
                className={`h-8 px-3 rounded-lg text-xs font-semibold transition-[background-color,transform] duration-150 inline-flex items-center justify-center whitespace-nowrap ${
                  isOutOfStock
                    ? 'bg-[#F2F4F3] text-[#8A948E] cursor-not-allowed'
                    : 'bg-[#0B5D2A] hover:bg-[#07421D] text-white active:scale-[0.97] cursor-pointer'
                }`}
              >
                {isOutOfStock ? 'Sold Out' : 'Add'}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
});

PartCard.displayName = 'PartCard';
