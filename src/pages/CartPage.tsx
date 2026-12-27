import React, { useMemo, useState } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { FREE_SHIPPING_THRESHOLD, computeShippingFee } from '../utils/shipping';
import { EmptyState } from '../components/common/EmptyState';
import { CouponBox } from '../components/common/CouponBox';
import { SmartFreeShippingGauge } from '../components/cart/SmartFreeShippingGauge';
import { buildAuthUrl } from '../utils/storefront';
import { buildParentShareMessage, triggerShareWithParent } from '../utils/shareParent';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  ShieldCheck,
  Truck,
  ArrowLeft,
  Check,
  Cloud,
  RefreshCw,
  LogIn,
  MessageCircle,
} from 'lucide-react';

interface CartPageProps {
  navigate: (path: string) => void;
}

export const CartPage: React.FC<CartPageProps> = ({ navigate }) => {
  const {
    items,
    subtotal,
    appliedCoupon,
    removeFromCart,
    updateQuantity,
    clearCart,
    isSyncing,
    isAccountConnected,
    syncWithAccount,
  } = useCart();
  const { currentUser } = useAuth();

  const [deselectedIds, setDeselectedIds] = useState<string[]>([]);

  const selectedItems = useMemo(
    () => items.filter((entry) => !deselectedIds.includes(entry.product.id)),
    [items, deselectedIds]
  );

  const selectedSubtotal = useMemo(
    () => selectedItems.reduce((sum, entry) => sum + entry.product.price * entry.quantity, 0),
    [selectedItems]
  );

  const selectedMrpSavings = useMemo(
    () =>
      selectedItems.reduce((sum, entry) => {
        const mrp = entry.product.compareAtPrice;
        if (mrp && mrp > entry.product.price) {
          return sum + (mrp - entry.product.price) * entry.quantity;
        }
        return sum;
      }, 0),
    [selectedItems]
  );

  const toggleItemSelection = (productId: string) => {
    setDeselectedIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const couponDiscount =
    appliedCoupon && selectedItems.length > 0
      ? selectedSubtotal >= (appliedCoupon.minOrderAmount || 0)
        ? Math.min(appliedCoupon.discountAmount, selectedSubtotal)
        : 0
      : 0;
  const couponSelectionHint =
    appliedCoupon && selectedItems.length > 0 && selectedSubtotal < (appliedCoupon.minOrderAmount || 0)
      ? `Select items worth ₹${appliedCoupon.minOrderAmount} to apply ${appliedCoupon.code} at checkout.`
      : null;
  const totalDiscount = selectedMrpSavings + couponDiscount;
  const standardShipping = selectedItems.length > 0 ? computeShippingFee(selectedSubtotal) : 0;
  const total = Math.max(0, selectedSubtotal - couponDiscount + standardShipping);

  const hasStockIssue = selectedItems.some(
    (entry) => entry.product.stock <= 0 || entry.quantity > entry.product.stock
  );

  if (items.length === 0) {
    return (
      <div className="bg-white min-h-[75vh] py-16 px-4">
        <div className="max-w-3xl mx-auto">
          <EmptyState
            icon={ShoppingBag}
            title="Your cart is empty"
            description="You haven't added any STEM kits yet. Explore our tested electronics kits and start building."
            actionText="Explore Kits"
            onAction={() => navigate('/shop')}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#EAECEB]">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#647068] hover:text-[#0B5D2A] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Continue Shopping
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-[#111613] tracking-[-0.02em]">
                Your Cart
              </h1>
              {isAccountConnected && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EEF6F1] text-[#0B5D2A] text-[11px] font-semibold">
                  {isSyncing ? (
                    <RefreshCw className="w-3 h-3 animate-spin" />
                  ) : (
                    <Cloud className="w-3 h-3" />
                  )}
                  {isSyncing ? 'Syncing...' : 'Synced'}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            {isAccountConnected && (
              <button
                type="button"
                onClick={syncWithAccount}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#647068] hover:text-[#0B5D2A] transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                Sync
              </button>
            )}
            <button
              type="button"
              onClick={clearCart}
              className="text-xs font-semibold text-[#DC2626] hover:underline cursor-pointer"
            >
              Clear Cart
            </button>
          </div>
        </div>

        {/* Guest prompt */}
        {!isAccountConnected && (
          <div className="p-3 bg-[#F6F7F6] border border-[#EAECEB] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-[#647068]">
            <div className="flex items-center gap-2.5">
              <LogIn className="w-4 h-4 text-[#0B5D2A] shrink-0" />
              <span>
                <strong className="text-[#111613]">Guest Cart:</strong> Sign in to sync your cart and access saved addresses.
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate(buildAuthUrl('/login', '/cart'))}
              className="inline-flex items-center gap-1 font-semibold text-[#0B5D2A] hover:underline shrink-0 cursor-pointer"
            >
              Sign In <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <SmartFreeShippingGauge subtotal={subtotal} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Cart Item Cards */}
          <div className="lg:col-span-7 space-y-3">
            {items.map(({ product, quantity }) => {
              const isSelected = !deselectedIds.includes(product.id);
              const itemTotal = product.price * quantity;
              const hasMrp = Boolean(product.compareAtPrice && product.compareAtPrice > product.price);
              return (
                <div
                  key={product.id}
                  className={`p-3.5 bg-white rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center gap-3.5 ${
                    isSelected ? 'border-[#EAECEB]' : 'border-[#EAECEB] opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    {/* #0B5D2A Checkbox */}
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected}
                      aria-label={`Select ${product.name}`}
                      onClick={() => toggleItemSelection(product.id)}
                      className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#0B5D2A] border-[#0B5D2A] text-white'
                          : 'bg-white border-[#CBD5CF] hover:border-[#0B5D2A]'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={2.75} />}
                    </button>

                    <div
                      onClick={() => navigate(`/product/${product.slug}`)}
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg border border-[#EAECEB] bg-[#F6F7F6] overflow-hidden shrink-0 cursor-pointer"
                    >
                      {product.thumbnail ? (
                        <img
                          src={product.thumbnail}
                          alt={product.name}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center font-bold text-[10px] text-[#8A948E]">
                          KIT
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/product/${product.slug}`)}
                        className="text-sm font-semibold text-[#111613] hover:text-[#0B5D2A] text-left transition-colors line-clamp-2 block w-full cursor-pointer"
                      >
                        {product.name}
                      </button>
                      <p className="text-[11px] text-[#647068] mt-0.5 truncate">
                        {product.categoryName || 'STEM Hardware'}
                      </p>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-sm font-mono font-bold text-[#111613] tabular-nums">
                          {product.currency || '₹'}{product.price.toLocaleString('en-IN')}
                        </span>
                        {hasMrp && (
                          <span className="text-[11px] font-mono text-[#8A948E] line-through tabular-nums">
                            {product.currency || '₹'}{product.compareAtPrice!.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Stepper + Total + Delete */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-[#F2F4F3] pl-8 sm:pl-0">
                    <div className="flex items-center bg-[#F6F7F6] rounded-lg p-0.5 border border-[#EAECEB]">
                      <button
                        type="button"
                        onClick={() => updateQuantity(product.id, quantity - 1)}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[#111613] hover:bg-white transition-colors cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center text-xs font-mono font-bold text-[#111613] tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(product.id, quantity + 1)}
                        disabled={quantity >= product.stock}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[#111613] hover:bg-white disabled:opacity-30 transition-colors cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-right min-w-[68px]">
                      <p className="text-sm font-mono font-bold text-[#111613] tabular-nums">
                        {product.currency || '₹'}{itemTotal.toLocaleString('en-IN')}
                      </p>
                      {quantity > product.stock && (
                        <p className="text-[10px] text-[#DC2626] font-bold">
                          Max {product.stock}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFromCart(product.id)}
                      className="w-8 h-8 flex items-center justify-center text-[#8A948E] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-5">
            <div className="p-5 border border-[#EAECEB] bg-[#F6F7F6] rounded-xl space-y-4 sticky top-24">
              <h3 className="text-base font-bold text-[#111613] pb-3 border-b border-[#EAECEB]">
                Order Summary
              </h3>

              {/* Coupon */}
              <CouponBox label="Apply Promo Code" hint={couponSelectionHint} />

              <div className="space-y-2.5 text-xs text-[#647068] pt-3 border-t border-[#EAECEB]">
                <div className="flex justify-between">
                  <span>Items ({selectedItems.reduce((s, e) => s + e.quantity, 0)})</span>
                  <span className="font-mono font-bold text-[#111613] tabular-nums">
                    ₹{selectedSubtotal.toLocaleString('en-IN')}
                  </span>
                </div>

                {couponDiscount > 0 && appliedCoupon && (
                  <div className="flex justify-between text-[#0B5D2A] font-semibold">
                    <span>Coupon ({appliedCoupon.code})</span>
                    <span className="font-mono tabular-nums">-₹{couponDiscount.toLocaleString('en-IN')}</span>
                  </div>
                )}

                <div className="flex justify-between items-center">
                  <span>Delivery</span>
                  {standardShipping === 0 ? (
                    <span className="font-bold text-[#0B5D2A]">Free</span>
                  ) : (
                    <span className="font-mono font-bold text-[#111613] tabular-nums">₹{standardShipping}</span>
                  )}
                </div>

                {selectedSubtotal > 0 && selectedSubtotal < FREE_SHIPPING_THRESHOLD && (
                  <p className="text-[11px] text-[#647068] bg-white border border-[#EAECEB] rounded-lg p-2.5">
                    Add <span className="font-mono font-bold text-[#0B5D2A]">₹{(FREE_SHIPPING_THRESHOLD - selectedSubtotal).toLocaleString('en-IN')}</span> more for Free Delivery.
                  </p>
                )}

                <div className="pt-3 border-t border-[#EAECEB] flex justify-between items-baseline text-base font-bold text-[#111613]">
                  <span>Total</span>
                  <span className="text-lg font-mono text-[#0B5D2A] tabular-nums">
                    ₹{total.toLocaleString('en-IN')}
                  </span>
                </div>

                {totalDiscount > 0 && (
                  <p className="text-[11px] font-semibold text-[#0B5D2A] bg-[#EEF6F1] border border-[#DCE9E1] rounded-lg px-3 py-1.5 text-center tabular-nums">
                    You save ₹{totalDiscount.toLocaleString('en-IN')} on this order
                    {selectedMrpSavings > 0 && couponDiscount > 0
                      ? ` (₹${selectedMrpSavings.toLocaleString('en-IN')} MRP + ₹${couponDiscount.toLocaleString('en-IN')} coupon)`
                      : ''}
                  </p>
                )}
              </div>

              {hasStockIssue && (
                <p className="text-[11px] font-bold text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                  One or more selected items exceed available stock. Adjust quantity or remove them to continue.
                </p>
              )}

              <button
                type="button"
                disabled={selectedItems.length === 0 || hasStockIssue}
                onClick={() => {
                  if (!currentUser) {
                    navigate(buildAuthUrl('/login', '/checkout'));
                  } else {
                    navigate('/checkout');
                  }
                }}
                className="w-full h-11 text-sm font-bold text-white bg-[#0B5D2A] hover:bg-[#07421D] active:scale-[0.97] disabled:opacity-50 transition-[background-color,transform] duration-150 rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Proceed to Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {selectedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const url = typeof window !== 'undefined' ? window.location.href : '';
                    const text = buildParentShareMessage({
                      items: selectedItems.map((entry) => ({
                        name: entry.product.name,
                        quantity: entry.quantity,
                        price: entry.product.price,
                      })),
                      totalInr: total,
                      storeUrl: url,
                    });
                    void triggerShareWithParent({
                      title: 'CraftoLearn Hardware Cart',
                      text,
                      url,
                    });
                  }}
                  className="w-full h-9 px-4 rounded-lg bg-white hover:bg-[#EEF6F1] border border-[#EAECEB] hover:border-[#0B5D2A]/30 text-[#111613] hover:text-[#0B5D2A] text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#0B5D2A]" />
                  <span>Share with Parent</span>
                </button>
              )}

              <div className="pt-2 border-t border-[#EAECEB] space-y-1.5 text-[11px] font-medium text-[#647068]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0B5D2A] shrink-0" />
                  <span>Lab-tested genuine components</span>
                </div>
                <div className="flex items-center gap-2">
                  <Truck className="w-4 h-4 text-[#0B5D2A] shrink-0" />
                  <span>Fast dispatch across India (3–5 business days)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
