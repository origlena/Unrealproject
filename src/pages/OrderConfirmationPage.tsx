import React, { useEffect, useState } from 'react';
import { Order } from '../types';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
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

  // Find if there are project kits in this order
  const getLabTarget = (item: Order['items'][number]) =>
    item.linkedProjectSlug || item.projectId || item.productSlug || item.productId;
  const primaryKit = order.items.find(
    (item) => item.linkedProjectSlug || item.projectId || item.productSlug || item.productName.toLowerCase().includes('kit')
  );
  const isVerified = order.paymentStatus === 'verified' || order.paymentStatus === 'paid';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-8 print:p-0">
      {/* Success Hero Header */}
      <div className="text-center space-y-3">
        <div
          className={`inline-flex items-center justify-center w-16 h-16 rounded-full mb-2 shadow-xs ring-8 ${
            isVerified
              ? 'bg-[#E8F5EC] text-[#0B5D2A] ring-[#E8F5EC]/70 animate-check-scale'
              : 'bg-[#FEF3C7] text-[#B45309] ring-[#FEF3C7]/70'
          }`}
        >
          {isVerified ? <CheckCircle2 className="w-9 h-9" /> : <Clock className="w-9 h-9" />}
        </div>
        <div className="inline-block">
          <span className={`text-[11px] font-extrabold uppercase tracking-widest px-3 py-1 rounded-full ${
            isVerified ? 'text-emerald-800 bg-emerald-100' : 'text-amber-800 bg-amber-100'
          }`}>
            {isVerified ? 'Order & Payment Confirmed' : 'Order Placed (Payment Verification Pending)'}
          </span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-stone-900 tracking-tight">
          {isVerified ? 'Thank you! Your order & payment are confirmed.' : 'Thank you! Your order has been placed.'}
        </h1>
        <div className="text-xs sm:text-sm text-stone-600 max-w-xl mx-auto flex flex-wrap items-center justify-center gap-1.5">
          <span>We have received your order</span>
          <span className="font-mono font-bold text-stone-900 bg-stone-100 px-2 py-0.5 rounded border border-stone-200 select-all">
            {order.id}
          </span>
          <button
            type="button"
            onClick={() => handleCopyOrderId(order.id)}
            className="p-1 rounded text-stone-400 hover:text-stone-800 hover:bg-stone-100 transition-colors cursor-pointer"
            title="Copy Order ID"
          >
            {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-600 inline" /> : <Copy className="w-3.5 h-3.5 inline" />}
          </button>
          <span>. A confirmation notification has been recorded for</span>
          <span className="font-semibold text-stone-900">{order.userEmail || order.shippingAddress.email}</span>.
        </div>
      </div>

      {/* DIGITAL LAB UNLOCK CALLOUT (ONLY WHEN VERIFIED) */}
      {primaryKit && isVerified && (
        <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-stone-900 text-white rounded-xl p-6 sm:p-8 shadow-lg border border-emerald-700 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 print:hidden">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold uppercase tracking-widest border border-emerald-400/30">
              <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
              Digital Lab Unlocked
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white">
              Start Building Now with Interactive Guide
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
              Your hardware kit purchase has unlocked the complete step-by-step assembly lab, circuit schematics, source code, and troubleshooting viva for <strong className="text-white">{primaryKit.productName}</strong>.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate(`/learn/${getLabTarget(primaryKit)}`)}
            className="px-6 py-3.5 bg-white text-emerald-950 hover:bg-emerald-50 rounded-xl font-extrabold text-xs sm:text-sm transition-all shadow-md flex items-center gap-2 shrink-0 cursor-pointer group"
          >
            <GraduationCap className="w-4 h-4 text-emerald-700 group-hover:scale-110 transition-transform" />
            <span>OPEN INTERACTIVE LAB GUIDE</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* PENDING PAYMENT CALLOUT */}
      {!isVerified && (
        <div className="bg-[#FEF3C7]/60 border border-[#FDE68A] text-[#78350F] rounded-2xl p-6 sm:p-8 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6 print:hidden">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10px] font-extrabold uppercase tracking-widest border border-[#FDE68A]">
              <BookOpen className="w-3.5 h-3.5 text-[#B45309]" />
              {primaryKit ? 'Digital Lab Locked Until Payment Completes' : 'Payment Verification Pending'}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[#78350F]">
              Complete UPI Payment to Confirm Your Order
            </h2>
            <p className="text-xs sm:text-sm text-[#92400E] leading-relaxed">
              As soon as your exact-paise UPI transfer for Order <span className="font-mono font-bold text-[#78350F]">{order.id}</span> is verified, dispatch confirmation and your interactive Digital Lab will unlock automatically.
            </p>
            {payError && (
              <p className="text-xs font-semibold text-[#DC2626] flex items-center gap-1.5 pt-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{payError}</span>
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={initiatingPay}
            onClick={() => void handleCompleteUpiPayment()}
            className="px-5 py-3 bg-[#0B5D2A] hover:bg-[#07421D] active:scale-[0.97] disabled:opacity-60 text-white rounded-xl font-bold text-xs transition-[background-color,transform] duration-150 shrink-0 flex items-center gap-2 cursor-pointer shadow-xs"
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
      <div className="bg-white border border-stone-200 rounded-xl shadow-xs overflow-hidden">
        {/* Meta Bar */}
        <div className="p-6 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-stone-500 block">
              Order Reference
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm sm:text-base font-black text-stone-900 select-all">
                {order.id}
              </span>
              <button
                type="button"
                onClick={() => handleCopyOrderId(order.id)}
                className="p-1 rounded text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 transition-colors cursor-pointer print:hidden"
                title="Copy Order ID"
              >
                {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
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
              className="p-2 rounded-xl text-stone-600 hover:text-stone-900 hover:bg-stone-200/60 transition-colors cursor-pointer print:hidden"
              title="Print Receipt"
            >
              <Printer className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Info Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-stone-200 p-6 text-xs">
          <div className="space-y-1.5 sm:pr-4 pb-4 sm:pb-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-stone-500" /> Placed On
            </span>
            <p className="font-bold text-stone-900">{orderDate}</p>
            <p className="text-stone-500 text-[11px]">Payment: {order.paymentStatus.toUpperCase()}</p>
          </div>

          <div className="space-y-1.5 sm:px-4 py-4 sm:py-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1">
              <Truck className="w-3.5 h-3.5 text-stone-500" /> Estimated Delivery
            </span>
            <p className="font-bold text-emerald-800">{estimatedDelivery}</p>
            <p className="text-stone-500 text-[11px]">Express Courier Dispatch</p>
          </div>

          <div className="space-y-1.5 sm:pl-4 pt-4 sm:pt-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-stone-500" /> Shipping To
            </span>
            <p className="font-bold text-stone-900">{order.shippingAddress.fullName}</p>
            <p className="text-stone-600 text-[11px] line-clamp-2">
              {order.shippingAddress.addressLine1}, {order.shippingAddress.city}, {order.shippingAddress.state} - {order.shippingAddress.postalCode}
            </p>
          </div>
        </div>

        {/* Itemized Products */}
        <div className="p-6 border-t border-stone-200 space-y-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-stone-600">
            Ordered Hardware Items ({order.items.length})
          </h3>

          <div className="divide-y divide-stone-100">
            {order.items.map((item, index) => (
              <div key={index} className="py-4 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-14 h-14 rounded-xl bg-stone-100 overflow-hidden border border-stone-200 shrink-0">
                    {item.thumbnail ? (
                      <img
                        src={item.thumbnail}
                        alt={item.productName}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-stone-900 text-emerald-400 text-xs font-bold">
                        KIT
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-stone-900 truncate">
                      {item.productName}
                    </h4>
                    <p className="text-xs text-stone-500">
                      Qty: <span className="font-bold text-stone-700">{item.quantity}</span> × ₹{item.price.toLocaleString('en-IN')}
                    </p>
                    {(item.linkedProjectSlug || item.projectId || item.productSlug) && (
                      <button
                        type="button"
                        onClick={() => navigate(`/learn/${getLabTarget(item)}`)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 mt-1 cursor-pointer"
                      >
                        <span>Open Lab Guide</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-sm font-extrabold text-stone-900">
                    ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Order Totals */}
        <div className="p-6 bg-stone-50 border-t border-stone-200 space-y-2 text-xs">
          <div className="flex justify-between text-stone-600">
            <span>Hardware Subtotal</span>
            <span className="font-bold text-stone-900">₹{order.subtotal.toLocaleString('en-IN')}</span>
          </div>

          {order.discount > 0 && (
            <div className="flex justify-between text-emerald-700 font-bold">
              <span>Coupon Discount</span>
              <span>-₹{order.discount.toLocaleString('en-IN')}</span>
            </div>
          )}

          <div className="flex justify-between text-stone-600">
            <span>Express Shipping</span>
            <span className="font-bold text-stone-900">
              {order.shipping === 0 ? 'FREE' : `₹${order.shipping}`}
            </span>
          </div>

          <div className="pt-3 border-t border-stone-200 flex justify-between items-baseline">
            <span className="text-sm font-bold text-stone-900">Total Paid</span>
            <span className="text-xl font-black text-stone-900">
              ₹{order.total.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* Action Footer Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-4 print:hidden">
        <button
          type="button"
          onClick={() => navigate('/projects')}
          className="px-5 py-2.5 border border-stone-200 hover:bg-stone-50 text-stone-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
        >
          Explore More Projects
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(`/track-order/${order.id}`)}
            className="px-5 py-2.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Truck className="w-4 h-4 text-emerald-400" />
            <span>Track Delivery Status</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/account/orders')}
            className="px-5 py-2.5 bg-[#0B5D2A] hover:bg-[#07421D] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
          >
            View Order History
          </button>
        </div>
      </div>
    </div>
  );
};
