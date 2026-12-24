import React, { useState } from 'react';
import {
  Wrench,
  CheckCircle2,
  CheckSquare,
  Square,
  Sparkles,
  ShoppingBag,
  Info,
  Layers,
  ArrowRight,
  Zap,
} from 'lucide-react';
import { ProjectKitContentItem, Product } from '../../types';
import { useCart } from '../../context/CartContext';

interface SmartBomCustomizerProps {
  kitItems: ProjectKitContentItem[];
  basePrice: number;
  connectedProduct: Product | null;
  projectTitle: string;
  onNavigateCheckout?: () => void;
}

export const SmartBomCustomizer: React.FC<SmartBomCustomizerProps> = ({
  kitItems,
  basePrice,
  connectedProduct,
  projectTitle,
  onNavigateCheckout,
}) => {
  const { addToCart } = useCart();
  // Set of indices for items the user ALREADY OWNS (deselected from order)
  const [alreadyOwned, setAlreadyOwned] = useState<Set<number>>(new Set());
  const [isAdded, setIsAdded] = useState(false);

  if (!kitItems || kitItems.length === 0) return null;

  // Approximate item weights/cost distribution
  const totalItemCount = kitItems.length;
  const unitDeduction = Math.max(50, Math.floor((basePrice * 0.6) / totalItemCount));

  const totalDeduction = alreadyOwned.size * unitDeduction;
  const customizedPrice = Math.max(299, basePrice - totalDeduction);

  const toggleOwned = (index: number) => {
    setAlreadyOwned((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setAlreadyOwned(new Set());
  };

  const handleAddCustomKit = () => {
    if (!connectedProduct) return;
    
    // Create a customized variant product or add base with customized notes
    const customProduct: Product = {
      ...connectedProduct,
      id: alreadyOwned.size > 0 ? `${connectedProduct.id}-custom-${Date.now()}` : connectedProduct.id,
      name:
        alreadyOwned.size > 0
          ? `${connectedProduct.name} (Custom Parts Kit - ${totalItemCount - alreadyOwned.size}/${totalItemCount} items)`
          : connectedProduct.name,
      price: customizedPrice,
      shortDescription:
        alreadyOwned.size > 0
          ? `Custom BOM kit excluding ${alreadyOwned.size} user-owned parts.`
          : connectedProduct.shortDescription,
    };

    addToCart(customProduct, 1);
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 2500);

    if (onNavigateCheckout) {
      onNavigateCheckout();
    }
  };

  return (
    <div
      id="smart-bom-customizer"
      className="p-5 bg-white border border-stone-200 rounded-3xl space-y-4 shadow-sm"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-stone-100">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
            <Wrench className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-stone-900 flex items-center gap-2">
              <span>Smart Bill of Materials (BOM) Customizer</span>
              <span className="px-2 py-0.5 bg-orange-50 text-orange-700 text-[10px] font-bold font-mono rounded-md border border-orange-200">
                SAVE MONEY
              </span>
            </h3>
            <p className="text-[11px] text-stone-500">
              Already have some components? Check them off below to dynamically adjust kit pricing.
            </p>
          </div>
        </div>

        {alreadyOwned.size > 0 && (
          <button
            type="button"
            onClick={handleSelectAll}
            className="text-[11px] font-bold text-orange-600 hover:text-orange-700 underline cursor-pointer self-start sm:self-auto"
          >
            Reset to Full Kit
          </button>
        )}
      </div>

      {/* Interactive Item Checkboxes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
        {kitItems.map((item, idx) => {
          const isOwned = alreadyOwned.has(idx);

          return (
            <div
              key={idx}
              onClick={() => toggleOwned(idx)}
              className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 text-xs select-none ${
                isOwned
                  ? 'bg-stone-50 border-stone-200 text-stone-400 line-through opacity-70'
                  : 'bg-stone-50/70 border-stone-200/90 text-stone-900 hover:border-orange-300 hover:bg-orange-50/30'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {isOwned ? (
                  <CheckSquare className="w-4 h-4 text-stone-400 shrink-0" />
                ) : (
                  <Square className="w-4 h-4 text-orange-600 shrink-0" />
                )}
                <span className="font-semibold truncate">{item.name}</span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                <span className="bg-white px-1.5 py-0.5 rounded border border-stone-200 text-stone-700 font-bold">
                  Qty: {item.quantity}
                </span>
                {isOwned && (
                  <span className="text-emerald-700 font-extrabold text-[9px] bg-emerald-50 px-1 rounded">
                    I own this
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Dynamic Price Calculation Summary & CTA */}
      <div className="pt-3 border-t border-stone-100 flex flex-col sm:flex-row items-center justify-between gap-4 bg-stone-50/50 p-3.5 rounded-2xl">
        <div className="space-y-0.5 text-center sm:text-left">
          <div className="flex items-center gap-2 justify-center sm:justify-start">
            <span className="text-xs text-stone-500 font-medium">Customized Kit Total:</span>
            {alreadyOwned.size > 0 && (
              <span className="text-xs text-stone-400 line-through font-mono">
                ₹{basePrice.toLocaleString('en-IN')}
              </span>
            )}
            <span className="text-lg font-black text-stone-900 font-mono text-orange-600">
              ₹{customizedPrice.toLocaleString('en-IN')}
            </span>
          </div>

          <p className="text-[10px] text-stone-500">
            {alreadyOwned.size > 0
              ? `You are saving ₹${totalDeduction.toLocaleString('en-IN')} by using ${alreadyOwned.size} parts from your workshop.`
              : 'Full comprehensive kit including pre-flashed code & wiring guides.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddCustomKit}
          className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-stone-900 to-stone-800 hover:from-black hover:to-stone-900 text-white text-xs font-extrabold rounded-xl transition-all shadow-sm cursor-pointer flex items-center justify-center gap-2 active:scale-98"
        >
          <ShoppingBag className="w-4 h-4 text-orange-400" />
          <span>
            {isAdded ? 'Added to Cart!' : alreadyOwned.size > 0 ? 'Order Custom Missing Parts' : 'Order Full Complete Kit'}
          </span>
        </button>
      </div>
    </div>
  );
};
