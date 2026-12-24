import React, { useState, useEffect } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import { couponService } from '../services/couponService';
import { BRAND } from '../config/brand';
import { checkShippingServiceability, computeShippingFee } from '../utils/shipping';
import { ShippingAddress, Coupon } from '../types';
import { EmptyState } from '../components/common/EmptyState';
import {
  ShieldCheck,
  ShoppingBag,
  CreditCard,
  AlertCircle,
  CheckCircle2,
  Lock,
  ArrowLeft,
  Ticket,
  X,
  RefreshCw,
  MapPin,
  Truck,
  Check,
} from 'lucide-react';

interface CheckoutPageProps {
  navigate: (path: string) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({ navigate }) => {
  const { items, subtotal, clearCart } = useCart();
  const { currentUser, userProfile, loading: authLoading } = useAuth();

  const [address, setAddress] = useState<ShippingAddress>({
    fullName: userProfile?.name || '',
    email: currentUser?.email || '',
    phone: userProfile?.phone || '',
    addressLine1: userProfile?.shippingAddress?.addressLine1 || '',
    addressLine2: userProfile?.shippingAddress?.addressLine2 || '',
    city: userProfile?.shippingAddress?.city || '',
    state: userProfile?.shippingAddress?.state || '',
    postalCode: userProfile?.shippingAddress?.postalCode || '',
    country: 'India',
  });

  // Sync profile data if loaded after initial mount
  useEffect(() => {
    if (userProfile || currentUser) {
      setAddress((prev) => ({
        fullName: prev.fullName || userProfile?.name || '',
        email: prev.email || currentUser?.email || '',
        phone: prev.phone || userProfile?.phone || '',
        addressLine1: prev.addressLine1 || userProfile?.shippingAddress?.addressLine1 || '',
        addressLine2: prev.addressLine2 || userProfile?.shippingAddress?.addressLine2 || '',
        city: prev.city || userProfile?.shippingAddress?.city || '',
        state: prev.state || userProfile?.shippingAddress?.state || '',
        postalCode: prev.postalCode || userProfile?.shippingAddress?.postalCode || '',
        country: 'India',
      }));
    }
  }, [userProfile, currentUser]);

  useEffect(() => {
    if (!authLoading && !currentUser) {
      navigate('/login?redirect=/checkout');
    }
  }, [authLoading, currentUser, navigate]);

  // Pincode lookup state
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeStatus, setPincodeStatus] = useState<{ success: boolean; message: string } | null>(null);

