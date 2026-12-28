import React, { useEffect, useState } from 'react';
import { Order } from '../types';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import { getOrderItemDigitalLabSlug, getOrderDigitalLabSlugs, orderHasDigitalLab } from '../utils/orderLab';
import { trackPurchaseOnce } from '../utils/analytics';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { CheckoutStepper } from '../components/common/CheckoutStepper';
import {
  CheckCircle2,
  Clock,
  Truck,
  ArrowRight,
  GraduationCap,
  BookOpen,
  Printer,
  Calendar,
  MapPin,
  ExternalLink,
  Copy,
  Check,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface OrderConfirmationPageProps {
  orderId: string;
  navigate: (path: string) => void;
}

export const OrderConfirmationPage: React.FC<OrderConfirmationPageProps> = ({ orderId, navigate }) => {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [initiatingPay, setInitiatingPay] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await orderService.getOrderById(orderId);
        setOrder(data);
      } catch (err: any) {
        console.error('Error loading order confirmation:', err);
        setError('Unable to load order confirmation details.');
      } finally {
        setLoading(false);
      }
    };
    if (orderId) {
      fetchOrder();
    }
  }, [orderId]);

  useEffect(() => {
    if (!order || order.paymentStatus !== 'paid') return;
    trackPurchaseOnce(order);
  }, [order]);

  const handleCopyOrderId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCompleteUpiPayment = async () => {
    if (!order || initiatingPay) return;
    try {
      setPayError(null);
      setInitiatingPay(true);
      const session = await paymentService.initiateUpiPayment(order.id);
      navigate(`/pay/${session.sessionId}`);
    } catch (err: any) {
      setPayError(err?.message || 'Unable to start UPI payment session. Please try again from My Orders.');
    } finally {
      setInitiatingPay(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 space-y-6">
        <div className="h-16 w-16 skeleton-shimmer rounded-full mx-auto" />
        <div className="h-8 w-64 skeleton-shimmer rounded-lg mx-auto" />
        <div className="h-64 skeleton-shimmer rounded-2xl" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <EmptyState
          title="Order Not Found"
          description={error || "We couldn't retrieve the details for this order."}
          actionText="View My Orders"
          onAction={() => navigate('/account/orders')}
        />
      </div>
    );
  }

  const orderDate = new Date(order.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const estimatedDelivery = new Date(new Date(order.createdAt).getTime() + 4 * 24 * 60 * 60 * 1000).toLocaleDateString(
    'en-IN',
    {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }
  );

  // Strict kit-only Digital Lab unlock check
  const unlockedLabSlugs = getOrderDigitalLabSlugs(order);
  const hasDigitalLab = orderHasDigitalLab(order) && unlockedLabSlugs.length > 0;
  const primaryKitItem = order.items.find((item) => Boolean(getOrderItemDigitalLabSlug(item))) || null;
  const primaryLabSlug = primaryKitItem ? getOrderItemDigitalLabSlug(primaryKitItem) : null;
  const isVerified = order.paymentStatus === 'verified' || order.paymentStatus === 'paid';

  return (
    <div className="bg-[#F7FAF6] min-h-screen">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-7 print:p-0">
        <div className="print:hidden">
          <CheckoutStepper currentStep={isVerified ? 3 : 2} />
        </div>

        {/* Success Hero Header */}
        <div className="text-center space-y-3">
          <div
            className={`inline-flex items-center justify-center w-16 h-16 rounded-full mb-2 shadow-xs ring-8 ${
              isVerified
                ? 'bg-[#E3F4E0] text-[#0D5C23] ring-[#E3F4E0]/70 animate-check-scale'
                : 'bg-[#FEF3C7] text-[#B45309] ring-[#FEF3C7]/70'
            }`}
          >
            {isVerified ? <CheckCircle2 className="w-9 h-9" /> : <Clock className="w-9 h-9" />}
          </div>
          <div className="inline-block">
            <span className={`text-[11px] font-extrabold uppercase tracking-widest px-3 py-1 rounded-full ${
              isVerified ? 'text-[#15803D] bg-[#E2F7D6]' : 'text-[#B45309] bg-[#FEF3C7]'
            }`}>
              {isVerified ? 'Order & Payment Confirmed' : 'Order Placed (Payment Verification Pending)'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#111C15] tracking-tight">
            {isVerified ? 'Thank you! Your order & payment are confirmed.' : 'Thank you! Your order has been placed.'}
          </h1>
          <div className="text-xs sm:text-sm text-[#5B6B60] max-w-xl mx-auto flex flex-wrap items-center justify-center gap-1.5">
            <span>We have received your order</span>
            <span className="font-mono font-bold text-[#111C15] bg-white px-2 py-0.5 rounded-lg border border-[#E1EAE1] select-all">
              {order.id}
            </span>
            <button
              type="button"
              onClick={() => handleCopyOrderId(order.id)}
              className="p-1 rounded-lg text-[#8A998E] hover:text-[#111C15] hover:bg-white transition-colors cursor-pointer"
              title="Copy Order ID"
            >
              {copiedId ? <Check className="w-3.5 h-3.5 text-[#0D5C23] inline" /> : <Copy className="w-3.5 h-3.5 inline" />}
            </button>
            <span>. A confirmation notification has been recorded for</span>
            <span className="font-semibold text-[#111C15]">{order.userEmail || order.shippingAddress.email}</span>.
          </div>
        </div>

        {/* DIGITAL LAB UNLOCK CALLOUT (ONLY FOR PAID KIT ORDERS WITH VALID LAB SLUG) */}
        {hasDigitalLab && primaryLabSlug && primaryKitItem && isVerified && (
          <div className="hero-botanical-gradient text-white rounded-2xl p-6 sm:p-8 shadow-botanical flex flex-col md:flex-row items-start md:items-center justify-between gap-6 print:hidden">
            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#8EE23E] text-[#0D3B18] text-[10px] font-extrabold uppercase tracking-widest">
                <BookOpen className="w-3.5 h-3.5" />
                Project Guide Unlocked
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                Start Building Now with Your 5-Step Guide
              </h2>
              <p className="text-xs sm:text-sm text-[#E3F4E0] leading-relaxed">
                Your hardware kit purchase has unlocked the complete 5-step guide — Intro, Component Checklist, Code, Diagram, and Certificate Submission — for <strong className="text-white">{primaryKitItem.productName}</strong>.
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate(`/learn/${primaryLabSlug}`)}
              className="px-6 py-3.5 bg-[#A8F04B] hover:bg-[#98E43C] text-[#0D3B18] rounded-xl font-extrabold text-xs sm:text-sm transition-colors shadow-xs flex items-center gap-2 shrink-0 cursor-pointer group"
            >
              <GraduationCap className="w-4 h-4 text-[#0D3B18] group-hover:scale-110 transition-transform" />
              <span>Open Project Guide</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* SPARE PARTS ONLY CONFIRMED CARD */}
        {!hasDigitalLab && isVerified && (
          <div className="bg-white border border-[#E1EAE1] rounded-2xl shadow-botanical p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 print:hidden">
            <div className="space-y-1.5 max-w-xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E3F4E0] text-[#0D5C23] text-[10px] font-extrabold uppercase tracking-widest">
                <Truck className="w-3.5 h-3.5" />
                Spare Parts Order
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#111C15]">
                Components Confirmed · Bench-Testing &amp; Packing
              </h2>
              <p className="text-xs sm:text-sm text-[#5B6B60] leading-relaxed">
                Your components are verified and queued for bench-testing, ESD-safe packing, and dispatch. We&apos;ll notify you the moment tracking details are ready.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate(`/track-order/${order.id}`)}
                className="px-5 py-2.5 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                Track Order
              </button>
              <button
                type="button"
                onClick={() => navigate('/parts')}
                className="px-5 py-2.5 border border-[#E1EAE1] hover:bg-[#EEF6EC] text-[#111C15] rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        )}

        {/* PENDING PAYMENT CALLOUT */}
        {!isVerified && (
          <div className="bg-[#FEF3C7]/80 border border-[#FDE68A] text-[#78350F] rounded-2xl p-6 sm:p-8 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6 print:hidden">
            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10px] font-extrabold uppercase tracking-widest border border-[#FDE68A]">
                <BookOpen className="w-3.5 h-3.5 text-[#B45309]" />
                {hasDigitalLab ? 'Project Guide Locked Until Payment Completes' : 'Payment Verification Pending'}
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#78350F]">
                Complete UPI Payment to Confirm Your Order
              </h2>
              <p className="text-xs sm:text-sm text-[#92400E] leading-relaxed">
                {hasDigitalLab
                  ? <>As soon as your exact-paise UPI transfer for Order <span className="font-mono font-bold text-[#78350F]">{order.id}</span> is verified, dispatch confirmation and your 5-step Project Guide will unlock automatically.</>
                  : <>As soon as your exact-paise UPI transfer for Order <span className="font-mono font-bold text-[#78350F]">{order.id}</span> is verified, your components will move directly to bench-testing &amp; dispatch.</>}
              </p>
              {payError && (
                <p className="text-xs font-semibold text-[#C81E1E] flex items-center gap-1.5 pt-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{payError}</span>
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={initiatingPay}
              onClick={() => void handleCompleteUpiPayment()}
              className="px-5 py-3 bg-[#0D5C23] hover:bg-[#084218] active:scale-[0.97] disabled:opacity-60 text-white rounded-xl font-bold text-xs transition-[background-color,transform] duration-150 shrink-0 flex items-center gap-2 cursor-pointer shadow-xs"
            >
              {initiatingPay ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Opening UPI...</span>
                </>
              ) : (
                <>
                  <span>Complete UPI Payment</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        )}

        {/* Main Order Details Card */}
        <div className="bg-white border border-[#E1EAE1] rounded-2xl shadow-botanical overflow-hidden">
          {/* Meta Bar */}
          <div className="p-6 bg-[#F7FAF6] border-b border-[#E1EAE1] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#5B6B60] block">
                Order Reference
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm sm:text-base font-black text-[#111C15] select-all">
                  {order.id}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyOrderId(order.id)}
                  className="p-1 rounded-lg text-[#8A998E] hover:text-[#111C15] hover:bg-[#EEF6EC] transition-colors cursor-pointer print:hidden"
                  title="Copy Order ID"
                >
                  {copiedId ? <Check className="w-3.5 h-3.5 text-[#0D5C23]" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Badge
                variant={
                  isVerified
                    ? 'emerald'
                    : order.paymentStatus === 'rejected'
                    ? 'rose'
                    : 'amber'
                }
                size="md"
              >
                {isVerified
                  ? 'Payment Confirmed'
                  : order.paymentStatus === 'verification_pending'
                  ? 'Verification Pending'
                  : order.paymentStatus === 'rejected'
                  ? 'Payment Rejected'
                  : 'Payment Pending'}
              </Badge>
              <button
                type="button"
                onClick={handlePrint}
                className="p-2 rounded-xl text-[#5B6B60] hover:text-[#111C15] hover:bg-[#EEF6EC] transition-colors cursor-pointer print:hidden"
                title="Print Receipt"
              >
                <Printer className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#E1EAE1] p-6 text-xs">
            <div className="space-y-1.5 sm:pr-4 pb-4 sm:pb-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A998E] flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#0D5C23]" /> Placed On
              </span>
              <p className="font-bold text-[#111C15]">{orderDate}</p>
              <p className="text-[#5B6B60] text-[11px]">Payment: {order.paymentStatus.toUpperCase()}</p>
            </div>

            <div className="space-y-1.5 sm:px-4 py-4 sm:py-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A998E] flex items-center gap-1">
                <Truck className="w-3.5 h-3.5 text-[#0D5C23]" /> Estimated Delivery
              </span>
              <p className="font-bold text-[#0E6624]">{estimatedDelivery}</p>
              <p className="text-[#5B6B60] text-[11px]">Express Courier Dispatch</p>
            </div>

            <div className="space-y-1.5 sm:pl-4 pt-4 sm:pt-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A998E] flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#0D5C23]" /> Shipping To
              </span>
              <p className="font-bold text-[#111C15]">{order.shippingAddress.fullName}</p>
              <p className="text-[#5B6B60] text-[11px] line-clamp-2">
                {order.shippingAddress.addressLine1}, {order.shippingAddress.city}, {order.shippingAddress.state} - {order.shippingAddress.postalCode}
              </p>
            </div>
          </div>

          {/* Itemized Products */}
          <div className="p-6 border-t border-[#E1EAE1] space-y-4">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5B6B60]">
              Ordered Hardware Items ({order.items.length})
            </h3>

            <div className="divide-y divide-[#EEF4EE]">
              {order.items.map((item, index) => (
                <div key={index} className="py-4 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-14 h-14 rounded-xl bg-[#F5F8F4] overflow-hidden border border-[#E1EAE1] shrink-0">
                      {item.thumbnail ? (
                        <img
                          src={item.thumbnail}
                          alt={item.productName}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-[#062811] text-[#A8F04B] text-xs font-bold">
                          KIT
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[#111C15] truncate">
                        {item.productName}
                      </h4>
                      <p className="text-xs text-[#5B6B60]">
                        Qty: <span className="font-bold text-[#111C15]">{item.quantity}</span> × ₹{item.price.toLocaleString('en-IN')}
                      </p>
                      {(() => {
                        const labSlug = getOrderItemDigitalLabSlug(item);
                        if (labSlug && isVerified) {
                          return (
                            <button
                              type="button"
                              onClick={() => navigate(`/learn/${labSlug}`)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0D5C23] hover:underline mt-1 cursor-pointer"
                            >
                              <span>Open Project Guide</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          );
                        }
                        if (labSlug) {
                          return (
                            <span className="inline-flex items-center text-[11px] font-medium text-[#8A998E] mt-1">
                              Kit · Guide unlocks after payment
                            </span>
                          );
                        }
                        return (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#F7FAF6] border border-[#E1EAE1] text-[10px] font-bold text-[#5B6B60] mt-1">
                            Spare Part
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-sm font-extrabold font-mono text-[#111C15] tabular-nums">
                      ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Order Totals */}
          <div className="p-6 bg-[#F7FAF6] border-t border-[#E1EAE1] space-y-2 text-xs">
            <div className="flex justify-between text-[#5B6B60]">
              <span>Hardware Subtotal</span>
              <span className="font-bold font-mono text-[#111C15] tabular-nums">₹{order.subtotal.toLocaleString('en-IN')}</span>
            </div>

            {order.discount > 0 && (
              <div className="flex justify-between text-[#0D5C23] font-bold">
                <span>Coupon Discount</span>
                <span className="font-mono tabular-nums">-₹{order.discount.toLocaleString('en-IN')}</span>
              </div>
            )}

            <div className="flex justify-between text-[#5B6B60]">
              <span>Express Shipping</span>
              <span className={`font-bold ${order.shipping === 0 ? 'text-[#15803D]' : 'text-[#111C15]'}`}>
                {order.shipping === 0 ? 'FREE' : `₹${order.shipping}`}
              </span>
            </div>

            <div className="pt-3 border-t border-[#E1EAE1] flex justify-between items-baseline">
              <span className="text-sm font-bold text-[#111C15]">Total Paid</span>
              <span className="text-xl font-black font-mono text-[#0E6624] tabular-nums">
                ₹{order.total.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>

        {/* Action Footer Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 print:hidden">
          <button
            type="button"
            onClick={() => navigate('/kits')}
            className="px-5 py-2.5 border border-[#E1EAE1] bg-white hover:bg-[#EEF6EC] text-[#111C15] rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            Explore More Kits
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(`/track-order/${order.id}`)}
              className="px-5 py-2.5 bg-[#062811] hover:bg-[#0D4B20] text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer"
            >
              <Truck className="w-4 h-4 text-[#A8F04B]" />
              <span>Track Delivery Status</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/account/orders')}
              className="px-5 py-2.5 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              View Order History
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
