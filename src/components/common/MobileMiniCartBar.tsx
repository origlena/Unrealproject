import React from 'react';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { shouldShowMiniCart } from '../../utils/storefront';
import { getPrefetchHandlers } from '../../utils/prefetch';

interface MobileMiniCartBarProps {
  currentPath: string;
  navigate: (path: string) => void;
}

export const MobileMiniCartBar: React.FC<MobileMiniCartBarProps> = ({
  currentPath,
  navigate,
}) => {
  const { itemCount, subtotal } = useCart();

  if (itemCount <= 0 || !shouldShowMiniCart(currentPath)) {
    return null;
  }

  return (
    <div className="md:hidden fixed left-3 right-3 bottom-[calc(68px+env(safe-area-inset-bottom))] z-30 pointer-events-none">
      <button
        type="button"
        id="mobile-mini-cart-bar"
        onClick={() => navigate('/cart')}
        {...getPrefetchHandlers('/cart')}
        className="pointer-events-auto w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#0B5D2A] hover:bg-[#07421D] text-white shadow-md border border-[#145C2E] active:scale-[0.985] transition-[background-color,transform] duration-150 cursor-pointer animate-fade-slide-in"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4 text-white" />
          </div>
          <div className="text-left min-w-0">
            <p className="text-[11px] font-medium text-[#D1FAE5] leading-tight">
              {itemCount} {itemCount === 1 ? 'item' : 'items'} in cart
            </p>
            <p className="text-sm font-mono font-extrabold text-white tabular-nums leading-tight">
              ₹{subtotal.toLocaleString('en-IN')}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#0B5D2A] text-xs font-bold shrink-0">
          <span>View Cart</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </button>
    </div>
  );
};
