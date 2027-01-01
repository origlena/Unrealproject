import React, { memo, useState } from 'react';
import { ArrowRight, Cpu } from 'lucide-react';
import { KitCatalogEntry, safeOptionalNumber } from '../../utils/catalog';
import { useCart } from '../../context/CartContext';
import { computeDiscountPercent } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';
import { WishlistButton } from '../common/WishlistButton';
import { MorphCartControl } from '../ui/TactileUI';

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
    ? { label: 'Sold Out', className: 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]' }
    : hasDiscount
    ? { label: `${discountPercent}% OFF`, className: 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]' }
    : kit.featured
    ? { label: 'Featured', className: 'bg-[#C4F82A] text-[#0F172A] border border-[#9BCC14]' }
    : isNew
    ? { label: 'New', className: 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]' }
    : null;

  const metaParts: string[] = [];
  if (kit.hasLabGuide) metaParts.push('5-Step Lab');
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
      className="group flex flex-col clay-card rounded-2xl hover:-translate-y-0.5 overflow-hidden cursor-pointer h-full"
    >
      {/* Clean 4:3 Image Frame */}
      <div className="relative aspect-[4/3] w-full bg-[#F1F5F9] overflow-hidden">
        {kit.image && !imgError ? (
          <img
            src={kit.image}
            alt={`${kit.title} — CraftoLearn DIY Electronics Kit India`}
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
              <Cpu className="w-4.5 h-4.5" strokeWidth={2} />
            </div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569]">
              {kit.category || 'Project Kit'}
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

        <div className="absolute top-1 right-1 z-10">
          <WishlistButton
            type={kit.source === 'project' ? 'project' : 'product'}
            id={kit.id}
            itemTitle={kit.title}
            size="sm"
            className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px]"
          />
        </div>
      </div>

      {/* Clean Card Body */}
      <div className="flex flex-col flex-1 p-3 sm:p-3.5 gap-1.5">
        <h3 className="text-[13px] sm:text-sm font-bold text-[#0F172A] leading-snug line-clamp-2 min-h-[2.45em] group-hover:text-[#2563EB] transition-colors">
          <a
            href={detailPath}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              navigate(detailPath);
            }}
            className="hover:underline focus:outline-none focus-visible:underline"
          >
            {kit.title}
          </a>
        </h3>

        <p className="text-[11px] font-medium text-[#475569] line-clamp-1">
          {metaLine}
        </p>

        {/* Bottom Price + Tactile Action */}
        <div className="pt-2 mt-auto flex flex-col gap-2.5">
          <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
            {safePrice !== undefined ? (
              <>
                <span className="text-[15px] sm:text-base font-mono font-extrabold text-[#0F172A] tabular-nums leading-none">
                  ₹{safePrice.toLocaleString('en-IN')}
                </span>
                {hasDiscount && safeCompareAt !== undefined && (
                  <span className="text-[11px] font-mono text-[#475569] line-through tabular-nums leading-none">
                    ₹{safeCompareAt.toLocaleString('en-IN')}
                  </span>
                )}
              </>
            ) : (
              <span className="text-xs font-bold text-[#2563EB]">
                5-Step Guide
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {rawProduct ? (
              <div className="flex-1 min-w-0">
                <MorphCartControl
                  quantity={currentQty}
                  inStock={!isOutOfStock}
                  onAdd={handleAdd}
                  onIncrement={handleIncrement}
                  onDecrement={handleDecrement}
                  addLabel="Add"
                  itemName={kit.title}
                  disabled={maxStock !== null && currentQty >= maxStock}
                />
              </div>
            ) : (
              <button
                type="button"
                id={`kit-view-btn-${kit.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(detailPath);
                }}
                className="w-full min-h-[44px] sm:min-h-[38px] px-3 rounded-xl btn-tactile-midnight text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>View Kit</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.5} />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
});

KitCard.displayName = 'KitCard';
