import React, { useEffect } from 'react';
import { X, ShoppingBag, Trash2 } from 'lucide-react';
import type { Product } from '../../types';
import { useCart } from '../../context/CartContext';
import { formatDisplayPrice, normalizeSpecs, safeNumber } from '../../utils/catalog';
import { getProductDepth, normalizeSpecRows } from '../../config/productDepth';
import { CONCEPT_IMAGE_SHORT_LABEL, isConceptImageProduct } from '../../config/conceptPartsManifest';

interface PartCompareModalProps {
  open: boolean;
  products: Product[];
  onClose: () => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  navigate: (path: string) => void;
}

export const PartCompareModal: React.FC<PartCompareModalProps> = ({
  open,
  products,
  onClose,
  onRemove,
  onClear,
  navigate,
}) => {
  const { addToCart } = useCart();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || products.length === 0) return null;

  const perProductSpecs = products.map((product) => {
    const depth = getProductDepth(product);
    return normalizeSpecRows(normalizeSpecs(product.specs), depth.specs);
  });

  const allLabels: string[] = [];
  const seenLabels = new Set<string>();
  for (const rows of perProductSpecs) {
    for (const row of rows) {
      const key = row.label.toLowerCase();
      if (!seenLabels.has(key)) {
        seenLabels.add(key);
        allLabels.push(row.label);
      }
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="part-compare-modal-title"
      className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-4xl max-h-[88vh] rounded-t-3xl sm:rounded-2xl border border-[#E5E7EB] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[#E5E7EB]">
          <div>
            <h2 id="part-compare-modal-title" className="text-base sm:text-lg font-extrabold text-[#0F172A]">
              Compare Parts ({products.length}/3)
            </h2>
            <p className="text-xs text-[#475569]">
              Side-by-side generic specifications — check datasheet for batch tolerances.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClear}
              className="min-h-[44px] sm:min-h-[36px] px-3 rounded-xl border border-[#E5E7EB] hover:bg-[#FEF2F2] hover:text-[#991B1B] text-xs font-bold text-[#475569] inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Clear</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison dialog"
              className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] rounded-xl border border-[#E5E7EB] hover:bg-[#F1F5F9] text-[#0F172A] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="overflow-auto flex-1 p-4 sm:p-6">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr>
                <th scope="col" className="w-[24%] p-2.5 align-top font-bold text-[#475569] border-b border-[#E5E7EB]">
                  Detail
                </th>
                {products.map((product) => {
                  const isConcept = isConceptImageProduct(product);
                  const img = product.thumbnail || product.images?.[0] || '';
                  const stock = Math.max(0, Math.floor(safeNumber(product.stock, 0)));
                  const path = `/product/${product.slug || product.id}`;
                  return (
                    <th key={product.id} scope="col" className="p-2.5 align-top border-b border-[#E5E7EB]">
                      <div className="space-y-2">
                        <div className="relative aspect-[4/3] w-full max-w-[160px] rounded-xl overflow-hidden bg-[#F1F5F9] border border-[#E5E7EB]">
                          {img && (
                            <img
                              src={img}
                              alt={isConcept ? `${product.name} — concept image` : product.name}
                              width={160}
                              height={120}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          )}
                          {isConcept && (
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#ECFDF5]/95 border border-[#A7F3D0] text-[9px] font-bold text-[#065F46]">
                              {CONCEPT_IMAGE_SHORT_LABEL}
                            </span>
                          )}
                        </div>
                        <a
                          href={path}
                          onClick={(e) => {
                            e.preventDefault();
                            onClose();
                            navigate(path);
                          }}
                          className="block font-extrabold text-[#0F172A] hover:text-[#2563EB] line-clamp-2 leading-snug"
                        >
                          {product.name}
                        </a>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-extrabold text-sm text-[#0F172A] tabular-nums">
                            {formatDisplayPrice(safeNumber(product.price, 0), product.currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemove(product.id)}
                            aria-label={`Remove ${product.name} from comparison`}
                            className="text-[11px] font-semibold text-[#991B1B] hover:underline cursor-pointer min-h-[32px] px-1"
                          >
                            Remove
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={stock <= 0}
                          onClick={() => addToCart(product, 1)}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-[#F1F5F9] disabled:text-[#475569] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{stock > 0 ? 'Add to Cart' : 'Sold Out'}</span>
                        </button>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              <tr className="bg-[#F8FAFC]/70">
                <th scope="row" className="p-2.5 font-semibold text-[#334155]">
                  Availability
                </th>
                {products.map((p) => {
                  const stock = Math.max(0, Math.floor(safeNumber(p.stock, 0)));
                  return (
                    <td
                      key={p.id}
                      className={`p-2.5 font-bold ${stock > 0 ? 'text-[#065F46]' : 'text-[#991B1B]'}`}
                    >
                      {stock > 0 ? `In Stock (${stock})` : 'Out of Stock'}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <th scope="row" className="p-2.5 font-semibold text-[#334155]">
                  Category
                </th>
                {products.map((p) => (
                  <td key={p.id} className="p-2.5 text-[#0F172A]">
                    {p.categoryName || 'Spare Part'}
                  </td>
                ))}
              </tr>
              {allLabels.slice(0, 8).map((label, rowIdx) => (
                <tr key={label} className={rowIdx % 2 === 0 ? 'bg-[#F8FAFC]/70' : 'bg-white'}>
                  <th scope="row" className="p-2.5 font-semibold text-[#334155] align-top">
                    {label}
                  </th>
                  {perProductSpecs.map((rows, colIdx) => {
                    const hit = rows.find((r) => r.label.toLowerCase() === label.toLowerCase());
                    return (
                      <td key={`${products[colIdx].id}-${label}`} className="p-2.5 text-[#0F172A] align-top">
                        {hit ? hit.value : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
