import React, { memo, useState } from 'react';
import { ArrowRight, Check, Clock, Cpu, ShoppingBag, Sparkles } from 'lucide-react';
import { KitCatalogEntry, safeOptionalNumber, safeTimestampMs } from '../../utils/catalog';
import { useCart } from '../../context/CartContext';
import { computeDiscountPercent } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';
import { WishlistButton } from '../common/WishlistButton';

interface KitCardProps {
  kit: KitCatalogEntry;
  navigate: (path: string) => void;
}

export const KitCard: React.FC<KitCardProps> = memo(({ kit, navigate }) => {
  const { addToCart } = useCart();
  const [imgError, setImgError] = useState(false);
  const [added, setAdded] = useState(false);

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
  const stockCount = typeof kit.stock === 'number' && Number.isFinite(kit.stock) ? kit.stock : null;
  const isOutOfStock = stockCount !== null && stockCount <= 0;
  const createdMs = safeTimestampMs(kit.createdAt);
  const isNew = Boolean(createdMs > 0 && Date.now() - createdMs <= 30 * 24 * 60 * 60 * 1000);

  const topLeftBadge = kit.featured
    ? { label: 'Complete Kit', className: 'bg-[#0B5D2A] text-white' }
    : isNew
    ? { label: 'New', className: 'bg-[#4D9A1D] text-white' }
    : hasDiscount
    ? { label: `${discountPercent}% OFF`, className: 'bg-[#FEE2E2] text-[#DC2626]' }
    : { label: 'Project Kit', className: 'bg-[#111814]/85 text-white' };

  const canQuickAdd = Boolean(kit.rawProduct && (kit.rawProduct.stock ?? 0) > 0);

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!kit.rawProduct || isOutOfStock) return;
    const res = addToCart(kit.rawProduct, 1);
    if (res.success) {
      setAdded(true);
      setTimeout(() => setAdded(false), 1500);
    }
  };

  return (
    <article
      id={`kit-card-${kit.id}`}
      onClick={() => navigate(detailPath)}
      {...getPrefetchHandlers(detailPath)}
      className="group flex flex-col bg-white rounded-2xl border border-[#E2E8E4] hover:border-[#0B5D2A]/40 hover:shadow-[0_12px_30px_rgba(6,44,21,0.08)] active:scale-[0.985] transition-[border-color,box-shadow,transform] duration-150 overflow-hidden cursor-pointer h-full"
    >
      {/* 4:3 Image */}
      <div className="relative aspect-[4/3] w-full bg-[#F5F7F6] overflow-hidden">
        {kit.image && !imgError ? (
          <img
            src={kit.image}
            alt={kit.title}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full technical-grid flex flex-col items-center justify-center p-4 text-center gap-1.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8E4] flex items-center justify-center text-[#0B5D2A]">
              <Cpu className="w-5 h-5" />
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8A948E]">
              {kit.category || 'Project Kit'}
            </span>
          </div>
        )}

        <span
          className={`absolute top-2 left-2 z-10 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wide shadow-2xs ${topLeftBadge.className}`}
        >
          {topLeftBadge.label}
        </span>

        <div className="absolute top-2 right-2 z-10">
          <WishlistButton
            type={kit.source === 'project' ? 'project' : 'product'}
            id={kit.id}
            itemTitle={kit.title}
            size="sm"
            className="bg-white/95 border border-[#E2E8E4] text-[#5A655E]"
          />
        </div>
      </div>

      {/* Learning-first Body */}
      <div className="flex flex-col flex-1 p-3 sm:p-4 gap-1.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          {kit.hasLabGuide && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E8F5EC] text-[#0B5D2A] text-[10px] font-bold">
              <Sparkles className="w-2.5 h-2.5" />
              Code + Lab Included
            </span>
          )}
          <span className="text-[10px] font-semibold text-[#5A655E] inline-flex items-center gap-1">
            <span>{kit.difficulty}</span>
            {kit.estimatedBuildTime && (
              <>
                <span aria-hidden="true">·</span>
                <Clock className="w-2.5 h-2.5" />
                <span>{kit.estimatedBuildTime}</span>
              </>
            )}
          </span>
        </div>

        <h3 className="text-[13px] sm:text-[15px] font-bold text-[#111814] leading-snug line-clamp-2 min-h-[2.45em] group-hover:text-[#0B5D2A] transition-colors">
          {kit.title}
        </h3>

        <p className="text-[11px] sm:text-xs text-[#5A655E] line-clamp-1">
          {kit.shortDescription || kit.category || 'Complete hardware kit with guided build'}
        </p>

        {/* Price + Action Bar */}
        <div className="pt-2.5 mt-auto space-y-2 border-t border-[#F0F3F1]">
          <div className="flex items-baseline gap-1.5 flex-wrap">
            {safePrice !== undefined ? (
              <>
                <span className="text-sm sm:text-base font-mono font-extrabold text-[#111814] tabular-nums leading-none">
                  ₹{safePrice.toLocaleString('en-IN')}
                </span>
                {hasDiscount && safeCompareAt !== undefined && (
                  <span className="text-[11px] font-mono text-[#8A948E] line-through tabular-nums leading-none">
                    ₹{safeCompareAt.toLocaleString('en-IN')}
                  </span>
                )}
                {hasDiscount && (
                  <span className="ml-auto px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#DC2626] text-[9px] font-bold tabular-nums leading-none">
                    -{discountPercent}%
                  </span>
                )}
              </>
            ) : (
              <span className="text-xs font-bold text-[#0B5D2A]">
                Digital Lab + Kit Guide
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              id={`kit-view-btn-${kit.id}`}
              onClick={(e) => {
                e.stopPropagation();
                navigate(detailPath);
              }}
              className="flex-1 h-9 px-3 bg-[#0B5D2A] hover:bg-[#07421D] active:scale-[0.97] text-white rounded-xl text-xs font-bold transition-[background-color,transform] duration-150 inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <span>View Kit</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            {canQuickAdd && (
              <button
                type="button"
                id={`kit-add-btn-${kit.id}`}
                onClick={handleQuickAdd}
                title="Add Kit to Cart"
                aria-label={`Add ${kit.title} to cart`}
                className={`h-9 w-9 rounded-xl border inline-flex items-center justify-center active:scale-[0.96] transition-all duration-150 shrink-0 cursor-pointer ${
                  added
                    ? 'bg-[#4D9A1D] border-[#4D9A1D] text-white'
                    : 'bg-[#E8F5EC] hover:bg-[#0B5D2A] border-[#0B5D2A]/20 text-[#0B5D2A] hover:text-white'
                }`}
              >
                {added ? <Check className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
});

KitCard.displayName = 'KitCard';
