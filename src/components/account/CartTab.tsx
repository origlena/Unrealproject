import React from 'react';
import { CartItem } from '../../types';
import { normalizeDisplayCurrency } from '../../utils/catalog';
import { ShoppingCart, Cloud, RefreshCw, ArrowRight } from 'lucide-react';

interface CartTabProps {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  isSyncing: boolean;
  onSync: () => void;
  navigate: (path: string) => void;
}

export const CartTab: React.FC<CartTabProps> = ({
  items,
  itemCount,
  subtotal,
  isSyncing,
  onSync,
  navigate,
}) => {
  return (
    <div className="space-y-6">
      {/* Cloud Sync Header Banner */}
      <div className="p-6 bg-white rounded-xl border border-[#E5E7EB] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-emerald-600" />
            <h2 className="text-lg font-bold text-[#0F172A]">
              Cloud Synchronized Hardware Cart
            </h2>
          </div>
          <p className="text-xs text-[#334155]">
            Hardware components and kits in your cart are automatically backed up to your account and accessible from any device.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSync}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-50 border border-[#E5E7EB] hover:bg-stone-100 text-stone-700 text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-[#0F172A]' : 'text-stone-500'}`} />
            <span>{isSyncing ? 'Syncing...' : 'Sync Cloud Cart'}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <span>Open Cart Page</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {items.length > 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 sm:p-7 shadow-xs space-y-6">
          <div className="divide-y divide-stone-100">
            {items.map((item, index) => (
              <div key={item.product.id || index} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  {item.product.thumbnail ? (
                    <img
                      src={item.product.thumbnail}
                      alt={item.product.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 object-cover rounded-xl border border-[#E5E7EB] shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 bg-stone-100 rounded-xl flex items-center justify-center text-stone-400 font-bold text-xs shrink-0">
                      Kit
                    </div>
                  )}

                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-[#0F172A]">{item.product.name}</p>
                    <span className="text-xs text-[#334155] block">
                      Category: {item.product.categoryName || 'Hardware Component'}
                    </span>
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {normalizeDisplayCurrency(item.product.currency)}{item.product.price.toLocaleString('en-IN')} × {item.quantity}
                    </span>
                  </div>
                </div>

                <div className="text-right self-end sm:self-center">
                  <span className="text-sm font-black text-[#0F172A] block">
                    {normalizeDisplayCurrency(item.product.currency)}{(item.product.price * item.quantity).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Subtotal Footer */}
          <div className="pt-5 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-stone-400">Total Items: {itemCount}</p>
              <div className="flex items-baseline gap-2">
                <span className="text-xs text-[#334155]">Cart Subtotal:</span>
                <span className="text-2xl font-black text-[#0F172A]">₹{subtotal.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/cart')}
                className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
              >
                Modify Cart
              </button>
              <button
                type="button"
                onClick={() => navigate('/checkout')}
                className="px-6 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-8 sm:p-12 bg-white rounded-xl border border-[#E5E7EB] text-center space-y-4 shadow-xs">
          <div className="w-14 h-14 rounded-xl bg-stone-100 text-stone-400 flex items-center justify-center mx-auto">
            <ShoppingCart className="w-7 h-7" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-bold text-[#0F172A]">Your cloud cart is empty</h3>
            <p className="text-xs text-[#334155]">
              Browse our catalog of robotics kits, IoT microcontrollers, and electronic components. Items will automatically stay saved to your account.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <span>Browse STEM Hardware</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
