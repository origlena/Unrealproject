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
        // filter small component add-ons priced under ₹400 (e.g. sensors, cables, LEDs, jumper wires)
        const budgetAddons = prods
          .filter((p) => p.price <= 400 && p.stock > 0)
          .slice(0, 3);
        setQuickAddons(budgetAddons);
      } catch (err) {
        console.error('Error loading smart cart add-ons:', err);
      }
    };
    loadAddons();
  }, []);

  const handleQuickAdd = (p: Product) => {
    addToCart(p, 1);
    setAddedId(p.id);
    setTimeout(() => setAddedId(null), 2000);
  };

  return (
    <div
      id="smart-free-shipping-gauge"
      className="p-4 bg-gradient-to-br from-amber-50/70 via-orange-50/50 to-stone-50 border border-orange-200/80 rounded-2xl space-y-3 shadow-2xs"
    >
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center ${
              hasFreeShipping
                ? 'bg-emerald-500 text-white shadow-xs'
                : 'bg-orange-500 text-white'
            }`}
          >
            <Truck className="w-4 h-4" />
          </div>
          <div>
            {hasFreeShipping ? (
              <span className="font-extrabold text-emerald-800 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 fill-emerald-600 text-emerald-600" />
                You unlocked FREE Nationwide Express Shipping!
              </span>
            ) : (
              <span className="font-bold text-stone-900">
                Add <strong className="text-orange-600 font-extrabold font-mono">₹{difference.toLocaleString('en-IN')}</strong> more to unlock <strong className="text-stone-900">FREE Express Delivery</strong>
              </span>
            )}
            <p className="text-[10px] text-stone-500">
              Orders over ₹{threshold.toLocaleString('en-IN')} ship free with verified live tracking.
            </p>
          </div>
        </div>

        <span className="text-xs font-black font-mono text-orange-700 bg-orange-100 px-2 py-0.5 rounded-md">
          {percentage}%
        </span>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-stone-200/80 h-2.5 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            hasFreeShipping
              ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
              : 'bg-gradient-to-r from-amber-500 via-orange-500 to-orange-600'
          }`}
          style={{ width: `${percentage}%` }}
        />
      </div>

      {/* Smart Complementary Add-ons if not yet reached */}
      {!hasFreeShipping && quickAddons.length > 0 && (
        <div className="pt-2 border-t border-orange-200/50 space-y-2">
          <span className="text-[10px] font-extrabold uppercase font-mono tracking-wider text-orange-800 flex items-center gap-1">
            <Zap className="w-3 h-3 text-orange-600 fill-orange-600" />
            Smart Add-ons to Hit Free Shipping:
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {quickAddons.map((prod) => (
              <div
                key={prod.id}
                className="p-2 bg-white/90 rounded-xl border border-stone-200 flex items-center justify-between gap-2 shadow-2xs hover:border-orange-300 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-stone-900 truncate">
                    {prod.name}
                  </p>
                  <p className="text-[10px] font-extrabold text-orange-600 font-mono">
                    ₹{prod.price.toLocaleString('en-IN')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleQuickAdd(prod)}
                  className="p-1.5 bg-stone-100 hover:bg-stone-900 hover:text-white text-stone-800 rounded-lg text-xs transition-all cursor-pointer shrink-0"
                  title="Add to cart"
                >
                  {addedId === prod.id ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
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
