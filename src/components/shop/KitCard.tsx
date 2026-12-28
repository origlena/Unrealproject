import React, { memo, useState } from 'react';
import { ArrowRight, Cpu, Minus, Plus, ShoppingCart } from 'lucide-react';
import { KitCatalogEntry, safeOptionalNumber } from '../../utils/catalog';
import { useCart } from '../../context/CartContext';
import { computeDiscountPercent } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';
import { WishlistButton } from '../common/WishlistButton';

interface KitCardProps {
  kit: KitCatalogEntry;
  navigate: (path: string) => void;
}

export const KitCard: React.FC<KitCardProps> = memo(({ kit, navigate }) => {
  const { items, addToCart, updateQuantity } = useCart();
  const [imgError, setImgError] = useState(false);

  const detailPath =
    kit.source === 'project' ? `/projects/${kit.slug}` : `/product/${kit.slug}`;

  const safePrice = safeOptionalNumber(kit.price);
  const safeCompareAt = safeOptionalNumber(kit.compareAtPrice);
  const discountPercent = computeDiscountPercent(safePrice, safeCompareAt);
  const hasDiscount =
    discountPercent > 0 &&
    safePrice !== undefined &&
    safeCompareAt !== undefined &&
    safeCompareAt > safePrice;

  const rawProduct = kit.rawProduct;
  const maxStock = rawProduct ? Math.max(0, Math.floor(rawProduct.stock ?? 0)) : null;
  const isOutOfStock = maxStock !== null && maxStock <= 0;
  const cartItem = rawProduct ? items.find((i) => i.product.id === rawProduct.id) : undefined;
  const currentQty = cartItem?.quantity || 0;

  const isNew = Boolean(
    kit.createdAt && Date.now() - Date.parse(kit.createdAt) <= 30 * 24 * 60 * 60 * 1000
  );

  const topBadge = isOutOfStock
    ? { label: 'Out of Stock', className: 'bg-[#FDE6E6] text-[#C81E1E]' }
    : hasDiscount
    ? { label: `${discountPercent}% OFF`, className: 'bg-[#FDE6E6] text-[#C81E1E]' }
    : kit.featured
    ? { label: 'Bestseller', className: 'bg-[#FEF3C7] text-[#B45309]' }
    : isNew
    ? { label: 'New', className: 'bg-[#E2F7D6] text-[#15803D]' }
    : null;

  const metaParts: string[] = [];
  if (kit.hasLabGuide) metaParts.push('Code + Lab');
  if (kit.difficulty) metaParts.push(kit.difficulty);
  if (kit.estimatedBuildTime && metaParts.length < 2) metaParts.push(kit.estimatedBuildTime);
  const metaLine = metaParts.join(' · ') || kit.category || 'Complete Kit';

  const handleAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!rawProduct || isOutOfStock) return;
    addToCart(rawProduct, 1);
  };

  const handleDecrement = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!rawProduct || currentQty <= 0) return;
    updateQuantity(rawProduct.id, currentQty - 1);
  };

  const handleIncrement = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!rawProduct || maxStock === null || currentQty >= maxStock) return;
    updateQuantity(rawProduct.id, currentQty + 1);
  };

  return (
    <article
      id={`kit-card-${kit.id}`}
      onClick={() => navigate(detailPath)}
      {...getPrefetchHandlers(detailPath, kit.image)}
      className="group flex flex-col bg-white rounded-2xl border border-[#E1EAE1] shadow-botanical hover:shadow-botanical-hover hover:border-[#0D5C23]/30 hover:-translate-y-0.5 transition-[border-color,box-shadow,transform] duration-200 overflow-hidden cursor-pointer h-full will-change-transform"
    >
      {/* Clean 4:3 Image Frame */}
      <div className="relative aspect-[4/3] w-full bg-[#F5F8F4] overflow-hidden">
        {kit.image && !imgError ? (
          <img
            src={kit.image}
            alt={`${kit.title} — CraftoLearn DIY Electronics Kit India`}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full technical-grid flex flex-col items-center justify-center p-4 text-center gap-1.5">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#E1EAE1] flex items-center justify-center text-[#0D5C23] shadow-2xs">
              <Cpu className="w-4.5 h-4.5" />
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A998E]">
              {kit.category || 'Project Kit'}
            </span>
          </div>
        )}

        {topBadge && (
          <span
            className={`absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-tight ${topBadge.className}`}
          >
            {topBadge.label}
          </span>
        )}

        <div className="absolute top-2 right-2 z-10">
          <WishlistButton
            type={kit.source === 'project' ? 'project' : 'product'}
            id={kit.id}
            itemTitle={kit.title}
            size="sm"
          />
        </div>
      </div>

      {/* Clean Card Body */}
      <div className="flex flex-col flex-1 p-3 sm:p-3.5 gap-1">
        <h3 className="text-[13px] sm:text-sm font-bold text-[#111C15] leading-snug line-clamp-2 min-h-[2.45em] group-hover:text-[#0D5C23] transition-colors">
          {kit.title}
        </h3>

        <p className="text-[11px] text-[#5B6B60] line-clamp-1">
          {metaLine}
        </p>

        {/* Bottom Price + Compact Rounded-Square Cart / Stepper */}
        <div className="pt-2.5 mt-auto flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
            {safePrice !== undefined ? (
              <>
                <span className="text-sm sm:text-[15px] font-mono font-extrabold text-[#0E6624] tabular-nums leading-none">
                  ₹{safePrice.toLocaleString('en-IN')}
                </span>
                {hasDiscount && safeCompareAt !== undefined && (
                  <span className="text-[11px] font-mono text-[#8A998E] line-through tabular-nums leading-none">
                    ₹{safeCompareAt.toLocaleString('en-IN')}
                  </span>
                )}
              </>
            ) : (
              <span className="text-xs font-bold text-[#0D5C23]">
                5-Step Guide
              </span>
            )}
          </div>

          <div className="shrink-0">
            {rawProduct ? (
              currentQty > 0 ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center h-9 rounded-xl bg-[#0D5C23] text-white overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={handleDecrement}
                    aria-label={`Decrease quantity of ${kit.title}`}
                    className="w-7 h-9 flex items-center justify-center hover:bg-[#084218] active:scale-95 transition-colors cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-5 text-center text-xs font-mono font-bold tabular-nums select-none">
                    {currentQty}
                  </span>
                  <button
                    type="button"
                    onClick={handleIncrement}
                    disabled={maxStock !== null && currentQty >= maxStock}
                    aria-label={`Increase quantity of ${kit.title}`}
                    className="w-7 h-9 flex items-center justify-center hover:bg-[#084218] disabled:opacity-45 disabled:cursor-not-allowed active:scale-95 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  id={`kit-add-btn-${kit.id}`}
                  onClick={handleAdd}
                  disabled={isOutOfStock}
                  aria-label={isOutOfStock ? `${kit.title} is out of stock` : `Add ${kit.title} to cart`}
                  title={isOutOfStock ? 'Out of Stock' : 'Add to Cart'}
                  className={`h-9 min-w-[36px] px-2.5 rounded-xl text-xs font-bold transition-[background-color,transform] duration-150 inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                    isOutOfStock
                      ? 'bg-[#EEF4EE] text-[#8A998E] cursor-not-allowed'
                      : 'bg-[#0D5C23] hover:bg-[#084218] text-white active:scale-[0.95] cursor-pointer'
                  }`}
                >
                  {isOutOfStock ? (
                    <span className="text-[10px]">Sold</span>
                  ) : (
                    <ShoppingCart className="w-4 h-4" />
                  )}
                </button>
              )
            ) : (
              <button
                type="button"
                id={`kit-view-btn-${kit.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(detailPath);
                }}
                className="h-9 px-3 rounded-xl bg-[#EEF6EC] hover:bg-[#0D5C23] text-[#0D5C23] hover:text-white text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>View</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
});

KitCard.displayName = 'KitCard';
