import React, { useState, useEffect } from 'react';
import { Truck, Sparkles, Plus, Check, Zap } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { Product } from '../../types';
import { productService } from '../../services/productService';

interface SmartFreeShippingGaugeProps {
  threshold?: number;
  subtotal: number;
}

export const SmartFreeShippingGauge: React.FC<SmartFreeShippingGaugeProps> = ({
  threshold = 999,
  subtotal,
}) => {
  const { addToCart } = useCart();
  const [quickAddons, setQuickAddons] = useState<Product[]>([]);
  const [addedId, setAddedId] = useState<string | null>(null);

  const difference = Math.max(0, threshold - subtotal);
  const percentage = Math.min(100, Math.round((subtotal / threshold) * 100));
  const hasFreeShipping = difference === 0;

  useEffect(() => {
    const loadAddons = async () => {
      try {
        const prods = await productService.getPublishedProducts();
        const budgetAddons = prods
          .filter((p) => p.price <= 400 && p.stock > 0)
          .slice(0, 3);
        setQuickAddons(budgetAddons);
      } catch (err) {
        console.error('Error loading smart cart add-ons:', err);
      }
    };
    void loadAddons();
  }, []);

  const handleQuickAdd = (p: Product) => {
    addToCart(p, 1);
    setAddedId(p.id);
    setTimeout(() => setAddedId(null), 2000);
  };

  return (
    <div
      id="smart-free-shipping-gauge"
      className="p-4 bg-white border border-[#E2E8E4] rounded-2xl space-y-3"
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              hasFreeShipping
                ? 'bg-[#0B5D2A] text-white'
                : 'bg-[#E8F5EC] text-[#0B5D2A]'
            }`}
          >
            <Truck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            {hasFreeShipping ? (
              <span className="font-bold text-[#0B5D2A] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                Free delivery unlocked on this order
              </span>
            ) : (
              <span className="font-semibold text-[#111814]">
                Add <strong className="text-[#0B5D2A] font-extrabold tabular-nums">₹{difference.toLocaleString('en-IN')}</strong> more for <strong>FREE Delivery</strong>
              </span>
            )}
            <p className="text-[11px] text-[#5A655E]">
              Free shipping on orders above ₹{threshold.toLocaleString('en-IN')}.
            </p>
          </div>
        </div>

        <span className="text-[11px] font-bold text-[#0B5D2A] bg-[#E8F5EC] px-2.5 py-0.5 rounded-full tabular-nums shrink-0">
          {percentage}%
        </span>
      </div>

      <div className="w-full bg-[#EDF1EE] h-2 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500 bg-gradient-to-r from-[#0B5D2A] to-[#4D9A1D]"
          style={{ width: `${percentage}%` }}
        />
      </div>

      {!hasFreeShipping && quickAddons.length > 0 && (
        <div className="pt-2.5 border-t border-[#EDF1EE] space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#0B5D2A] flex items-center gap-1">
            <Zap className="w-3 h-3" />
            Quick add-ons under ₹400
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {quickAddons.map((prod) => (
              <div
                key={prod.id}
                className="p-2 bg-[#F5F7F6] rounded-xl border border-[#E2E8E4] flex items-center justify-between gap-2 hover:border-[#0B5D2A]/40 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-[#111814] truncate">
                    {prod.name}
                  </p>
                  <p className="text-[10px] font-bold text-[#0B5D2A] tabular-nums">
                    ₹{prod.price.toLocaleString('en-IN')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleQuickAdd(prod)}
                  className="p-1.5 bg-white border border-[#E2E8E4] hover:bg-[#0B5D2A] hover:text-white hover:border-[#0B5D2A] text-[#0B5D2A] rounded-lg transition-colors cursor-pointer shrink-0"
                  title="Add to cart"
                  aria-label={`Add ${prod.name}`}
                >
                  {addedId === prod.id ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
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
