import React, { memo, useState } from 'react';
import { Check, Cpu, GitCompareArrows, Package } from 'lucide-react';
import { Product } from '../../types';
import { useCart } from '../../context/CartContext';
import { extractProductSpecs, normalizeDisplayCurrency, safeNumber, safeString } from '../../utils/catalog';
import { computeDiscountPercent } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';
import { toggleComparePart, usePartCompare } from '../../utils/partCompareStore';
import { CONCEPT_IMAGE_LABEL, isConceptImageProduct } from '../../config/conceptPartsManifest';
import { WishlistButton } from '../common/WishlistButton';
import { MorphCartControl } from '../ui/TactileUI';

interface PartCardProps {
  product: Product;
  onView: (slug: string) => void;
  showCompare?: boolean;
}

export const PartCard: React.FC<PartCardProps> = memo(({ product, onView, showCompare = false }) => {
  const { items, addToCart, updateQuantity } = useCart();
  const { ids: compareIds } = usePartCompare();
  const isComparing = compareIds.includes(product.id);
  const [imgError, setImgError] = useState(false);

  const safeName = safeString(product?.name, 'Hardware Component');
  const safeSlug = safeString(product?.slug || product?.id);
  const safeCategory = safeString(product?.categoryName);
  const safeCurrency = normalizeDisplayCurrency(product?.currency);
  const safePrice = Math.max(0, safeNumber(product?.price, 0));
  const safeCompareAt =
    product?.compareAtPrice !== undefined && product?.compareAtPrice !== null
      ? safeNumber(product.compareAtPrice, 0)
      : undefined;

  const cartItem = items.find((i) => i.product.id === product.id);
  const currentQty = cartItem?.quantity || 0;
  const maxStock = Math.max(0, Math.floor(safeNumber(product?.stock, 0)));
  const isOutOfStock = maxStock <= 0;
  const isConceptImage = isConceptImageProduct(product);

  const discountPercent = computeDiscountPercent(safePrice, safeCompareAt);
  const hasDiscount = discountPercent > 0 && typeof safeCompareAt === 'number' && safeCompareAt > safePrice;
  const specs = extractProductSpecs(product, 2);
  const subtitleText =
    specs.length > 0
      ? specs.join(' · ')
      : safeString(product.shortDescription) || safeCategory || 'Bench-tested component';
  const detailPath = `/product/${safeSlug}`;

  const topBadge = isOutOfStock
    ? { label: 'Sold Out', className: 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]' }
    : hasDiscount
    ? { label: `${discountPercent}% OFF`, className: 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]' }
    : product.featured
    ? { label: 'Popular', className: 'bg-[#C4F82A] text-[#0F172A] border border-[#9BCC14]' }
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
      className="group flex flex-col clay-card rounded-2xl hover:-translate-y-0.5 overflow-hidden cursor-pointer h-full"
    >
      {/* Clean 4:3 Image Frame */}
      <div className="relative aspect-[4/3] w-full bg-[#F1F5F9] overflow-hidden">
        {product.thumbnail && !imgError ? (
          <img
            src={product.thumbnail}
            alt={
              isConceptImage
                ? `${safeName} — concept image (actual product photo coming soon) | CraftoLearn`
                : `${safeName} — Buy Electronic Components Online India | CraftoLearn`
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
              {safeCategory.toLowerCase().includes('mcu') ||
              safeName.toLowerCase().includes('esp') ||
              safeName.toLowerCase().includes('arduino') ? (
                <Cpu className="w-4.5 h-4.5" strokeWidth={2} />
              ) : (
                <Package className="w-4.5 h-4.5" strokeWidth={2} />
              )}
            </div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569]">
              {safeCategory || 'Part'}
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
            type="product"
            id={product.id}
            itemTitle={safeName}
            size="sm"
            className="min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px]"
          />
        </div>
      </div>

      {isConceptImage && (
        <p className="px-2.5 py-1.5 bg-[#ECFDF5] border-y border-[#A7F3D0] text-[10px] font-semibold leading-snug text-[#065F46]">
          {CONCEPT_IMAGE_LABEL}
        </p>
      )}

      {/* Clean Card Body */}
      <div className="flex flex-col flex-1 p-3 sm:p-3.5 gap-1.5">
        <h3 className="text-[13px] sm:text-sm font-bold text-[#0F172A] leading-snug line-clamp-2 min-h-[2.45em] group-hover:text-[#2563EB] transition-colors">
          <a
            href={detailPath}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onView(safeSlug);
            }}
            className="hover:underline focus:outline-none focus-visible:underline"
          >
            {safeName}
          </a>
        </h3>

        <p className="text-[11px] font-medium text-[#475569] line-clamp-1">
          {subtitleText}
        </p>

        {/* Bottom Price + Tactile Morph Stepper */}
        <div className="pt-2 mt-auto flex flex-col gap-2.5">
          <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
            <span className="text-[15px] sm:text-base font-mono font-extrabold text-[#0F172A] tabular-nums leading-none">
              {safeCurrency}
              {safePrice.toLocaleString('en-IN')}
            </span>
            {hasDiscount && (
              <span className="text-[11px] font-mono text-[#475569] line-through tabular-nums leading-none">
                {safeCurrency}
                {safeCompareAt.toLocaleString('en-IN')}
              </span>
            )}
          </div>

          <MorphCartControl
            quantity={currentQty}
            inStock={!isOutOfStock}
            onAdd={handleAdd}
            onIncrement={handleIncrement}
            onDecrement={handleDecrement}
            addLabel="Add"
            itemName={safeName}
            disabled={currentQty >= maxStock}
          />

          {showCompare && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleComparePart(product.id);
              }}
              aria-pressed={isComparing}
              aria-label={
                isComparing
                  ? `Remove ${safeName} from comparison`
                  : `Compare ${safeName}`
              }
              className={`w-full min-h-[40px] sm:min-h-[32px] px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                isComparing
                  ? 'bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]'
                  : 'bg-[#F8FAFC] border-[#E5E7EB] text-[#475569] hover:border-[#2563EB]/40 hover:text-[#0F172A]'
              }`}
            >
              {isComparing ? (
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <GitCompareArrows className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isComparing ? 'Comparing' : 'Compare'}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
});

PartCard.displayName = 'PartCard';
