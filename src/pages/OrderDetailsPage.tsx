import React, { useEffect, useState } from 'react';
import { Order } from '../types';
import { orderService } from '../services/orderService';
import { paymentService } from '../services/paymentService';
import { BRAND, getWhatsAppHref, hasActiveGstInvoice } from '../config/brand';
import { getOrderItemDigitalLabSlug } from '../utils/orderLab';
import { EmptyState } from '../components/common/EmptyState';
import { Logo } from '../components/common/Logo';
import {
  ArrowLeft,
  Printer,
  Truck,
  GraduationCap,
  Copy,
  Check,
  CheckCircle2,
  Circle,
  MessageCircle,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface OrderDetailsPageProps {
  orderId: string;
  navigate: (path: string) => void;
}

export const OrderDetailsPage: React.FC<OrderDetailsPageProps> = ({ orderId, navigate }) => {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [retryingPay, setRetryingPay] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => {
    const fetchOrder = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await orderService.getOrderById(orderId);
        setOrder(data);
      } catch (err) {
        console.error('Error fetching order invoice:', err);
        setError('Failed to load order details.');
      } finally {
        setLoading(false);
      }
    };

    if (orderId) {
      void fetchOrder();
    }
  }, [orderId]);

  const handleCopyOrderId = (id: string) => {
    void navigator.clipboard.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleCompletePayment = async () => {
    if (!order) return;
    try {
      setPayError(null);
      setRetryingPay(true);
      const session = await paymentService.initiateUpiPayment(order.id);
      navigate(`/pay/${session.sessionId}`);
    } catch (err: any) {
      setPayError(err?.message || 'Unable to initiate UPI session.');
    } finally {
      setRetryingPay(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-[#F5F7F6] min-h-screen py-10 px-4">
        <div className="max-w-4xl mx-auto space-y-5 animate-pulse">
          <div className="h-5 w-32 bg-[#EDF1EE] rounded-lg" />
          <div className="h-72 bg-white rounded-2xl border border-[#E2E8E4]" />
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="bg-[#F5F7F6] min-h-screen py-16 px-4">
        <div className="max-w-3xl mx-auto">
          <EmptyState
            title="Order Not Found"
            description={error || "We couldn't retrieve this order record."}
            actionText="Back to Orders"
            onAction={() => navigate('/account?tab=orders')}
          />
        </div>
      </div>
    );
  }

  const orderDate = new Date(order.createdAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const isPaid = order.paymentStatus === 'verified' || order.paymentStatus === 'paid';
  const isPacked = isPaid && ['processing', 'packed', 'shipped', 'delivered'].includes(order.orderStatus);
  const isShipped = ['shipped', 'delivered'].includes(order.orderStatus);
  const isDelivered = order.orderStatus === 'delivered';

  const timelineSteps = [
    {
      label: 'Order Placed',
      done: true,
      time: new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    },
    {
      label: 'Payment Verified',
      done: isPaid,
      time: order.paymentVerifiedAt
        ? new Date(order.paymentVerifiedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
        : isPaid
        ? 'Verified'
        : 'Pending',
    },
    {
      label: 'Packed',
      done: isPacked,
      time: isPacked ? 'Ready for courier' : 'Upcoming',
    },
    {
      label: 'Shipped',
      done: isShipped,
      time: order.trackingNumber ? `AWB: ${order.trackingNumber}` : isShipped ? 'In transit' : 'Upcoming',
    },
    {
      label: 'Delivered',
      done: isDelivered,
      time: isDelivered ? 'Completed' : 'Upcoming',
    },
  ];

  const displayRef = (order as Order & { orderNumber?: string }).orderNumber || order.id;
  const whatsappHelp = getWhatsAppHref(`Hi CraftoLearn! I need help with Order ${displayRef}.`);

  const statusBadge = isDelivered
    ? { label: 'Delivered', className: 'bg-[#E8F5EC] text-[#0B5D2A]' }
    : isShipped
    ? { label: 'Shipped', className: 'bg-[#DBEAFE] text-[#1D4ED8]' }
    : order.orderStatus === 'cancelled'
    ? { label: 'Cancelled', className: 'bg-[#FEE2E2] text-[#DC2626]' }
    : { label: 'Processing', className: 'bg-[#FEF3C7] text-[#B45309]' };

  return (
    <div className="bg-[#F5F7F6] min-h-screen py-6 sm:py-10 px-4 sm:px-6 print:bg-white print:p-0">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={() => navigate('/account?tab=orders')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5A655E] hover:text-[#0B5D2A] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to My Orders
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-4 bg-[#0B5D2A] hover:bg-[#07421D] text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Receipt</span>
          </button>
        </div>

        {/* Vertical #0B5D2A Order Timeline (Screen only) */}
        <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 sm:p-6 space-y-4 print:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="w-1 h-5 rounded-full bg-[#0B5D2A]" />
              <h2 className="text-base font-extrabold text-[#111814]">Order Progress</h2>
            </div>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusBadge.className}`}>
              {statusBadge.label}
            </span>
          </div>

          <ol className="relative space-y-0 pl-1">
            {timelineSteps.map((step, idx) => {
              const isLast = idx === timelineSteps.length - 1;
              return (
                <li key={step.label} className="relative flex gap-3.5 pb-5 last:pb-0">
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[11px] top-6 bottom-0 w-0.5 ${
                        step.done ? 'bg-[#0B5D2A]' : 'bg-[#E2E8E4]'
                      }`}
                    />
                  )}
                  <div className="relative z-10 shrink-0 mt-0.5">
                    {step.done ? (
                      <CheckCircle2 className="w-6 h-6 text-[#0B5D2A] fill-[#E8F5EC]" />
                    ) : (
                      <Circle className="w-6 h-6 text-[#CBD5CF] fill-white" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                    <span className={`text-sm font-bold ${step.done ? 'text-[#111814]' : 'text-[#8A948E]'}`}>
                      {step.label}
                    </span>
                    <span className="text-[11px] font-medium text-[#5A655E] shrink-0">
                      {step.time}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>

          {/* Bottom Dual Soft-Mint Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate(`/track-order/${displayRef}`)}
              className="h-11 px-4 rounded-xl bg-[#E8F5EC] hover:bg-[#D5EEDD] text-[#0B5D2A] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Truck className="w-4 h-4" />
              <span>Track Order</span>
            </button>
            {whatsappHelp ? (
              <a
                href={whatsappHelp}
                target="_blank"
                rel="noopener noreferrer"
                className="h-11 px-4 rounded-xl bg-[#E8F5EC] hover:bg-[#D5EEDD] text-[#0B5D2A] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Need Help?</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="h-11 px-4 rounded-xl bg-[#E8F5EC] hover:bg-[#D5EEDD] text-[#0B5D2A] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Need Help?</span>
              </button>
            )}
          </div>
        </div>

        {/* Printable Receipt Container */}
        <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 sm:p-8 space-y-6 print:border-none print:shadow-none print:p-0">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-5 border-b border-[#E2E8E4]">
            <div className="space-y-1.5">
              <div className="flex items-center gap-3">
                <Logo variant="full" size="sm" preferPng />
                <span className="text-[10px] font-bold text-[#0B5D2A] bg-[#E8F5EC] px-2 py-0.5 rounded-full">
                  By Origlena Labs
                </span>
              </div>
              <p className="text-xs font-semibold text-[#111814]">{BRAND.legalName}</p>
              <p className="text-[11px] text-[#5A655E]">
                {BRAND.address}
                {hasActiveGstInvoice() ? ` · GSTIN: ${BRAND.gstin}` : ''}
              </p>
              <p className="text-[11px] text-[#8A948E]">
                www.craftolearn.in · {BRAND.supportEmail}
                {BRAND.whatsappNumber ? ` · ${BRAND.whatsappNumber}` : ''}
              </p>
            </div>

            <div className="sm:text-right space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A655E] block">
                {hasActiveGstInvoice() ? 'Tax Invoice' : 'Bill of Supply'}
              </span>
              <div className="flex items-center sm:justify-end gap-1.5">
                <span className="font-mono text-xs sm:text-sm font-bold text-[#111814] select-all">
                  {displayRef}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyOrderId(displayRef)}
                  className="p-1 rounded text-[#8A948E] hover:text-[#0B5D2A] hover:bg-[#F5F7F6] cursor-pointer print:hidden"
                  title="Copy Order ID"
                >
                  {copiedId ? <Check className="w-3.5 h-3.5 text-[#0B5D2A]" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <span className="text-xs text-[#5A655E] block">Date: {orderDate}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#8A948E] block">
                Shipped To
              </span>
              <p className="font-bold text-sm text-[#111814]">{order.shippingAddress.fullName}</p>
              <p className="text-[#5A655E] leading-relaxed">
                {order.shippingAddress.addressLine1}
                {order.shippingAddress.addressLine2 ? `, ${order.shippingAddress.addressLine2}` : ''}
                <br />
                {order.shippingAddress.city}, {order.shippingAddress.state} – {order.shippingAddress.postalCode}
                <br />
                {order.shippingAddress.country}
              </p>
              <p className="text-[#5A655E]">
                <span className="font-semibold text-[#111814]">Phone:</span> {order.shippingAddress.phone}
                <br />
                <span className="font-semibold text-[#111814]">Email:</span> {order.userEmail || order.shippingAddress.email}
              </p>
            </div>

            <div className="space-y-2.5 bg-[#F5F7F6] p-4 rounded-xl border border-[#E2E8E4]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#5A655E] block">
                Payment Summary
              </span>
              <div className="flex items-center justify-between">
                <span className="text-[#5A655E]">Payment Status</span>
                <span
                  className={`font-bold text-[11px] px-2.5 py-0.5 rounded-full ${
                    isPaid
                      ? 'bg-[#E8F5EC] text-[#0B5D2A]'
                      : order.paymentStatus === 'verification_pending'
                      ? 'bg-[#FEF3C7] text-[#B45309]'
                      : order.paymentStatus === 'rejected'
                      ? 'bg-[#FEE2E2] text-[#DC2626]'
                      : 'bg-white text-[#5A655E] border border-[#E2E8E4]'
                  }`}
                >
                  {order.paymentStatus === 'verification_pending'
                    ? 'Manual Review'
                    : isPaid
                    ? 'Paid & Verified'
                    : order.paymentStatus === 'rejected'
                    ? 'Rejected'
                    : 'Pending'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#5A655E]">Method</span>
                <span className="font-bold text-[#111814]">UPI Instant Verify</span>
              </div>
              {order.trackingNumber && (
                <div className="flex items-center justify-between">
                  <span className="text-[#5A655E]">AWB Tracking</span>
                  <span className="font-mono font-bold text-[#111814]">{order.trackingNumber}</span>
                </div>
              )}

              {!isPaid && order.paymentStatus !== 'refunded' && (
                <div className="pt-2 border-t border-[#E2E8E4] space-y-2 print:hidden">
                  {payError && (
                    <p className="text-[11px] font-semibold text-[#DC2626] flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {payError}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={retryingPay}
                    onClick={() => void handleCompletePayment()}
                    className="w-full h-9 bg-[#0B5D2A] hover:bg-[#07421D] text-white rounded-xl font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {retryingPay && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Complete UPI Payment</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8E4] text-[#5A655E] uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-2">Item</th>
                  <th className="py-3 px-2 text-center">Qty</th>
                  <th className="py-3 px-2 text-right">Price</th>
                  <th className="py-3 px-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1EE]">
                {order.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-3 px-2">
                      <div className="font-bold text-[#111814] text-sm">{item.productName}</div>
                      {(() => {
                        const labSlug = getOrderItemDigitalLabSlug(item);
                        if (labSlug) {
                          return (
                            <div className="mt-1 print:hidden">
                              {isPaid ? (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/learn/${labSlug}`)}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B5D2A] hover:underline cursor-pointer"
                                >
                                  <GraduationCap className="w-3.5 h-3.5" />
                                  <span>Open Digital Lab</span>
                                </button>
                              ) : (
                                <span className="text-[11px] text-[#8A948E]">
                                  Digital Lab unlocks upon payment verification
                                </span>
                              )}
                            </div>
                          );
                        }
                        return (
                          <span className="inline-flex items-center px-2 py-0.5 mt-1 rounded-full bg-[#F6F7F6] border border-[#EAECEB] text-[10px] font-bold text-[#5A655E] print:hidden">
                            Spare Part
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-2 text-center font-bold text-[#111814]">{item.quantity}</td>
                    <td className="py-3 px-2 text-right text-[#5A655E] tabular-nums">₹{item.price.toLocaleString('en-IN')}</td>
                    <td className="py-3 px-2 text-right font-extrabold text-[#111814] tabular-nums">
                      ₹{(item.price * item.quantity).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-4 border-t border-[#E2E8E4] flex justify-end">
            <div className="w-full sm:w-72 space-y-2 text-xs">
              <div className="flex justify-between text-[#5A655E]">
                <span>Subtotal</span>
                <span className="font-bold text-[#111814] tabular-nums">₹{order.subtotal.toLocaleString('en-IN')}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-[#0B5D2A] font-bold">
                  <span>Discount</span>
                  <span className="tabular-nums">-₹{order.discount.toLocaleString('en-IN')}</span>
                </div>
              )}
              <div className="flex justify-between text-[#5A655E]">
                <span>Delivery</span>
                <span className={`font-bold ${order.shipping === 0 ? 'text-[#0B5D2A]' : 'text-[#111814]'}`}>
                  {order.shipping === 0 ? 'Free' : `₹${order.shipping}`}
                </span>
              </div>
              <div className="pt-3 border-t border-[#E2E8E4] flex justify-between text-base font-extrabold text-[#111814]">
                <span>Total</span>
                <span className="text-[#0B5D2A] tabular-nums">₹{order.total.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-[#EDF1EE] text-center text-[11px] text-[#8A948E] space-y-1">
            <p>Thank you for building with {BRAND.name} · By Origlena Labs.</p>
            <p>Support: {BRAND.supportEmail}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
