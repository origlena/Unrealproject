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
  const isLowStock = maxStock > 0 && maxStock <= safeNumber(product?.lowStockThreshold, 5);

  const discountPercent = computeDiscountPercent(safePrice, safeCompareAt);
  const hasDiscount = discountPercent > 0 && typeof safeCompareAt === 'number' && safeCompareAt > safePrice;
  const specs = extractProductSpecs(product, 2);
  const detailPath = `/product/${safeSlug}`;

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
      {...getPrefetchHandlers(detailPath)}
      className="group flex flex-col bg-white rounded-2xl border border-[#E2E8E4] hover:border-[#0B5D2A]/40 hover:shadow-[0_10px_28px_rgba(6,44,21,0.08)] active:scale-[0.985] transition-[border-color,box-shadow,transform] duration-150 overflow-hidden cursor-pointer h-full"
    >
      {/* Clean 4:3 Image Container */}
      <div className="relative aspect-[4/3] w-full bg-[#F5F7F6] overflow-hidden">
        {product.thumbnail && !imgError ? (
          <img
            src={product.thumbnail}
            alt={safeName}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full technical-grid flex flex-col items-center justify-center p-4 text-center gap-1.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8E4] flex items-center justify-center text-[#0B5D2A]">
              {safeCategory.toLowerCase().includes('mcu') ||
              safeName.toLowerCase().includes('esp') ||
              safeName.toLowerCase().includes('arduino') ? (
                <Cpu className="w-5 h-5" />
              ) : (
                <Package className="w-5 h-5" />
              )}
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A948E]">
              {safeCategory || 'Component'}
            </span>
          </div>
        )}

        {/* Top-Left Live Stock / Discount Badge */}
        <span
          className={`absolute top-2 left-2 z-10 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-tight shadow-2xs ${
            isOutOfStock
              ? 'bg-[#FEE2E2] text-[#DC2626]'
              : isLowStock
              ? 'bg-[#FEF3C7] text-[#B45309]'
              : 'bg-[#E8F5EC] text-[#0B5D2A]'
          }`}
        >
          {isOutOfStock ? 'Out of stock' : isLowStock ? `Only ${maxStock} left` : 'In Stock'}
        </span>

        {/* Wishlist Button */}
        <div className="absolute top-2 right-2 z-10">
          <WishlistButton
            type="product"
            id={product.id}
            itemTitle={safeName}
            size="sm"
            className="bg-white/95 border border-[#E2E8E4] text-[#5A655E]"
          />
        </div>
      </div>

      {/* Dense Body */}
      <div className="flex flex-col flex-1 p-3 sm:p-3.5 gap-1.5">
        <h3 className="text-[13px] sm:text-sm font-bold text-[#111814] leading-snug line-clamp-2 min-h-[2.45em] group-hover:text-[#0B5D2A] transition-colors">
          {safeName}
        </h3>

        {/* Technical Spec Pills */}
        {specs.length > 0 ? (
          <div className="flex items-center gap-1 flex-wrap min-h-[20px]">
            {specs.map((spec) => (
              <span
                key={spec}
                className="px-1.5 py-0.5 rounded bg-[#EDF1EE] text-[#5A655E] font-mono text-[10px] font-medium leading-none truncate max-w-[115px]"
              >
                {spec}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-[#5A655E] line-clamp-1 min-h-[20px]">
            {safeString(product.shortDescription) || safeCategory || 'Tested electronic part'}
          </p>
        )}

        {/* Bottom Price + Inline Add / Stepper */}
        <div className="pt-2 mt-auto border-t border-[#F0F3F1] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-sm sm:text-[15px] font-mono font-extrabold text-[#111814] tabular-nums leading-none">
                {safeCurrency}
                {safePrice.toLocaleString('en-IN')}
              </span>
              {hasDiscount && (
                <span className="text-[10px] font-mono text-[#8A948E] line-through tabular-nums leading-none">
                  {safeCurrency}
                  {safeCompareAt.toLocaleString('en-IN')}
                </span>
              )}
            </div>
            {hasDiscount && (
              <span className="inline-block mt-0.5 text-[9px] font-bold text-[#DC2626] tabular-nums">
                Save {discountPercent}%
              </span>
            )}
          </div>

          <div className="shrink-0">
            {currentQty > 0 ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center h-8 rounded-xl bg-[#0B5D2A] text-white shadow-xs overflow-hidden"
              >
                <button
                  type="button"
                  onClick={handleDecrement}
                  aria-label={`Decrease quantity of ${product.name}`}
                  className="w-7 h-8 flex items-center justify-center hover:bg-[#07421D] active:scale-95 transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center text-xs font-mono font-bold tabular-nums select-none">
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
                className={`h-8 px-3.5 rounded-xl text-xs font-bold transition-[background-color,border-color,color,transform] duration-150 inline-flex items-center justify-center whitespace-nowrap ${
                  isOutOfStock
                    ? 'bg-[#EDF1EE] text-[#8A948E] cursor-not-allowed'
                    : 'bg-[#E8F5EC] hover:bg-[#0B5D2A] text-[#0B5D2A] hover:text-white border border-[#0B5D2A]/25 active:scale-[0.96] cursor-pointer'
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