  // Coupon state
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ coupon: Coupon; discountAmount: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);

  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const discount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const shipping = computeShippingFee(subtotal);
  const total = Math.max(0, subtotal - discount + shipping);

  if (items.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-24">
        <EmptyState
          icon={ShoppingBag}
          title="No items to checkout"
          description="Your shopping cart is currently empty. Add project kits before proceeding."
          actionText="Visit STEM Store"
          onAction={() => navigate('/shop')}
        />
      </div>
    );
  }

  const handleInputChange = (field: keyof ShippingAddress, val: string) => {
    setAddress((prev) => ({ ...prev, [field]: val }));

    if (field === 'postalCode') {
      const clean = val.trim();
      if (/^\d{6}$/.test(clean)) {
        lookupPostalCode(clean);
      } else {
        setPincodeStatus(null);
      }
    }
  };

  const lookupPostalCode = async (code: string) => {
    try {
      setPincodeLoading(true);
      setPincodeStatus(null);
      const res = await fetch(`https://api.postalpincode.in/pincode/${code}`);
      const data = await res.json();

      if (data && data[0] && data[0].Status === 'Success' && data[0].PostOffice?.length > 0) {
        const po = data[0].PostOffice[0];
        const cityOrDistrict = po.District || po.Name || '';
        const stateName = po.State || '';

        setAddress((prev) => ({
          ...prev,
          city: prev.city || cityOrDistrict,
          state: prev.state || stateName,
        }));

        const check = checkShippingServiceability(code, BRAND.shippingScope);
        setPincodeStatus(
          check.serviceable
            ? {
                success: true,
                message: `Delivery available for ${po.Name}, ${cityOrDistrict}, ${stateName}`,
              }
            : {
                success: false,
                message: check.reason || 'Delivery unavailable for this PIN code.',
              }
        );
      } else {
        setPincodeStatus({
          success: false,
          message: 'PIN code not found in postal directory. Please enter district and state manually.',
        });
      }
    } catch (err) {
      console.warn('Postal pincode API lookup error:', err);
      const check = checkShippingServiceability(code, BRAND.shippingScope);
      setPincodeStatus(
        check.serviceable
          ? {
              success: true,
              message: `Standard delivery active for PIN ${code}.`,
            }
          : {
              success: false,
              message: check.reason || 'Delivery unavailable for this PIN code.',
            }
      );
    } finally {
      setPincodeLoading(false);
    }
  };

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

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validation
    if (!address.fullName.trim() || !address.email.trim() || !address.phone.trim()) {
      setError('Please provide your complete name, email, and mobile phone.');
      return;
    }

    if (!address.addressLine1.trim() || !address.city.trim() || !address.state.trim() || !address.postalCode.trim()) {
      setError('Please fill in complete shipping address including PIN code.');
      return;
    }

    if (!currentUser) {
      setError('Please sign in or create an account to save your order and access digital lab resources.');
      return;
    }

    // Verify item quantities against stock
    for (const item of items) {
      if (item.product.stock <= 0) {
        setError(`"${item.product.name}" is currently out of stock.`);
        return;
      }
      if (item.quantity > item.product.stock) {
        setError(`Cannot order ${item.quantity} units of "${item.product.name}". Only ${item.product.stock} available.`);
        return;
      }
    }

    const pinCheck = checkShippingServiceability(address.postalCode, BRAND.shippingScope);
    if (!pinCheck.serviceable) {
      setError(pinCheck.reason || 'Delivery is not available for this PIN code.');
      return;
    }

    try {
      setSubmitting(true);

      const { order, razorpay } = await orderService.createServerOrder({
        items: items.map(({ product, quantity }) => ({
          productId: product.id,
          itemType: 'product',
          quantity,
        })),
        shippingAddress: {
          fullName: address.fullName.trim(),
          email: address.email.trim(),
          phone: address.phone.trim(),
          addressLine1: address.addressLine1.trim(),
          addressLine2: address.addressLine2?.trim(),
          city: address.city.trim(),
          state: address.state.trim(),
          pincode: address.postalCode.trim(),
        },
        couponCode: appliedCoupon?.coupon.code,
        notes: orderNotes,
      });

      const orderId = order.id || order.orderNumber;
      clearCart();

      if (!razorpay) {
        navigate(`/order-confirmation/${orderId}`);
        return;
      }

      await paymentService.openRazorpayCheckout({
        keyId: razorpay.keyId,
        razorpayOrderId: razorpay.orderId,
        amount: razorpay.amount,
        currency: razorpay.currency,
        brandName: BRAND.name,
        description: `Order ${orderId}`,
        prefill: {
          name: address.fullName,
          email: address.email,
          contact: address.phone,
        },
        notes: { orderId },
        onSuccess: async (resp) => {
          try {
            await paymentService.verifyRazorpayPayment({
              orderId,
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            navigate(`/order-confirmation/${orderId}`);
          } catch (verifyErr: any) {
            setError(
              verifyErr.message ||
                'Payment received, awaiting confirmation. Please check your order status.'
            );
            navigate(`/payment/${orderId}`);
          }
        },
        onDismiss: () => {
          navigate(`/payment/${orderId}`);
        },
        onFailure: (msg) => {
          setError(msg);
          navigate(`/payment/${orderId}`);
        },
      });
    } catch (err: any) {
      console.error('Checkout error:', err);
      setError(err.message || 'Failed to initiate order. Please check your details and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-ori-border">
        <div>
          <button
            onClick={() => navigate('/cart')}
            className="inline-flex items-center gap-1 text-sm font-bold text-ori-muted/50 hover:text-ori-primary transition-colors mb-4 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Cart
          </button>
          <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-ori-primary tracking-tight">
            Checkout & Order Review
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Complete your delivery details to reserve and dispatch your physical hardware kits.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Shipping Form */}
        <div className="lg:col-span-7 space-y-8">
          {/* Contact Information */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-6">
            <h3 className="text-lg font-display font-bold text-stone-900 pb-3 border-b border-stone-100 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black flex items-center justify-center">1</span>
              Contact Information
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Full Name <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={address.fullName}
                  onChange={(e) => handleInputChange('fullName', e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  className="w-full px-4 py-2.5 border border-stone-200 bg-stone-50 rounded-xl focus:bg-white text-stone-900 focus:outline-hidden focus:border-[#111111] transition-all text-xs font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Email Address <span className="text-rose-600">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={address.email}
                  onChange={(e) => handleInputChange('email', e.target.value)}
                  placeholder="maker@example.com"
                  className="w-full px-4 py-2.5 border border-stone-200 bg-stone-50 rounded-xl focus:bg-white text-stone-900 focus:outline-hidden focus:border-[#111111] transition-all text-xs font-medium"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Mobile Phone (for courier updates) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={address.phone}
                  onChange={(e) => handleInputChange('phone', e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full px-4 py-2.5 border border-stone-200 bg-stone-50 rounded-xl focus:bg-white text-stone-900 focus:outline-hidden focus:border-[#111111] transition-all text-xs font-medium"
                />
              </div>
            </div>
          </div>

          {/* Delivery Address */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-6">
            <h3 className="text-lg font-display font-bold text-stone-900 pb-3 border-b border-stone-100 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black flex items-center justify-center">2</span>
              Shipping Destination ({BRAND.shippingScope === 'WB_ONLY' ? 'West Bengal' : 'India'})
            </h3>

            <div className="space-y-5">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Street Address & Flat / House No. <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={address.addressLine1}
                  onChange={(e) => handleInputChange('addressLine1', e.target.value)}
                  placeholder="Flat 402, Sunshine Apartments, 12th Main"
                  className="w-full px-4 py-2.5 border border-stone-200 bg-stone-50 rounded-xl focus:bg-white text-stone-900 focus:outline-hidden focus:border-[#111111] transition-all text-xs font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Locality / Landmark (Optional)
                </label>
                <input
                  type="text"
                  value={address.addressLine2 || ''}
                  onChange={(e) => handleInputChange('addressLine2', e.target.value)}
                  placeholder="Near City Library, Indiranagar"
                  className="w-full px-4 py-2.5 border border-stone-200 bg-stone-50 rounded-xl focus:bg-white text-stone-900 focus:outline-hidden focus:border-[#111111] transition-all text-xs font-medium"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    PIN Code <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={address.postalCode}
                      onChange={(e) => handleInputChange('postalCode', e.target.value)}
                      placeholder={BRAND.shippingScope === 'WB_ONLY' ? '700001' : '700001'}
                      className="w-full px-4 py-2.5 border border-stone-200 bg-stone-50 rounded-xl focus:bg-white text-stone-900 focus:outline-hidden focus:border-[#111111] transition-all text-xs font-bold font-mono"
                    />
                    {pincodeLoading && (
                      <div className="absolute right-3 top-3">
                        <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    City / District <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={address.city}
                    onChange={(e) => handleInputChange('city', e.target.value)}
                    placeholder="Kolkata"
                    className="w-full px-4 py-2.5 border border-stone-200 bg-stone-50 rounded-xl focus:bg-white text-stone-900 focus:outline-hidden focus:border-[#111111] transition-all text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    State <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={address.state}
                    onChange={(e) => handleInputChange('state', e.target.value)}
                    placeholder="West Bengal"
                    className="w-full px-4 py-2.5 border border-stone-200 bg-stone-50 rounded-xl focus:bg-white text-stone-900 focus:outline-hidden focus:border-[#111111] transition-all text-xs font-medium"
                  />
                </div>
              </div>

              {pincodeStatus && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    pincodeStatus.success
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {pincodeStatus.success ? (
                    <Check className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  )}
                  <span>{pincodeStatus.message}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Special Delivery Instructions (Optional)
                </label>
                <textarea
                  rows={2}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="e.g., Leave package with security gate if unavailable"
                  className="w-full px-4 py-2.5 border border-stone-200 bg-stone-50 rounded-xl focus:bg-white text-stone-900 focus:outline-hidden focus:border-[#111111] transition-all resize-none text-xs font-medium"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Order Summary & Final Review Sidebar */}
        <div className="lg:col-span-5">
          <div className="p-6 sm:p-8 border border-stone-200 bg-white rounded-xl shadow-xs space-y-6 sticky top-8">
            <div>
              <h3 className="text-lg font-display font-bold text-stone-900 mb-4 pb-3 border-b border-stone-100">
                Order Review ({items.reduce((s, i) => s + i.quantity, 0)} Items)
              </h3>

              <div className="space-y-3 max-h-80 overflow-y-auto pr-2 divide-y divide-stone-100 custom-scrollbar">
                {items.map(({ product, quantity }) => (
                  <div key={product.id} className="pt-3 first:pt-0 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-xl border border-stone-200 bg-stone-50 flex items-center justify-center font-bold text-xs text-stone-500 shrink-0 overflow-hidden">
                        {product.thumbnail ? (
                          <img
                            src={product.thumbnail}
                            alt={product.name}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          `x${quantity}`
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-stone-900 text-xs truncate block">
                          {product.name}
                        </span>
                        <span className="text-[11px] text-stone-500">
                          {quantity} × ₹{product.price.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                    <span className="font-black text-stone-900 shrink-0 text-xs">
                      ₹{(product.price * quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Promo / Coupon Section */}
            <div className="pt-3 border-t border-stone-100 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-stone-700">
                <span className="flex items-center gap-1.5">
                  <Ticket className="w-4 h-4 text-emerald-600" />
                  Have a Promo Code?
                </span>
              </div>

              {appliedCoupon ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-black text-emerald-900 block">{appliedCoupon.coupon.code}</span>
                    <span className="text-[11px] text-emerald-700 font-medium">Discount applied: ₹{appliedCoupon.discountAmount}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    className="p-1 text-emerald-700 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                    title="Remove Coupon"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. WELCOME10"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    className="flex-1 px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-mono uppercase font-bold focus:outline-none focus:border-[#111111] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs rounded-xl cursor-pointer transition-colors"
                  >
                    Apply
                  </button>
                </div>
              )}

              {couponSuccess && (
                <p className="text-[11px] font-bold text-emerald-700">{couponSuccess}</p>
              )}
              {couponError && (
                <p className="text-[11px] font-bold text-rose-600">{couponError}</p>
              )}
            </div>

            {/* Calculations Breakdown */}
            <div className="pt-3 border-t border-stone-100 space-y-2.5">
              <div className="flex justify-between text-xs text-stone-600">
                <span>Subtotal</span>
                <span className="font-bold text-stone-900">
                  ₹{subtotal.toLocaleString('en-IN')}
                </span>
              </div>

              {appliedCoupon && (
                <div className="flex justify-between items-center text-xs text-emerald-700 font-bold">
                  <span>Coupon Discount ({appliedCoupon.coupon.code})</span>
                  <span>-₹{discount.toLocaleString('en-IN')}</span>
                </div>
              )}

              <div className="flex justify-between items-center text-xs text-stone-600">
                <span>Shipping & Handling</span>
                <span>
                  {shipping === 0 ? (
                    <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">FREE</span>
                  ) : (
                    <span className="font-bold text-stone-900">₹{shipping}</span>
                  )}
                </span>
              </div>

              <div className="pt-3 flex justify-between text-lg font-black text-stone-900 border-t border-stone-200">
                <span>Order Total</span>
                <span>₹{total.toLocaleString('en-IN')}</span>
              </div>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 text-sm font-bold text-white bg-[#111111] hover:bg-[#262626] disabled:opacity-50 transition-colors shadow-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? 'Opening Razorpay Checkout...' : `Pay ₹${total.toLocaleString('en-IN')} Securely →`}
            </button>

            {/* Security & Payment Notice */}
            <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-2 text-xs text-stone-600 font-medium">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <p>Final prices, coupons, and stock are verified server-side by {BRAND.name} before payment.</p>
              </div>
              <div className="flex items-start gap-2">
                <CreditCard className="w-4 h-4 text-stone-700 shrink-0 mt-0.5" />
                <p>Pay securely via <strong>Razorpay</strong> (UPI, Cards, Netbanking & Wallets). Instant automated verification.</p>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
