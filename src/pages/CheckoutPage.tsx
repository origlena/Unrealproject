import React, { useState, useEffect, useRef } from 'react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import {
  addressService,
  formatAddressDisplayLabel,
  formatAddressOneLine,
  hasValidGpsCoords,
} from '../services/addressService';
import { BRAND } from '../config/brand';
import { checkShippingServiceability, computeShippingFee } from '../utils/shipping';
import { buildAuthUrl, CheckoutPaymentMode } from '../utils/storefront';
import { trackBeginCheckout } from '../utils/analytics';
import { SavedAddress } from '../types';
import { EmptyState } from '../components/common/EmptyState';
import { CouponBox } from '../components/common/CouponBox';
import { CheckoutStepper } from '../components/common/CheckoutStepper';
import { AddressFormModal } from '../components/address/AddressFormModal';
import { AddressSelectorModal } from '../components/address/AddressSelectorModal';
import {
  ShieldCheck,
  ShoppingBag,
  AlertCircle,
  ArrowLeft,
  MapPin,
  Smartphone,
  QrCode,
  Hash,
  Loader2,
  Plus,
  Crosshair,
  Map as MapIcon,
  CheckCircle2,
} from 'lucide-react';

interface CheckoutPageProps {
  navigate: (path: string, options?: { replace?: boolean }) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({ navigate }) => {
  const { items, subtotal, appliedCoupon } = useCart();
  const { currentUser, userProfile, loading: authLoading } = useAuth();
  const addressSectionRef = useRef<HTMLDivElement | null>(null);
  const submitLockRef = useRef(false);
  const trackedCheckoutKeyRef = useRef<string | null>(null);

  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<SavedAddress | null>(null);
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [showAddressSelector, setShowAddressSelector] = useState(false);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddress, setEditingAddress] = useState<SavedAddress | null>(null);
  const [formInitialAction, setFormInitialAction] = useState<'gps' | 'map' | null>(null);

  const [paymentMode, setPaymentMode] = useState<CheckoutPaymentMode>('upi_app');

  useEffect(() => {
    if (!authLoading && !currentUser) {
      navigate(buildAuthUrl('/login', '/checkout'), { replace: true });
    }
  }, [authLoading, currentUser, navigate]);

