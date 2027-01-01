import React, { useMemo, useState } from 'react';
import { Truck, Plus, Check, Zap, CheckCircle2 } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useCatalog } from '../../context/CatalogContext';
import { Product } from '../../types';
import { FREE_SHIPPING_THRESHOLD } from '../../utils/shipping';

interface SmartFreeShippingGaugeProps {
  threshold?: number;
  subtotal: number;
}

export const SmartFreeShippingGauge: React.FC<SmartFreeShippingGaugeProps> = ({
  threshold = FREE_SHIPPING_THRESHOLD,
  subtotal,
}) => {
  const { items, addToCart } = useCart();
  const { parts } = useCatalog();
  const [addedId, setAddedId] = useState<string | null>(null);

  const difference = Math.max(0, threshold - subtotal);
  const percentage = Math.min(100, Math.round((subtotal / threshold) * 100));
  const hasFreeShipping = difference === 0;

  const quickAddons = useMemo(() => {
    const inCartIds = new Set(items.map((entry) => entry.product.id));
    return (Array.isArray(parts) ? parts : [])
      .filter((p) => p.price > 0 && p.price <= 299 && p.stock > 0 && !inCartIds.has(p.id))
      .sort((a, b) => a.price - b.price)
      .slice(0, 4);
  }, [parts, items]);

  const handleQuickAdd = (p: Product) => {
    addToCart(p, 1);
    setAddedId(p.id);
    window.setTimeout(() => setAddedId(null), 1600);
  };

  return (
    <div
      id="smart-free-shipping-gauge"
      className={`p-4 border rounded-2xl space-y-3 shadow-botanical transition-colors duration-300 ${
        hasFreeShipping
          ? 'bg-[#EFF6FF] border-[#C6EBB2]'
          : 'bg-white border-[#E5E7EB]'
      }`}
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-300 ${
              hasFreeShipping
                ? 'bg-[#2563EB] text-white'
                : 'bg-[#EFF6FF] text-[#2563EB]'
            }`}
          >
            {hasFreeShipping ? (
              <CheckCircle2 className="w-4 h-4 animate-check-scale" />
            ) : (
              <Truck className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            {hasFreeShipping ? (
              <span className="font-bold text-[#065F46] flex items-center gap-1">
                ✓ FREE Delivery Unlocked!
              </span>
            ) : (
              <span className="font-semibold text-[#0F172A]">
                Add{' '}
                <strong className="text-[#0F172A] font-mono font-bold tabular-nums">
                  ₹{difference.toLocaleString('en-IN')}
                </strong>{' '}
                more for <strong>FREE Delivery</strong>
              </span>
            )}
            <p className="text-[11px] text-[#334155]">
              {hasFreeShipping
                ? `Qualified on orders ₹${threshold.toLocaleString('en-IN')}+ across our delivery zones.`
                : `Free shipping automatically applies at ₹${threshold.toLocaleString('en-IN')}.`}
            </p>
          </div>
        </div>

        <span
          className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full tabular-nums shrink-0 transition-colors duration-300 ${
            hasFreeShipping
              ? 'bg-[#ECFDF5] text-[#065F46]'
              : 'bg-[#EFF6FF] text-[#2563EB]'
          }`}
        >
          {percentage}%
        </span>
      </div>

      <div className="w-full bg-[#E5E7EB] h-2 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-[width] duration-500 ease-out bg-gradient-to-r from-[#2563EB] to-[#10B981]"
          style={{ width: `${percentage}%` }}
        />
      </div>

      {!hasFreeShipping && quickAddons.length > 0 && (
        <div className="pt-2.5 border-t border-[#E5E7EB] space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#2563EB] flex items-center gap-1">
            <Zap className="w-3 h-3" />
            Quick spare parts under ₹299
          </span>

          <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
            {quickAddons.map((prod) => (
              <div
                key={prod.id}
                className="min-w-[200px] sm:min-w-[210px] flex-1 p-2 bg-[#F7F8FA] rounded-xl border border-[#E5E7EB] flex items-center gap-2.5 hover:border-[#2563EB]/40 transition-colors shrink-0"
              >
                <div className="w-10 h-10 rounded-lg bg-white border border-[#E5E7EB] overflow-hidden shrink-0 flex items-center justify-center">
                  {prod.thumbnail ? (
                    <img
                      src={prod.thumbnail}
                      alt={prod.name}
                      width={48}
                      height={48}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="text-[8px] font-mono font-bold text-[#64748B]">PART</span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-[#0F172A] truncate">
                    {prod.name}
                  </p>
                  <p className="text-[11px] font-mono font-bold text-[#0F172A] tabular-nums">
                    ₹{prod.price.toLocaleString('en-IN')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleQuickAdd(prod)}
                  className={`h-7 px-2.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1 active:scale-[0.96] ${
                    addedId === prod.id
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-white border-[#E5E7EB] hover:bg-[#2563EB] hover:text-white hover:border-[#2563EB] text-[#2563EB]'
                  }`}
                  title={`Add ${prod.name}`}
                  aria-label={`Add ${prod.name}`}
                >
                  {addedId === prod.id ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Added</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3 h-3" />
                      <span>Add</span>
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
