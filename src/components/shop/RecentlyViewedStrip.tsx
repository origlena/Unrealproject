import React, { useMemo } from 'react';
import { Clock } from 'lucide-react';
import type { Product } from '../../types';
import { formatDisplayPrice, safeNumber } from '../../utils/catalog';
import { readRecentlyViewed } from '../../utils/shoppingUx';
import { CONCEPT_IMAGE_SHORT_LABEL, isConceptImageProduct } from '../../config/conceptPartsManifest';

interface RecentlyViewedStripProps {
  products: readonly Product[];
  excludeSlug?: string;
  navigate: (path: string) => void;
}

export const RecentlyViewedStrip: React.FC<RecentlyViewedStripProps> = ({
  products,
  excludeSlug,
  navigate,
}) => {
  const items = useMemo(() => {
    const entries = readRecentlyViewed();
    if (entries.length === 0 || !Array.isArray(products) || products.length === 0) {
      return [];
    }
    const excludeLower = String(excludeSlug || '').trim().toLowerCase();
    const bySlug = new Map<string, Product>();
    for (const p of products) {
      if (!p || !p.slug) continue;
      if (p.status && p.status !== 'published') continue;
      bySlug.set(p.slug.toLowerCase(), p);
    }

    const resolved: Product[] = [];
    for (const entry of entries) {
      const lower = entry.slug.toLowerCase();
      if (excludeLower && lower === excludeLower) continue;
      const found = bySlug.get(lower);
      if (found) resolved.push(found);
      if (resolved.length >= 6) break;
    }
    return resolved;
  }, [products, excludeSlug]);

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="recently-viewed-heading"
      className="bg-white rounded-2xl border border-[#E5E7EB] p-4 sm:p-5 space-y-3 shadow-studio"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="recently-viewed-heading"
          className="text-sm sm:text-base font-extrabold text-[#0F172A] flex items-center gap-2"
        >
          <Clock className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
          <span>Recently Viewed</span>
        </h2>
        <span className="text-[11px] font-medium text-[#475569]">Saved locally on this device</span>
      </div>

      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
        {items.map((item) => {
          const isConcept = isConceptImageProduct(item);
          const img = item.thumbnail || item.images?.[0] || '';
          const path = `/product/${item.slug || item.id}`;
          return (
            <a
              key={item.id || item.slug}
              href={path}
              onClick={(e) => {
                e.preventDefault();
                navigate(path);
              }}
              className="group w-[156px] sm:w-[172px] shrink-0 rounded-xl border border-[#E5E7EB] hover:border-[#2563EB]/40 bg-[#F8FAFC] overflow-hidden flex flex-col transition-colors"
            >
              <div className="relative aspect-[4/3] w-full bg-white overflow-hidden">
                {img ? (
                  <img
                    src={img}
                    alt={isConcept ? `${item.name} — concept image` : item.name}
                    width={172}
                    height={129}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[11px] font-bold text-[#475569]">
                    CraftoLearn
                  </div>
                )}
                {isConcept && (
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#ECFDF5]/95 border border-[#A7F3D0] text-[9px] font-bold text-[#065F46]">
                    {CONCEPT_IMAGE_SHORT_LABEL}
                  </span>
                )}
              </div>
              <div className="p-2.5 flex flex-col gap-1 flex-1 justify-between">
                <span className="text-xs font-bold text-[#0F172A] line-clamp-2 leading-snug group-hover:text-[#2563EB] transition-colors">
                  {item.name}
                </span>
                <span className="text-xs font-mono font-extrabold text-[#0F172A] tabular-nums">
                  {formatDisplayPrice(safeNumber(item.price, 0), item.currency)}
                </span>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
};