  useEffect(() => {
    if (!currentUser?.uid) {
      setAddressesLoading(false);
      return;
    }
    let active = true;
    setAddressesLoading(true);
    addressService
      .getAddresses()
      .then((list) => {
        if (!active) return;
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefault) || list[0] || null;
        setSelectedAddress((prev) => {
          if (prev) {
            const match = list.find((a) => a.id === prev.id);
            if (match) return match;
          }
          return def;
        });
      })
      .catch((err) => {
        console.error('Failed to load saved addresses:', err);
      })
      .finally(() => {
        if (active) setAddressesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser?.uid]);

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

  useEffect(() => {
    if (authLoading || !currentUser || items.length === 0) return;
    const cartKey = `${items.map((i) => `${i.product.id}:${i.quantity}`).join('|')}|${appliedCoupon?.code || ''}`;
    if (trackedCheckoutKeyRef.current === cartKey) return;
    trackedCheckoutKeyRef.current = cartKey;
    trackBeginCheckout(items, total, appliedCoupon?.code);
  }, [authLoading, currentUser, items, total, appliedCoupon?.code]);

  if (items.length === 0) {
    return (
      <div className="bg-[#F7F8FA] min-h-[75vh] py-16 px-4">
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

  const selectedPinCheck = selectedAddress
    ? checkShippingServiceability(selectedAddress.pincode, BRAND.shippingScope)
    : null;

  const handleAddressSaved = (saved: SavedAddress) => {
    setSavedAddresses((prev) => {
      const without = prev.filter((a) => a.id !== saved.id);
      const next = saved.isDefault
        ? [saved, ...without.map((a) => ({ ...a, isDefault: false }))]
        : [saved, ...without];
      return next.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
    });
    setSelectedAddress(saved);
    setEditingAddress(false);
    setFormInitialAction(null);
    setError(null);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    setError(null);

    if (!currentUser) {
      setError('Please sign in or create an account to save your order and access digital lab resources.');
      return;
    }

    if (!selectedAddress) {
      setError('Please add and select a delivery address to continue.');
      setFormInitialAction(null);
      setEditingAddress(null);
      setShowAddressForm(true);
      addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

    const pinCheck = checkShippingServiceability(selectedAddress.pincode, BRAND.shippingScope);
    if (!pinCheck.serviceable) {
      setError(pinCheck.reason || 'Delivery is not available for this PIN code.');
      addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
          savedAddressId: selectedAddress.id,
          label: selectedAddress.label,
          customLabel: selectedAddress.customLabel || '',
          fullName: selectedAddress.fullName,
          email: currentUser.email || '',
          phone: selectedAddress.phone,
          altPhone: selectedAddress.altPhone || '',
          addressLine1: selectedAddress.addressLine1,
          addressLine2: selectedAddress.addressLine2 || '',
          landmark: selectedAddress.landmark || '',
          city: selectedAddress.city,
          state: selectedAddress.state,
          pincode: selectedAddress.pincode,
          deliveryInstructions: selectedAddress.deliveryInstructions || '',
          latitude: selectedAddress.latitude,
          longitude: selectedAddress.longitude,
          formattedMapAddress: selectedAddress.formattedMapAddress || '',
        },
        couponCode: appliedCoupon?.code,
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
    <div className="bg-[#F7F8FA] min-h-screen">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-5">
        {/* Stepper */}
        <CheckoutStepper currentStep={1} className="pt-1 pb-2" />

        {/* Header */}
        <div className="pb-4 border-b border-[#E5E7EB] space-y-1">
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#334155] hover:text-[#2563EB] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Cart
          </button>
          <div className="flex items-center gap-2.5">
            <span className="w-1 h-6 rounded-full bg-[#2563EB] shrink-0" aria-hidden="true" />
            <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-[-0.02em]">
              Checkout
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-[#334155] pl-3.5">
            Confirm delivery details and select your preferred UPI payment mode.
          </p>
        </div>

        <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column */}
          <div className="lg:col-span-7 space-y-5">
            {/* Delivery Address Card */}
            <div ref={addressSectionRef} className="bg-white border border-[#E5E7EB] rounded-2xl shadow-botanical p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#2563EB]" />
                  {selectedAddress ? 'Delivering to' : 'Delivery Address'}
                </h2>
                {selectedAddress && (
                  <button
                    type="button"
                    onClick={() => setShowAddressSelector(true)}
                    className="rounded-xl border border-[#E5E7EB] bg-[#DBEAFE] px-3 py-1 text-xs font-semibold text-[#2563EB] hover:bg-[#DBEAFE] transition-colors cursor-pointer"
                  >
                    Change
                  </button>
                )}
              </div>

              {addressesLoading ? (
                <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-4">
                  <div className="h-4 w-1/3 skeleton-shimmer rounded bg-[#E5E7EB]" />
                  <div className="h-3 w-4/5 skeleton-shimmer rounded bg-[#DBEAFE]" />
                  <div className="h-3 w-1/2 skeleton-shimmer rounded bg-[#DBEAFE]" />
                </div>
              ) : selectedAddress ? (
                <div className="space-y-3">
                  <div className="rounded-xl border-[1.5px] border-[#2563EB] bg-[#EFF6FF] p-4 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#0F172A]">
                        {selectedAddress.fullName}
                      </span>
                      <span className="rounded-full bg-white border border-[#E5E7EB] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#334155]">
                        {formatAddressDisplayLabel(selectedAddress)}
                      </span>
                      {selectedAddress.isDefault && (
                        <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#065F46]">
                          Default
                        </span>
                      )}
                      {hasValidGpsCoords(selectedAddress) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#2563EB]">
                          <CheckCircle2 className="h-3 w-3" />
                          GPS Pin Attached
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-[#334155]">
                      {formatAddressOneLine(selectedAddress)}
                    </p>
                    <p className="text-xs font-semibold text-[#0F172A]">
                      Phone: +91 {selectedAddress.phone}
                    </p>
                    {selectedAddress.deliveryInstructions && (
                      <p className="text-[11px] text-[#334155] pt-0.5">
                        Note: {selectedAddress.deliveryInstructions}
                      </p>
                    )}
                  </div>

                  {selectedPinCheck && !selectedPinCheck.serviceable && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-[#FFFBEB] p-3 text-xs font-semibold text-[#92400E]">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#92400E]" />
                      <span>{selectedPinCheck.reason}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-[#0F172A] mb-1">
                      Order Note <span className="font-normal text-[#334155]">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Leave with security gate if unavailable"
                      className="w-full h-10 px-3.5 border border-[#E5E7EB] bg-[#F7F8FA] rounded-xl focus:bg-white focus:ring-2 focus:ring-[#2563EB]/10 text-[#0F172A] placeholder:text-[#64748B] focus:outline-hidden focus:border-[#2563EB] text-xs font-medium"
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#2563EB]/40 bg-[#F7F8FA] p-5 text-center space-y-3">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#2563EB]">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">Add Delivery Address</p>
                    <p className="mt-0.5 text-xs text-[#334155]">
                      Save your address once with GPS pin for fast courier dispatch.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAddress(null);
                        setFormInitialAction('gps');
                        setShowAddressForm(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#DBEAFE] border border-[#2563EB]/25 px-3.5 py-2 text-xs font-bold text-[#2563EB] hover:bg-[#DBEAFE] transition-colors cursor-pointer"
                    >
                      <Crosshair className="h-3.5 w-3.5" />
                      Use Current Location
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAddress(null);
                        setFormInitialAction('map');
                        setShowAddressForm(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E5E7EB] px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:border-[#2563EB]/40 transition-colors cursor-pointer"
                    >
                      <MapIcon className="h-3.5 w-3.5 text-[#2563EB]" />
                      Select on Map
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAddress(null);
                        setFormInitialAction(null);
                        setShowAddressForm(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Address Manually
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Payment Method Radio Card */}
            <div className="bg-white border border-[#E5E7EB] rounded-2xl shadow-botanical p-5 space-y-3.5">
              <h2 className="text-base font-bold text-[#0F172A] pb-3 border-b border-[#F1F5F9]">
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
                          ? 'bg-[#EFF6FF] border-[1.5px] border-[#2563EB]'
                          : 'bg-white border-[#E5E7EB] hover:border-[#2563EB]/40'
                      }`}
                    >
                      <span
                        className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          active ? 'border-[#2563EB]' : 'border-[#CBD5E1]'
                        }`}
                      >
                        {active && <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />}
                      </span>

                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          active ? 'bg-[#2563EB] text-white' : 'bg-[#F7F8FA] text-[#334155]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-[#0F172A]">{opt.title}</span>
                          {opt.badge && (
                            <span className="px-2 py-0.5 rounded-full bg-[#C4F82A] text-[#0F172A] text-[10px] font-bold">
                              {opt.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#334155] mt-0.5 leading-snug">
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
            <div className="p-5 border border-[#E5E7EB] bg-white rounded-2xl shadow-botanical space-y-4 sticky top-24">
              <div>
                <h3 className="text-base font-bold text-[#0F172A] mb-3 pb-3 border-b border-[#E5E7EB]">
                  Order Summary ({items.reduce((s, i) => s + i.quantity, 0)} Items)
                </h3>

                <div className="space-y-3 max-h-64 overflow-y-auto pr-1 divide-y divide-[#F1F5F9]">
                  {items.map(({ product, quantity }) => (
                    <div key={product.id} className="pt-3 first:pt-0 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl border border-[#E5E7EB] bg-[#F1F5F9] flex items-center justify-center font-bold text-[10px] text-[#334155] shrink-0 overflow-hidden">
                          {product.thumbnail ? (
                            <img
                              src={product.thumbnail}
                              alt={product.name}
                              width={64}
                              height={64}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            `x${quantity}`
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="font-semibold text-[#0F172A] text-xs truncate block">
                            {product.name}
                          </span>
                          <span className="text-[11px] font-mono text-[#334155] tabular-nums">
                            {quantity} × ₹{product.price.toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono font-bold text-[#0F172A] shrink-0 text-xs tabular-nums">
                        ₹{(product.price * quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Coupon */}
              <div className="pt-3 border-t border-[#E5E7EB]">
                <CouponBox label="Promo Code" />
              </div>

              {/* Totals */}
              <div className="pt-3 border-t border-[#E5E7EB] space-y-2 text-xs text-[#334155]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="font-mono font-bold text-[#0F172A] tabular-nums">₹{subtotal.toLocaleString('en-IN')}</span>
                </div>
                {appliedCoupon && (
                  <div className="flex justify-between text-[#2563EB] font-semibold">
                    <span>Coupon ({appliedCoupon.code})</span>
                    <span className="font-mono tabular-nums">-₹{discount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between items-center">
                  <span>Delivery</span>
                  {shipping === 0 ? (
                    <span className="font-bold text-[#065F46]">Free</span>
                  ) : (
                    <span className="font-mono font-bold text-[#0F172A] tabular-nums">₹{shipping}</span>
                  )}
                </div>
                <div className="pt-3 flex justify-between items-baseline text-base font-bold text-[#0F172A] border-t border-[#E5E7EB]">
                  <span>Total</span>
                  <span className="text-lg font-mono text-[#0F172A] tabular-nums">₹{total.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {upiConfigIssue && !error && (
                <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl text-xs font-semibold text-[#92400E] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {upiConfigIssue === 'missing'
                      ? 'UPI payments are not configured yet (MERCHANT_UPI_VPA is missing in server environment variables).'
                      : 'UPI payments are unavailable because MERCHANT_UPI_VPA has an invalid format (expected name@handle).'}
                  </span>
                </div>
              )}

              {error && (
                <div className="p-3 bg-[#FEF2F2] border border-[#F8C9C9] rounded-xl text-xs font-bold text-[#DC2626] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 text-sm font-bold text-white bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed transition-[background-color,transform] duration-150 rounded-xl flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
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

              <div className="p-3 bg-[#EFF6FF] border border-[#E5E7EB] rounded-xl text-[11px] text-[#0F172A] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <p>
                  Prices and stock are verified server-side before locking your exact UPI amount.
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>

      <AddressSelectorModal
        isOpen={showAddressSelector}
        onClose={() => setShowAddressSelector(false)}
        addresses={savedAddresses}
        selectedId={selectedAddress?.id}
        onSelect={(addr) => {
          setSelectedAddress(addr);
          setError(null);
        }}
        onAddNew={() => {
          setShowAddressSelector(false);
          setEditingAddress(null);
          setFormInitialAction(null);
          setShowAddressForm(true);
        }}
        onEdit={(addr) => {
          setShowAddressSelector(false);
          setEditingAddress(addr);
          setFormInitialAction(null);
          setShowAddressForm(true);
        }}
      />

      <AddressFormModal
        isOpen={showAddressForm}
        onClose={() => {
          setShowAddressForm(false);
          setEditingAddress(null);
          setFormInitialAction(null);
        }}
        onSaved={handleAddressSaved}
        editingAddress={editingAddress}
        defaultUserName={userProfile?.name || currentUser?.displayName || ''}
        defaultUserPhone={userProfile?.phone || ''}
        forceDefault={!editingAddress && savedAddresses.length === 0}
        initialAction={formInitialAction}
      />
    </div>
  );
};
