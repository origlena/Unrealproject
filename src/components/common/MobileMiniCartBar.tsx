import React from 'react';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { FREE_SHIPPING_THRESHOLD } from '../../utils/shipping';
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
  const { items, itemCount, subtotal } = useCart();

  if (itemCount <= 0 || !shouldShowMiniCart(currentPath)) {
    return null;
  }

  const thumbItems = items.slice(0, 3);
  const progressPct = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);

  return (
    <div className="md:hidden fixed left-3 right-3 bottom-[calc(70px+env(safe-area-inset-bottom))] z-30 pointer-events-none">
      <button
        type="button"
        id="mobile-mini-cart-bar"
        onClick={() => navigate('/cart')}
        {...getPrefetchHandlers('/cart')}
        className="pointer-events-auto w-full rounded-2xl bg-[#0F172A] hover:bg-[#1E293B] text-white shadow-[0_10px_28px_-8px_rgba(15,23,42,0.5)] border border-[#1E293B] overflow-hidden active:scale-[0.985] transition-[background-color,transform] duration-150 cursor-pointer animate-fade-slide-in"
      >
        <div className="flex items-center justify-between gap-2.5 px-3 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center -space-x-2 shrink-0">
              {thumbItems.map((entry, idx) => {
                const imgSrc =
                  entry.product.thumbnail ||
                  (Array.isArray(entry.product.images) ? entry.product.images[0] : '') ||
                  '';
                return (
                  <div
                    key={entry.product.id}
                    className="w-8 h-8 rounded-full bg-white ring-2 ring-[#0F172A] overflow-hidden flex items-center justify-center shrink-0"
                    style={{ zIndex: 3 - idx }}
                  >
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={entry.product.name}
                        width={40}
                        height={40}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <ShoppingBag className="w-3.5 h-3.5 text-[#2563EB]" strokeWidth={2} />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="text-left min-w-0">
              <p className="text-[11px] font-medium text-[#CBD5E1] leading-tight truncate">
                {itemCount} {itemCount === 1 ? 'item' : 'items'}
                {remaining === 0
                  ? ' · Free Delivery'
                  : ` · ₹${remaining.toLocaleString('en-IN')} to Free Delivery`}
              </p>
              <p className="text-sm font-mono font-extrabold text-white tabular-nums leading-tight">
                ₹{subtotal.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#C4F82A] text-[#0F172A] border border-[#9BCC14] text-xs font-extrabold shrink-0">
            <span>View Cart</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.5} />
          </span>
        </div>

        {/* Slim Free Shipping Progress Strip */}
        <div className="h-1 w-full bg-[#1E293B]">
          <div
            className="h-full bg-[#C4F82A] transition-[width] duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </button>
    </div>
  );
};
