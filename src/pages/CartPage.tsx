import React, { useState } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { couponService } from '../services/couponService';
import { Coupon } from '../types';
import { FREE_SHIPPING_THRESHOLD, computeShippingFee } from '../utils/shipping';
import { EmptyState } from '../components/common/EmptyState';
import { SmartFreeShippingGauge } from '../components/cart/SmartFreeShippingGauge';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  ShieldCheck,
  Truck,
  ArrowLeft,
  Ticket,
  Check,
  X,
  Cloud,
  RefreshCw,
  UserCheck,
  LogIn,
} from 'lucide-react';

interface CartPageProps {
  navigate: (path: string) => void;
}

export const CartPage: React.FC<CartPageProps> = ({ navigate }) => {
  const { items, subtotal, removeFromCart, updateQuantity, clearCart, isSyncing, isAccountConnected, syncWithAccount } = useCart();
  const { currentUser, userProfile } = useAuth();

  // Coupon state
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ coupon: Coupon; discountAmount: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    setCouponSuccess(null);

    const result = couponService.validateCoupon(couponCode, subtotal);
    if (result.isValid && result.coupon && result.discountAmount) {
      setAppliedCoupon({
        coupon: result.coupon,
        discountAmount: result.discountAmount,
      });
      setCouponSuccess(`Coupon ${result.coupon.code} applied! Saved ₹${result.discountAmount}`);
    } else {
      setCouponError(result.message);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponSuccess(null);
    setCouponError(null);
  };

  const discount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const standardShipping = computeShippingFee(subtotal);
  const total = Math.max(0, subtotal - discount + standardShipping);

  if (items.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24">
        <EmptyState
          icon={ShoppingBag}
          title="Your cart is empty"
          description="You haven't added any STEM kits to your cart yet. Explore our hands-on electronics kits and start building!"
          actionText="Explore STEM Kits"
          onAction={() => navigate('/shop')}
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-ori-border">
        <div>
          <button
            onClick={() => navigate('/shop')}
            className="inline-flex items-center gap-1 text-sm font-bold text-ori-muted/50 hover:text-ori-primary transition-colors mb-4"
          >
            <ArrowLeft className="w-4 h-4" />
            Continue Shopping
          </button>
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-ori-primary tracking-tight">
              Shopping Cart
            </h1>
            {isAccountConnected ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                {isSyncing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                )}
                {isSyncing ? 'Syncing to Account...' : 'Synced to Account'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-stone-100 border border-stone-200 text-stone-600 text-xs font-bold">
                Guest Cart
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4">
          {isAccountConnected && (
            <button
              onClick={syncWithAccount}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-600 hover:text-emerald-700 transition-colors disabled:opacity-50"
              title="Force sync cart with cloud database"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              Sync Now
            </button>
          )}
          <button
            onClick={clearCart}
            className="text-sm font-bold text-rose-600 hover:text-rose-700 transition-colors"
          >
            Clear Cart
          </button>
        </div>
      </div>

      {/* Account Context Banner */}
      {!isAccountConnected ? (
        <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <LogIn className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Shopping as Guest:</strong> Sign in to sync your cart across all devices, access saved delivery addresses, and track your kits.
            </span>
          </div>
          <button
            onClick={() => navigate('/login?redirect=/cart')}
            className="inline-flex items-center gap-1 font-bold text-amber-900 hover:text-black underline shrink-0 cursor-pointer"
          >
            Sign In / Register
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="p-3.5 bg-emerald-50/60 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-900 shadow-2xs">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              Connected to <strong>{userProfile?.email || currentUser?.email}</strong> — your cart items are automatically saved in the cloud.
            </span>
          </div>
        </div>
      )}

      {/* Smart Free Shipping Progress Gauge */}
      <SmartFreeShippingGauge subtotal={subtotal} navigate={navigate} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Cart Items List */}
        <div className="lg:col-span-7 space-y-4">
          {items.map(({ product, quantity }) => {
            const itemTotal = product.price * quantity;
            return (
              <div
                key={product.id}
                className="p-5 sm:p-6 border border-stone-200 bg-white rounded-xl shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
              >
                {/* Thumbnail & Info */}
                <div className="flex items-center gap-5 flex-1 min-w-0">
                  <div className="w-20 h-20 rounded-xl border border-stone-200 bg-stone-100 overflow-hidden shrink-0">
                    {product.thumbnail ? (
                      <img
                        src={product.thumbnail}
                        alt={product.name}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-bold text-xs text-stone-400">
                        STEM
                      </div>
                    )}
                  </div>

                  <div className="min-w-0">
                    <button
                      onClick={() => navigate(`/products/${product.slug}`)}
                      className="text-base font-display font-bold text-stone-900 hover:text-emerald-700 text-left transition-colors truncate block w-full cursor-pointer"
                    >
                      {product.name}
                    </button>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {product.categoryName || 'STEM Hardware'}
                    </p>
                    <span className="text-sm font-extrabold text-stone-900 mt-1 block">
                      {product.currency}{product.price.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Quantity & Item Total Controls */}
                <div className="flex items-center justify-between sm:justify-end gap-5 w-full sm:w-auto pt-3 sm:pt-0 border-t sm:border-t-0 border-stone-100">
                  {/* Quantity selector */}
                  <div className="flex items-center border border-stone-200 bg-stone-50 rounded-xl p-1">
                    <button
                      onClick={() => updateQuantity(product.id, quantity - 1)}
                      className="p-1.5 rounded-lg text-stone-600 hover:bg-white hover:text-stone-900 hover:shadow-2xs transition-all cursor-pointer"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-bold text-stone-900">
                      {quantity}
                    </span>
                    <button
                      onClick={() => updateQuantity(product.id, quantity + 1)}
                      disabled={quantity >= product.stock}
                      className="p-1.5 rounded-lg text-stone-600 hover:bg-white hover:text-stone-900 hover:shadow-2xs disabled:opacity-30 transition-all cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-base font-black text-stone-900">
                      {product.currency}{itemTotal.toLocaleString()}
                    </p>
                    {quantity > product.stock && (
                      <p className="text-[10px] text-rose-600 font-bold mt-0.5">
                        Only {product.stock} available
                      </p>
                    )}
                  </div>

                  <button
                    onClick={() => removeFromCart(product.id)}
                    className="p-2.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl border border-stone-200 transition-colors cursor-pointer"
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
          <div className="p-6 sm:p-8 border border-stone-200 bg-white rounded-xl shadow-xs space-y-6 sticky top-8">
            <h3 className="text-lg font-display font-bold text-stone-900 pb-3 border-b border-stone-100">
              Order Summary
            </h3>

            <div className="space-y-4 text-xs text-stone-600">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-bold text-stone-900">
                  ₹{subtotal.toLocaleString()}
                </span>
              </div>

              {/* Coupon Code Section */}
              <div className="pt-2 pb-2 border-y border-stone-100 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                  <span className="flex items-center gap-1.5">
                    <Ticket className="w-4 h-4 text-emerald-600" />
                    Promo / Coupon Code
                  </span>
                </div>

                {appliedCoupon ? (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs animate-in fade-in">
                    <div>
                      <span className="font-mono font-black text-emerald-900 block">{appliedCoupon.coupon.code}</span>
                      <span className="text-[11px] text-emerald-700 font-medium">Discount applied: ₹{appliedCoupon.discountAmount}</span>
                    </div>
                    <button
                      onClick={handleRemoveCoupon}
                      className="p-1 text-emerald-700 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                      title="Remove Coupon"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleApplyCoupon} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="e.g. WELCOME10"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      className="flex-1 px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono uppercase font-bold focus:outline-none focus:border-[#111111] focus:bg-white"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs rounded-xl cursor-pointer transition-colors"
                    >
                      Apply
                    </button>
                  </form>
                )}

                {couponSuccess && (
                  <p className="text-[11px] font-bold text-emerald-700">{couponSuccess}</p>
                )}
                {couponError && (
                  <p className="text-[11px] font-bold text-rose-600">{couponError}</p>
                )}
              </div>

              {appliedCoupon && (
                <div className="flex justify-between items-center text-emerald-700 font-bold">
                  <span>Coupon Discount ({appliedCoupon.coupon.code})</span>
                  <span>-₹{discount.toLocaleString()}</span>
                </div>
              )}

              <div className="flex justify-between items-center">
                <span>Shipping</span>
                <span>
                  {standardShipping === 0 ? (
                    <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">FREE</span>
                  ) : (
                    <span className="font-bold text-stone-900">₹{standardShipping}</span>
                  )}
                </span>
              </div>

              {subtotal < FREE_SHIPPING_THRESHOLD && (
                <div className="p-3 border border-stone-200 bg-stone-50 text-stone-600 font-medium text-xs rounded-xl">
                  Add <span className="font-bold text-emerald-700">₹{(FREE_SHIPPING_THRESHOLD - subtotal).toLocaleString()}</span> more for Free Shipping!
                </div>
              )}

              <div className="pt-4 border-t border-stone-200 flex justify-between text-lg font-black text-stone-900">
                <span>Total Amount</span>
                <span>
                  ₹{total.toLocaleString()}
                </span>
              </div>
            </div>

            <button
              onClick={() => {
                if (!currentUser) {
                  navigate('/login?redirect=/checkout');
                } else {
                  navigate('/checkout');
                }
              }}
              className="w-full py-4 text-sm font-bold text-white bg-[#111111] hover:bg-[#262626] transition-colors shadow-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              Proceed to Checkout
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="pt-4 border-t border-stone-100 space-y-2 text-xs font-bold text-stone-500">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Verified genuine hardware components</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Standard delivery across India (3–5 business days)</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
