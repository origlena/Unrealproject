import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AppliedCoupon, Project, Product, ShippingAddress } from '../types';
import { projectService } from '../services/projectService';
import { productService } from '../services/productService';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import {
  loadSavedAppliedCoupon,
  saveAppliedCoupon,
  validateCouponRemote,
} from '../services/couponService';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { BRAND } from '../config/brand';
import { checkShippingServiceability, computeShippingFee } from '../utils/shipping';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { CouponBox } from '../components/common/CouponBox';
import {
  ArrowLeft,
  ShoppingBag,
  ShieldCheck,
  Truck,
  CheckCircle2,
  Clock,
  Cpu,
  Lock,
  CreditCard,
  GraduationCap,
  Plus,
  Minus,
  AlertCircle
} from 'lucide-react';

interface DirectKitOrderPageProps {
  slug: string;
  navigate: (path: string) => void;
}

type PaymentMethodType = 'upi' | 'card' | 'netbanking' | 'cod';

export const DirectKitOrderPage: React.FC<DirectKitOrderPageProps> = ({ slug, navigate }) => {
  const { currentUser, userProfile } = useAuth();
  const { showToast } = useCart();

  const [project, setProject] = useState<Project | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Address State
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

  const [orderNotes, setOrderNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('upi');

  // Coupon State (hydrated from saved coupon and verified via shared POST /api/coupons/validate)
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(() => loadSavedAppliedCoupon());
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const couponApplyLockRef = useRef(false);
  const lastCouponKeyRef = useRef<string | null>(null);
  const couponAbortRef = useRef<AbortController | null>(null);

  // Load project & product
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);
        const proj = await projectService.getProjectBySlug(slug);
        setProject(proj);

        if (proj) {
          let prod: Product | null = null;
          if (proj.productId) {
            try {
              prod = await productService.getProductById(proj.productId);
            } catch (e) {
              console.warn('Could not load connected product:', e);
            }
          }
          if (!prod) {
            try {
              const allProds = await productService.getPublishedProducts();
              prod = allProds.find(
                (p) => p.projectId === proj.id || (proj.productId && p.id === proj.productId) || p.slug === proj.slug
              ) || null;
            } catch (e) {
              console.warn('Could not load products for project kit:', e);
            }
          }
          setProduct(prod);
        }
      } catch (err: any) {
        console.error('Error loading project kit order details:', err);
        setError('Failed to load project kit details. Please try again.');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [slug]);

  // Sync profile data if user changes
  useEffect(() => {
    if (userProfile || currentUser) {
      setAddress((prev) => ({
        ...prev,
        fullName: prev.fullName || userProfile?.name || '',
        email: prev.email || currentUser?.email || '',
        phone: prev.phone || userProfile?.phone || '',
        addressLine1: prev.addressLine1 || userProfile?.shippingAddress?.addressLine1 || '',
        city: prev.city || userProfile?.shippingAddress?.city || '',
        state: prev.state || userProfile?.shippingAddress?.state || '',
        postalCode: prev.postalCode || userProfile?.shippingAddress?.postalCode || '',
      }));
    }
  }, [currentUser, userProfile]);

  // Price Calculation
  const unitPrice = product ? product.price : 1499;
  const subtotal = unitPrice * quantity;
  const discount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  const shipping = computeShippingFee(subtotal);
  const total = Math.max(0, subtotal - discount + shipping);

  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeStatus, setPincodeStatus] = useState<{ success: boolean; message: string } | null>(null);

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
                message: check.reason || 'Delivery is unavailable for this PIN code.',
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
              message: check.reason || 'Delivery is unavailable for this PIN code.',
            }
      );
    } finally {
      setPincodeLoading(false);
    }
  };

  // Silently re-validate saved coupon whenever kit subtotal/quantity changes (debounced 300ms).
  // Never resets when editing address, PIN code, or quantity.
  useEffect(() => {
    if (loading || !project || !appliedCoupon) return;
    const key = `${appliedCoupon.code}:${subtotal}:${quantity}:${product?.id || project.slug}`;
    if (lastCouponKeyRef.current === key) return;

    const timer = window.setTimeout(async () => {
      if (couponAbortRef.current) {
        couponAbortRef.current.abort();
      }
      const controller = new AbortController();
      couponAbortRef.current = controller;

      const result = await validateCouponRemote({
        code: appliedCoupon.code,
        subtotal,
        items: [
          product
            ? { productId: product.id, quantity }
            : { projectSlug: project.slug, quantity },
        ],
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      if (result.ok === true) {
        lastCouponKeyRef.current = key;
        setCouponError(null);
        setAppliedCoupon(result.data);
        saveAppliedCoupon(result.data);
      } else if (result.status >= 400 && result.status < 500) {
        const removedCode = appliedCoupon.code;
        lastCouponKeyRef.current = null;
        setAppliedCoupon(null);
        if (result.code !== 'MIN_ORDER') {
          saveAppliedCoupon(null);
        }
        setCouponError(null);
        showToast(
          result.code === 'MIN_ORDER'
            ? `${result.error} (Kept saved for eligible cart orders.)`
            : result.error || `Coupon ${removedCode} was removed because this order no longer qualifies.`,
          'warning',
          false
        );
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loading, project, product, appliedCoupon?.code, subtotal, quantity, showToast]);

  useEffect(() => {
    return () => {
      if (couponAbortRef.current) {
        couponAbortRef.current.abort();
      }
    };
  }, []);

  const handleApplyCoupon = useCallback(
    async (rawCode: string): Promise<boolean> => {
      if (couponApplyLockRef.current) return false;
      const cleanCode = String(rawCode || '').trim().toUpperCase();
      if (!cleanCode) {
        setCouponError('Please enter a coupon code.');
        return false;
      }

      couponApplyLockRef.current = true;
      setCouponLoading(true);
      setCouponError(null);

      try {
        const result = await validateCouponRemote({
          code: cleanCode,
          subtotal,
          items: [
            product
              ? { productId: product.id, quantity }
              : project
              ? { projectSlug: project.slug, quantity }
              : { quantity },
          ],
        });

        if (result.ok === true) {
          lastCouponKeyRef.current = `${result.data.code}:${subtotal}:${quantity}:${product?.id || project?.slug || ''}`;
          setAppliedCoupon(result.data);
          saveAppliedCoupon(result.data);
          setCouponError(null);
          return true;
        }

        if (result.code !== 'ABORTED') {
          setCouponError(result.error || `Invalid coupon code: ${cleanCode}`);
        }
        return false;
      } finally {
        couponApplyLockRef.current = false;
        setCouponLoading(false);
      }
    },
    [subtotal, product, project, quantity]
  );

  const handleRemoveCoupon = useCallback(() => {
    if (couponAbortRef.current) {
      couponAbortRef.current.abort();
      couponAbortRef.current = null;
    }
    lastCouponKeyRef.current = null;
    setAppliedCoupon(null);
    saveAppliedCoupon(null);
    setCouponError(null);
  }, []);

  const handleClearCouponError = useCallback(() => {
    setCouponError(null);
  }, []);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!project) {
      setError('Project kit details missing.');
      return;
    }

    if (!address.fullName.trim() || !address.email.trim() || !address.phone.trim()) {
      setError('Please provide your full name, email, and mobile phone number.');
      return;
    }

    if (!address.addressLine1.trim() || !address.city.trim() || !address.state.trim() || !address.postalCode.trim()) {
      setError('Please provide a complete delivery address with PIN code.');
      return;
    }

    if (!currentUser) {
      navigate('/login');
      return;
    }

    const pinCheck = checkShippingServiceability(address.postalCode, BRAND.shippingScope);
    if (!pinCheck.serviceable) {
      setError(pinCheck.reason || 'Delivery is not available for this PIN code.');
      return;
    }

    try {
      setSubmitting(true);

      const { order } = await orderService.createServerOrder({
        items: [
          product
            ? { productId: product.id, itemType: 'product', quantity }
            : { projectId: project.id, itemType: 'project', quantity },
        ],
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
        couponCode: appliedCoupon?.code,
        notes: orderNotes,
      });

      const orderId = order.id || order.orderNumber;
      const session = await paymentService.initiateUpiPayment(orderId);

      navigate(`/pay/${session.sessionId}`);
    } catch (err: any) {
      console.error('Direct kit checkout error:', err);
      setError(err.message || 'Failed to complete project kit order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8 animate-pulse">
        <div className="h-6 w-32 bg-stone-200 rounded-lg" />
        <div className="h-10 w-2/3 bg-stone-200 rounded-lg" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 h-96 bg-stone-100 rounded-xl" />
          <div className="lg:col-span-5 h-96 bg-stone-100 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <EmptyState
          title="Project Kit Not Found"
          description="The requested project kit is not available for direct order."
          actionText="Back to Projects"
          onAction={() => navigate('/projects')}
        />
      </div>
    );
  }

  const difficultyVariant = {
    Beginner: 'emerald',
    Intermediate: 'blue',
    Advanced: 'amber',
  }[project.difficulty || 'Beginner'] as 'emerald' | 'blue' | 'amber';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      {/* Top Breadcrumb */}
      <div>
        <button
          type="button"
          onClick={() => navigate(`/projects/${project.slug}`)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 hover:text-emerald-700 transition-colors cursor-pointer mb-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Project Overview
        </button>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                Express Direct Order
              </span>
              <Badge variant={difficultyVariant} size="sm">
                {project.difficulty}
              </Badge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
              Order Complete Project Kit: {project.title}
            </h1>
          </div>
        </div>
      </div>

      {/* INSTANT UNLOCK GUARANTEE BANNER */}
      <div className="bg-emerald-900 text-white rounded-xl p-5 sm:p-6 shadow-md border border-emerald-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#0B5D2A]/80 flex items-center justify-center text-white shrink-0">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white">
              Complete Interactive Learning Lab Access Included
            </h3>
            <p className="text-xs text-emerald-200 mt-0.5 leading-relaxed">
              Completing your UPI payment automatically unlocks the step-by-step guided build tutorial, circuit wiring schematics, firmware code, and Digital STEM Lab in your Learn Hub.
            </p>
          </div>
        </div>
        <div className="hidden lg:flex items-center gap-1.5 text-xs font-bold text-emerald-300 bg-emerald-800/60 px-3 py-1.5 rounded-lg shrink-0">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          Verified Hardware Pack
        </div>
      </div>

      <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12 items-start">
        {/* Left Column: Shipping & Payment */}
        <div className="lg:col-span-7 space-y-8">
          {/* 1. Recipient Contact Info */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-6">
            <h2 className="text-lg font-bold text-stone-900 pb-3 border-b border-stone-100 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black flex items-center justify-center">
                1
              </span>
              Contact Information
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={address.fullName}
                  onChange={(e) => handleInputChange('fullName', e.target.value)}
                  placeholder="e.g. Aditi Sharma"
                  className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 text-sm font-medium focus:bg-white focus:border-[#0B5D2A] outline-hidden transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={address.email}
                  onChange={(e) => handleInputChange('email', e.target.value)}
                  placeholder="student@example.com"
                  className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 text-sm font-medium focus:bg-white focus:border-[#0B5D2A] outline-hidden transition-all"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Mobile Phone Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={address.phone}
                  onChange={(e) => handleInputChange('phone', e.target.value)}
                  placeholder="+91 98765 43210 (For courier dispatch SMS)"
                  className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 text-sm font-medium focus:bg-white focus:border-[#0B5D2A] outline-hidden transition-all"
                />
              </div>
            </div>
          </div>

          {/* 2. Delivery Address */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-6">
            <h2 className="text-lg font-bold text-stone-900 pb-3 border-b border-stone-100 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black flex items-center justify-center">
                2
              </span>
              Shipping Destination ({BRAND.shippingScope === 'WB_ONLY' ? 'West Bengal' : 'India'})
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Street Address & House / Flat No. <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={address.addressLine1}
                  onChange={(e) => handleInputChange('addressLine1', e.target.value)}
                  placeholder="Flat 402, Sunshine Apartments, 5th Cross Road"
                  className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 text-sm font-medium focus:bg-white focus:border-[#0B5D2A] outline-hidden transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Landmark / Locality (Optional)
                </label>
                <input
                  type="text"
                  value={address.addressLine2 || ''}
                  onChange={(e) => handleInputChange('addressLine2', e.target.value)}
                  placeholder="Near City Tech Park / Metro Station"
                  className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 text-sm font-medium focus:bg-white focus:border-[#0B5D2A] outline-hidden transition-all"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    City <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={address.city}
                    onChange={(e) => handleInputChange('city', e.target.value)}
                    placeholder="Kolkata"
                    className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 text-sm font-medium focus:bg-white focus:border-[#0B5D2A] outline-hidden transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    State <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={address.state}
                    onChange={(e) => handleInputChange('state', e.target.value)}
                    placeholder="West Bengal"
                    className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 text-sm font-medium focus:bg-white focus:border-[#0B5D2A] outline-hidden transition-all"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    PIN Code <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={address.postalCode}
                      onChange={(e) => handleInputChange('postalCode', e.target.value)}
                      placeholder="700001"
                      className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 text-sm font-bold font-mono focus:bg-white focus:border-[#0B5D2A] outline-hidden transition-all"
                    />
                    {pincodeLoading && (
                      <div className="absolute right-3 top-3">
                        <Clock className="w-4 h-4 animate-spin text-emerald-600" />
                      </div>
                    )}
                  </div>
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
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  )}
                  <span>{pincodeStatus.message}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  Delivery Notes & Instructions (Optional)
                </label>
                <textarea
                  rows={2}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Special instructions for the courier delivery partner..."
                  className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-stone-900 text-sm font-medium focus:bg-white focus:border-[#0B5D2A] outline-hidden transition-all resize-none"
                />
              </div>
            </div>
          </div>

          {/* 3. Payment Method Selection */}
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-6">
            <h2 className="text-lg font-bold text-stone-900 pb-3 border-b border-stone-100 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black flex items-center justify-center">
                3
              </span>
              Payment Method
            </h2>

            <div className="space-y-4">
              {/* UPI Option */}
              <div className="p-4 rounded-xl border-2 border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-600/10 text-left flex items-start gap-3.5">
                <div className="p-2.5 rounded-lg bg-[#0B5D2A] text-white shrink-0">
                  <CreditCard className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-stone-900">Razorpay Secure Checkout</span>
                    <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full uppercase">Automated</span>
                  </div>
                  <p className="text-xs text-stone-600">
                    Pay securely via UPI, Debit/Credit Cards, Netbanking, or Wallets.
                  </p>
                  <p className="text-[11px] text-stone-500 pt-1">
                    Instant server-side verification unlocks your Digital STEM Lab immediately after payment confirmation.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Kit Overview, Price Breakdown & Confirmation */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 shadow-xs space-y-6 sticky top-6">
            <h2 className="text-lg font-bold text-stone-900 pb-3 border-b border-stone-100">
              Project Hardware Kit Summary
            </h2>

            {/* Selected Kit Preview */}
            <div className="flex gap-4 items-start">
              <div className="w-20 h-20 rounded-xl bg-stone-100 overflow-hidden border border-stone-200 shrink-0">
                {project.coverImage || project.thumbnail ? (
                  <img
                    src={project.coverImage || project.thumbnail}
                    alt={project.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-stone-900 text-emerald-400 text-xs font-bold">
                    KIT
                  </div>
                )}
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block">
                  Complete Project Kit
                </span>
                <h3 className="text-sm sm:text-base font-bold text-stone-900 truncate">
                  {project.title}
                </h3>
                <p className="text-xs text-stone-500 line-clamp-1">
                  {project.shortDescription || project.description}
                </p>
                <span className="text-sm font-extrabold text-stone-900 block pt-1">
                  ₹{unitPrice.toLocaleString('en-IN')} each
                </span>
              </div>
            </div>

            {/* Quantity Selector */}
            <div className="flex items-center justify-between pt-4 border-t border-stone-100">
              <span className="text-xs font-bold text-stone-700">Kit Quantity</span>
              <div className="flex items-center border border-stone-200 rounded-xl bg-stone-50">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={quantity <= 1}
                  className="p-2 text-stone-600 hover:text-stone-900 disabled:opacity-30 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-4 text-xs font-bold text-stone-900">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  className="p-2 text-stone-600 hover:text-stone-900 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Included Hardware Items Summary */}
            {project.requiredComponents && project.requiredComponents.length > 0 && (
              <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-2">
                <span className="text-[11px] font-bold text-stone-700 uppercase tracking-wider flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-emerald-700" /> Included In This Kit:
                </span>
                <ul className="text-xs text-stone-600 space-y-1 pl-1">
                  {project.requiredComponents.slice(0, 4).map((c, i) => (
                    <li key={i} className="flex items-center justify-between">
                      <span className="truncate pr-2">• {c.name}</span>
                      <span className="font-bold text-stone-500 shrink-0">x{c.quantity || 1}</span>
                    </li>
                  ))}
                  {project.requiredComponents.length > 4 && (
                    <li className="text-[11px] text-emerald-700 font-bold pt-1">
                      + {project.requiredComponents.length - 4} more components included in package
                    </li>
                  )}
                </ul>
              </div>
            )}

            {/* Promo / Coupon Code */}
            <div className="pt-3 pb-3 border-y border-[#E2E8E4]">
              <CouponBox
                label="Promo / Discount Code"
                appliedCoupon={appliedCoupon}
                loading={couponLoading}
                error={couponError}
                onApply={handleApplyCoupon}
                onRemove={handleRemoveCoupon}
                onClearError={handleClearCouponError}
              />
            </div>

            {/* Totals */}
            <div className="space-y-2.5 text-xs text-stone-600">
              <div className="flex justify-between">
                <span>Hardware Subtotal</span>
                <span className="font-bold text-stone-900">₹{subtotal.toLocaleString('en-IN')}</span>
              </div>

              {appliedCoupon && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Coupon Discount</span>
                  <span>-₹{discount.toLocaleString('en-IN')}</span>
                </div>
              )}

              <div className="flex justify-between items-center">
                <span>Express Courier Shipping</span>
                <span>
                  {shipping === 0 ? (
                    <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">FREE</span>
                  ) : (
                    <span className="font-bold text-stone-900">₹{shipping}</span>
                  )}
                </span>
              </div>

              <div className="pt-4 border-t border-stone-200 flex justify-between items-baseline">
                <span className="text-sm font-bold text-stone-900">Total Payable</span>
                <span className="text-2xl font-extrabold text-stone-900">
                  ₹{total.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-bold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {/* Place Order CTA */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 bg-[#0B5D2A] text-white hover:bg-[#07421D] disabled:opacity-50 font-bold text-sm rounded-xl transition-colors shadow-md flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              {submitting ? 'Generating Locked UPI QR...' : `Pay ₹${total.toLocaleString('en-IN')} via UPI →`}
            </button>

            {/* Security Badges */}
            <div className="pt-2 border-t border-stone-100 space-y-2 text-[11px] text-stone-500 font-medium">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Pre-tested genuine electronic components & microcontrollers</span>
              </div>
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>3–5 Business Days Express Delivery with Live SMS Tracking</span>
              </div>
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Secure encrypted order record with immediate digital lab access</span>
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
