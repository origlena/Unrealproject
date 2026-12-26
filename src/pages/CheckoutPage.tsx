import React, { useState, useEffect, useRef } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import { couponService } from '../services/couponService';
import { BRAND } from '../config/brand';
import { checkShippingServiceability, computeShippingFee } from '../utils/shipping';
import { buildAuthUrl, CheckoutPaymentMode } from '../utils/storefront';
import { ShippingAddress, Coupon } from '../types';
import { EmptyState } from '../components/common/EmptyState';
import {
  ShieldCheck,
  ShoppingBag,
  AlertCircle,
  ArrowLeft,
  Ticket,
  X,
  RefreshCw,
  MapPin,
  Check,
  Smartphone,
  QrCode,
  Hash,
  Loader2,
} from 'lucide-react';

interface CheckoutPageProps {
  navigate: (path: string, options?: { replace?: boolean }) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({ navigate }) => {
  const { items, subtotal } = useCart();
  const { currentUser, userProfile, loading: authLoading } = useAuth();
  const addressSectionRef = useRef<HTMLDivElement | null>(null);
  const submitLockRef = useRef(false);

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

  const [paymentMode, setPaymentMode] = useState<CheckoutPaymentMode>('upi_app');
  const [editingAddress, setEditingAddress] = useState(true);

  useEffect(() => {
    if (userProfile || currentUser) {
      const next: ShippingAddress = {
        fullName: address.fullName || userProfile?.name || '',
        email: address.email || currentUser?.email || '',
        phone: address.phone || userProfile?.phone || '',
        addressLine1: address.addressLine1 || userProfile?.shippingAddress?.addressLine1 || '',
        addressLine2: address.addressLine2 || userProfile?.shippingAddress?.addressLine2 || '',
        city: address.city || userProfile?.shippingAddress?.city || '',
        state: address.state || userProfile?.shippingAddress?.state || '',
        postalCode: address.postalCode || userProfile?.shippingAddress?.postalCode || '',
        country: 'India',
      };
      setAddress(next);
      if (
        next.fullName &&
        next.phone &&
        next.addressLine1 &&
        next.city &&
        next.state &&
        next.postalCode
      ) {
        setEditingAddress(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile, currentUser]);

  useEffect(() => {
    if (!authLoading && !currentUser) {
      navigate(buildAuthUrl('/login', '/checkout'), { replace: true });
    }
  }, [authLoading, currentUser, navigate]);

  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeStatus, setPincodeStatus] = useState<{ success: boolean; message: string } | null>(null);

  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ coupon: Coupon; discountAmount: number } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [couponSuccess, setCouponSuccess] = useState<string | null>(null);

  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upiConfigIssue, setUpiConfigIssue] = useState<'missing' | 'invalid_format' | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.upiConfigured === false) {
          setUpiConfigIssue(data.upiConfigIssue === 'invalid_format' ? 'invalid_format' : 'missing');
        } else {
          setUpiConfigIssue(null);
        }
      })
      .catch(() => {
        // Ignore transient health check network failures; server initiate route still validates.
      });
    return () => {
      active = false;
    };
  }, []);

  const discount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const shipping = computeShippingFee(subtotal);
  const total = Math.max(0, subtotal - discount + shipping);

  if (items.length === 0) {
    return (
      <div className="bg-[#F5F7F6] min-h-[75vh] py-16 px-4">
        <div className="max-w-3xl mx-auto">
          <EmptyState
            icon={ShoppingBag}
            title="No items to checkout"
            description="Your shopping cart is currently empty. Add project kits before proceeding."
            actionText="Visit Shop"
            onAction={() => navigate('/shop')}
          />
        </div>
      </div>
    );
  }

  const hasSavedAddress = Boolean(
    address.fullName.trim() &&
      address.phone.trim() &&
      address.addressLine1.trim() &&
      address.city.trim() &&
      address.state.trim() &&
      address.postalCode.trim()
  );

  const handleInputChange = (field: keyof ShippingAddress, val: string) => {
    setAddress((prev) => ({ ...prev, [field]: val }));

    if (field === 'postalCode') {
      const clean = val.trim();
      if (/^\d{6}$/.test(clean)) {
        void lookupPostalCode(clean);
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
          message: 'PIN code not found in postal directory. Please enter city and state manually.',
        });
      }
    } catch {
      const check = checkShippingServiceability(code, BRAND.shippingScope);
      setPincodeStatus(
        check.serviceable
          ? { success: true, message: `Standard delivery active for PIN ${code}.` }
          : { success: false, message: check.reason || 'Delivery unavailable for this PIN code.' }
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
    if (submitLockRef.current) return;
    setError(null);

    if (!address.fullName.trim() || !address.email.trim() || !address.phone.trim()) {
      setEditingAddress(true);
      setError('Please provide your complete name, email, and mobile phone.');
      addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (!address.addressLine1.trim() || !address.city.trim() || !address.state.trim() || !address.postalCode.trim()) {
      setEditingAddress(true);
      setError('Please fill in complete shipping address including PIN code.');
      addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (!currentUser) {
      setError('Please sign in or create an account to save your order and access digital lab resources.');
      return;
    }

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
      setEditingAddress(true);
      setError(pinCheck.reason || 'Delivery is not available for this PIN code.');
      return;
    }

    submitLockRef.current = true;
    try {
      setSubmitting(true);

      // Verify server UPI configuration before creating an order so we do not leave orphan unpaid orders.
      const healthRes = await fetch('/api/health').catch(() => null);
      if (healthRes && healthRes.ok) {
        const health = await healthRes.json().catch(() => null);
        if (health && health.upiConfigured === false) {
          const issue = health.upiConfigIssue === 'invalid_format' ? 'invalid_format' : 'missing';
          setUpiConfigIssue(issue);
          setError(
            issue === 'missing'
              ? 'UPI checkout is temporarily unavailable because MERCHANT_UPI_VPA is not set on the server. Add your UPI ID (e.g. yourname@okicici) in your environment secrets and restart.'
              : 'UPI checkout is temporarily unavailable because MERCHANT_UPI_VPA has an invalid format. Use a valid UPI ID like yourname@okicici without spaces.'
          );
          return;
        }
        setUpiConfigIssue(null);
      }

      const { order } = await orderService.createServerOrder({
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
      const session = await paymentService.initiateUpiPayment(orderId);

      navigate(`/pay/${session.sessionId}?mode=${paymentMode}`);
    } catch (err: any) {
      console.error('Checkout error:', err);
      setError(err.message || 'Failed to initiate order. Please check your details and try again.');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const PAYMENT_OPTIONS: Array<{
    id: CheckoutPaymentMode;
    title: string;
    subtitle: string;
    badge?: string;
    icon: typeof Smartphone;
  }> = [
    {
      id: 'upi_app',
      title: 'UPI (Zero Fee)',
      subtitle: 'GPay, PhonePe, Paytm, BHIM with instant auto-verification',
      badge: 'Instant Discount',
      icon: Smartphone,
    },
    {
      id: 'qr',
      title: 'Scan & Pay (QR)',
      subtitle: 'Generate a locked exact-paise QR code to scan from any phone',
      icon: QrCode,
    },
    {
      id: 'utr',
      title: 'Manual UTR Verification',
      subtitle: 'Pay via UPI and submit your 12-digit UTR reference number',
      icon: Hash,
    },
  ];

  const payButtonLabel =
    paymentMode === 'qr'
      ? `Pay ₹${total.toLocaleString('en-IN')} · Show QR`
      : paymentMode === 'utr'
      ? `Continue to UTR · ₹${total.toLocaleString('en-IN')}`
      : `Pay ₹${total.toLocaleString('en-IN')} [UPI]`;

  return (
    <div className="bg-[#F5F7F6] min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
        {/* Header */}
        <div className="pb-4 border-b border-[#E2E8E4] space-y-1.5">
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5A655E] hover:text-[#0B5D2A] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Cart
          </button>
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="w-1 h-6 rounded-full bg-[#0B5D2A]" />
            <h1 className="text-xl sm:text-3xl font-extrabold text-[#111814] tracking-tight">
              Checkout
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[#5A655E] pl-3">
            Confirm delivery details and select your preferred UPI payment mode.
          </p>
        </div>

        <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column */}
          <div className="lg:col-span-7 space-y-5">
            {/* Delivery Address Card */}
            <div ref={addressSectionRef} className="bg-white border border-[#E2E8E4] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EDF1EE]">
                <h2 className="text-base font-extrabold text-[#111814] flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#0B5D2A]" />
                  Delivery Address
                </h2>
                {hasSavedAddress && (
                  <button
                    type="button"
                    onClick={() => setEditingAddress((prev) => !prev)}
                    className="text-xs font-bold text-[#0B5D2A] hover:underline cursor-pointer"
                  >
                    {editingAddress ? 'Done' : 'Change'}
                  </button>
                )}
              </div>

              {!editingAddress && hasSavedAddress ? (
                <div className="p-3.5 rounded-xl bg-[#F5F7F6] border border-[#E2E8E4] text-xs space-y-1">
                  <p className="font-bold text-[#111814]">{address.fullName}</p>
                  <p className="text-[#5A655E] leading-relaxed">
                    {address.addressLine1}
                    {address.addressLine2 ? `, ${address.addressLine2}` : ''}
                    <br />
                    {address.city}, {address.state} – {address.postalCode}
                  </p>
                  <p className="text-[#5A655E] font-medium pt-0.5">
                    {address.phone} · {address.email}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-[#111814] mb-1">
                        Full Name <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={address.fullName}
                        onChange={(e) => handleInputChange('fullName', e.target.value)}
                        placeholder="e.g. Rahul Sharma"
                        className="w-full h-10 px-3.5 border border-[#E2E8E4] bg-[#EDF1EE] rounded-xl focus:bg-white text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:border-[#0B5D2A] text-xs font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#111814] mb-1">
                        Mobile Phone <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={address.phone}
                        onChange={(e) => handleInputChange('phone', e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full h-10 px-3.5 border border-[#E2E8E4] bg-[#EDF1EE] rounded-xl focus:bg-white text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:border-[#0B5D2A] text-xs font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#111814] mb-1">
                      Email Address <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={address.email}
                      onChange={(e) => handleInputChange('email', e.target.value)}
                      placeholder="maker@example.com"
                      className="w-full h-10 px-3.5 border border-[#E2E8E4] bg-[#EDF1EE] rounded-xl focus:bg-white text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:border-[#0B5D2A] text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#111814] mb-1">
                      Street Address &amp; House / Flat No. <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={address.addressLine1}
                      onChange={(e) => handleInputChange('addressLine1', e.target.value)}
                      placeholder="Flat 402, Sunshine Apartments"
                      className="w-full h-10 px-3.5 border border-[#E2E8E4] bg-[#EDF1EE] rounded-xl focus:bg-white text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:border-[#0B5D2A] text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#111814] mb-1">
                      Landmark (Optional)
                    </label>
                    <input
                      type="text"
                      value={address.addressLine2 || ''}
                      onChange={(e) => handleInputChange('addressLine2', e.target.value)}
                      placeholder="Near City Library"
                      className="w-full h-10 px-3.5 border border-[#E2E8E4] bg-[#EDF1EE] rounded-xl focus:bg-white text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:border-[#0B5D2A] text-xs font-medium"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-[#111814] mb-1">
                        PIN Code <span className="text-[#DC2626]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={address.postalCode}
                          onChange={(e) => handleInputChange('postalCode', e.target.value)}
                          placeholder="700001"
                          className="w-full h-10 px-3.5 border border-[#E2E8E4] bg-[#EDF1EE] rounded-xl focus:bg-white text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:border-[#0B5D2A] text-xs font-bold font-mono"
                        />
                        {pincodeLoading && (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#0B5D2A] absolute right-3 top-3" />
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#111814] mb-1">
                        City / District <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={address.city}
                        onChange={(e) => handleInputChange('city', e.target.value)}
                        placeholder="Kolkata"
                        className="w-full h-10 px-3.5 border border-[#E2E8E4] bg-[#EDF1EE] rounded-xl focus:bg-white text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:border-[#0B5D2A] text-xs font-medium"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#111814] mb-1">
                        State <span className="text-[#DC2626]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={address.state}
                        onChange={(e) => handleInputChange('state', e.target.value)}
                        placeholder="West Bengal"
                        className="w-full h-10 px-3.5 border border-[#E2E8E4] bg-[#EDF1EE] rounded-xl focus:bg-white text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:border-[#0B5D2A] text-xs font-medium"
                      />
                    </div>
                  </div>

                  {pincodeStatus && (
                    <div
                      className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                        pincodeStatus.success
                          ? 'bg-[#E8F5EC] text-[#0B5D2A]'
                          : 'bg-[#FEF3C7] text-[#B45309]'
                      }`}
                    >
                      {pincodeStatus.success ? (
                        <Check className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{pincodeStatus.message}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-[#111814] mb-1">
                      Delivery Note (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Leave with security gate if unavailable"
                      className="w-full px-3.5 py-2 border border-[#E2E8E4] bg-[#EDF1EE] rounded-xl focus:bg-white text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:border-[#0B5D2A] resize-none text-xs font-medium"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Payment Method Radio Card */}
            <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 sm:p-6 space-y-3.5">
              <h2 className="text-base font-extrabold text-[#111814] pb-3 border-b border-[#EDF1EE]">
                Payment Method
              </h2>

              <div className="space-y-2.5" role="radiogroup" aria-label="Select payment method">
                {PAYMENT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = paymentMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setPaymentMode(opt.id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center gap-3 cursor-pointer ${
                        active
                          ? 'bg-[#E8F5EC]/70 border-[#0B5D2A] shadow-2xs'
                          : 'bg-white border-[#E2E8E4] hover:border-[#0B5D2A]/40'
                      }`}
                    >
                      <span
                        className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          active ? 'border-[#0B5D2A]' : 'border-[#CBD5CF]'
                        }`}
                      >
                        {active && <span className="w-2.5 h-2.5 rounded-full bg-[#0B5D2A]" />}
                      </span>

                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          active ? 'bg-[#0B5D2A] text-white' : 'bg-[#EDF1EE] text-[#5A655E]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[#111814]">{opt.title}</span>
                          {opt.badge && (
                            <span className="px-2 py-0.5 rounded-full bg-[#4D9A1D] text-white text-[10px] font-bold">
                              {opt.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#5A655E] mt-0.5 leading-snug">
                          {opt.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Order Summary */}
          <div className="lg:col-span-5">
            <div className="p-5 sm:p-6 border border-[#E2E8E4] bg-white rounded-2xl space-y-5 sticky top-24">
              <div>
                <h3 className="text-base font-extrabold text-[#111814] mb-3 pb-3 border-b border-[#EDF1EE]">
                  Order Summary ({items.reduce((s, i) => s + i.quantity, 0)} Items)
                </h3>

                <div className="space-y-3 max-h-64 overflow-y-auto pr-1 divide-y divide-[#EDF1EE]">
                  {items.map(({ product, quantity }) => (
                    <div key={product.id} className="pt-3 first:pt-0 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl border border-[#E2E8E4] bg-[#F5F7F6] flex items-center justify-center font-bold text-[10px] text-[#5A655E] shrink-0 overflow-hidden">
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
                          <span className="font-bold text-[#111814] text-xs truncate block">
                            {product.name}
                          </span>
                          <span className="text-[11px] text-[#5A655E] tabular-nums">
                            {quantity} × ₹{product.price.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                      <span className="font-bold text-[#111814] shrink-0 text-xs tabular-nums">
                        ₹{(product.price * quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Coupon */}
              <div className="pt-3 border-t border-[#EDF1EE] space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#111814]">
                  <Ticket className="w-4 h-4 text-[#0B5D2A]" />
                  Promo Code
                </div>

                {appliedCoupon ? (
                  <div className="p-2.5 bg-[#E8F5EC] border border-[#C6E6D0] rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <span className="font-mono font-bold text-[#062C15] block">{appliedCoupon.coupon.code}</span>
                      <span className="text-[11px] text-[#0B5D2A] font-medium">Saved ₹{appliedCoupon.discountAmount}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className="p-1 text-[#0B5D2A] hover:text-[#DC2626] rounded-lg cursor-pointer"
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
                      className="flex-1 h-9 px-3 bg-[#EDF1EE] border border-[#E2E8E4] rounded-xl text-xs font-mono uppercase font-bold text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:border-[#0B5D2A] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      className="h-9 px-4 bg-[#0B5D2A] hover:bg-[#07421D] text-white font-bold text-xs rounded-xl cursor-pointer transition-colors"
                    >
                      Apply
                    </button>
                  </div>
                )}

                {couponSuccess && <p className="text-[11px] font-bold text-[#0B5D2A]">{couponSuccess}</p>}
                {couponError && <p className="text-[11px] font-bold text-[#DC2626]">{couponError}</p>}
              </div>

              {/* Totals */}
              <div className="pt-3 border-t border-[#EDF1EE] space-y-2 text-xs text-[#5A655E]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-bold text-[#111814] tabular-nums">₹{subtotal.toLocaleString('en-IN')}</span>
                </div>
                {appliedCoupon && (
                  <div className="flex justify-between text-[#0B5D2A] font-semibold">
                    <span>Coupon ({appliedCoupon.coupon.code})</span>
                    <span className="tabular-nums">-₹{discount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between items-center">
                  <span>Delivery</span>
                  {shipping === 0 ? (
                    <span className="font-bold text-[#0B5D2A]">Free</span>
                  ) : (
                    <span className="font-bold text-[#111814] tabular-nums">₹{shipping}</span>
                  )}
                </div>
                <div className="pt-3 flex justify-between items-baseline text-base font-extrabold text-[#111814] border-t border-[#E2E8E4]">
                  <span>Total</span>
                  <span className="text-lg text-[#0B5D2A] tabular-nums">₹{total.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {upiConfigIssue && !error && (
                <div className="p-3 bg-[#FEF3C7] border border-[#FDE68A] rounded-xl text-xs font-semibold text-[#B45309] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {upiConfigIssue === 'missing'
                      ? 'UPI payments are not configured yet (MERCHANT_UPI_VPA is missing in server environment variables).'
                      : 'UPI payments are unavailable because MERCHANT_UPI_VPA has an invalid format (expected name@handle).'}
                  </span>
                </div>
              )}

              {error && (
                <div className="p-3 bg-[#FEE2E2] border border-[#FECACA] rounded-xl text-xs font-bold text-[#DC2626] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-12 text-sm font-bold text-white bg-[#0B5D2A] hover:bg-[#07421D] active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed transition-[background-color,transform] duration-150 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating Locked UPI Session...</span>
                  </>
                ) : (
                  <span>{payButtonLabel}</span>
                )}
              </button>

              <div className="p-3.5 bg-[#E8F5EC] border border-[#C6E6D0] rounded-xl text-[11px] text-[#062C15] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0B5D2A] shrink-0 mt-0.5" />
                <p>
                  Prices and stock are verified server-side before locking your exact UPI amount.
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
