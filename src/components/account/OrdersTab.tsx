import React, { useState } from 'react';
import { Order } from '../../types';
import { paymentService } from '../../services/paymentService';
import { EmptyState } from '../common/EmptyState';
import { normalizeDisplayCurrency } from '../../utils/catalog';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  CreditCard,
  FileText,
  Loader2,
  Package,
  Truck,
} from 'lucide-react';

interface OrdersTabProps {
  orders: Order[];
  loading: boolean;
  navigate: (path: string) => void;
}

type OrderFilter = 'all' | 'active' | 'delivered' | 'pending_payment';

const TIMELINE_STEPS = ['Placed', 'Paid', 'Packed', 'Shipped', 'Delivered'] as const;

export function getOrderMilestoneIndex(order: Order): number {
  const isPaid = order.paymentStatus === 'paid' || order.paymentStatus === 'verified';
  if (order.orderStatus === 'delivered') return 4;
  if (order.orderStatus === 'shipped') return 3;
  if (order.orderStatus === 'processing') return isPaid ? 2 : 0;
  if (order.orderStatus === 'confirmed' || isPaid) return 1;
  return 0;
}

export const OrdersTab: React.FC<OrdersTabProps> = ({ orders, loading, navigate }) => {
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  const handleCopyOrderId = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    void navigator.clipboard.writeText(id);
    setCopiedOrderId(id);
    setTimeout(() => setCopiedOrderId(null), 2000);
  };

  const handleCompletePayment = async (orderId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setPayError(null);
      setPayingOrderId(orderId);
      const session = await paymentService.initiateUpiPayment(orderId);
      navigate(`/pay/${session.sessionId}`);
    } catch (err: any) {
      setPayError(err?.message || 'Unable to start UPI payment session.');
    } finally {
      setPayingOrderId(null);
    }
  };

  const isOrderPendingPayment = (order: Order) => {
    if (order.orderStatus === 'cancelled') return false;
    const isPaid = order.paymentStatus === 'paid' || order.paymentStatus === 'verified';
    return !isPaid && order.paymentStatus !== 'refunded';
  };

  const isOrderActive = (order: Order) => {
    return (
      order.orderStatus !== 'delivered' &&
      order.orderStatus !== 'cancelled' &&
      !isOrderPendingPayment(order)
    );
  };

  const filteredOrders = orders.filter((order) => {
    if (filter === 'delivered') return order.orderStatus === 'delivered';
    if (filter === 'pending_payment') return isOrderPendingPayment(order);
    if (filter === 'active') return isOrderActive(order);
    return true;
  });

  const getStatusStyle = (order: Order) => {
    const isPaid = order.paymentStatus === 'paid' || order.paymentStatus === 'verified';
    const isFailed = order.paymentStatus === 'failed' || order.paymentStatus === 'rejected';
    if (order.orderStatus === 'delivered') {
      return { label: 'Delivered', className: 'bg-[#DBEAFE] text-[#2563EB]' };
    }
    if (order.orderStatus === 'shipped') {
      return { label: 'Shipped', className: 'bg-[#DBEAFE] text-[#1D4ED8]' };
    }
    if (order.orderStatus === 'cancelled') {
      return { label: 'Cancelled', className: 'bg-[#FEF2F2] text-[#DC2626]' };
    }
    if (isFailed) {
      return { label: 'Payment Rejected', className: 'bg-[#FEF2F2] text-[#DC2626]' };
    }
    if (order.paymentStatus === 'verification_pending') {
      return { label: 'Verification Pending', className: 'bg-[#FFFBEB] text-[#92400E]' };
    }
    if (!isPaid) {
      return { label: 'Pending Payment', className: 'bg-[#FFFBEB] text-[#92400E]' };
    }
    if (order.orderStatus === 'processing') {
      return { label: 'Packing Kit', className: 'bg-[#DBEAFE] text-[#2563EB]' };
    }
    return { label: 'Confirmed', className: 'bg-[#DBEAFE] text-[#2563EB]' };
  };

  const activeCount = orders.filter(isOrderActive).length;
  const deliveredCount = orders.filter((o) => o.orderStatus === 'delivered').length;
  const pendingPayCount = orders.filter(isOrderPendingPayment).length;

  const FILTER_ITEMS: Array<{ key: OrderFilter; label: string }> = [
    { key: 'all', label: `All (${orders.length})` },
    { key: 'active', label: `Active (${activeCount})` },
    { key: 'delivered', label: `Delivered (${deliveredCount})` },
    { key: 'pending_payment', label: `Pending Payment (${pendingPayCount})` },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A]">My Orders</h2>
          <p className="text-xs text-[#334155]">
            Track milestone progress, finish pending UPI payments, and open Project Guides.
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {FILTER_ITEMS.map((item) => {
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-white border border-[#E5E7EB] text-[#334155] hover:border-[#2563EB]/40 hover:text-[#0F172A]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {payError && (
        <div className="p-3 rounded-xl bg-[#FEF2F2] text-xs font-semibold text-[#DC2626] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{payError}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden">
              <div className="h-11 skeleton-shimmer border-b border-[#F1F5F9]" />
              <div className="p-4 flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-xl skeleton-shimmer shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-2/3 rounded skeleton-shimmer" />
                  <div className="h-3 w-1/3 rounded skeleton-shimmer" />
                </div>
                <div className="h-6 w-16 rounded skeleton-shimmer shrink-0" />
              </div>
              <div className="px-4 py-2.5 border-t border-[#F1F5F9] flex gap-2">
                <div className="h-8 w-20 rounded-xl skeleton-shimmer" />
                <div className="h-8 w-24 rounded-xl skeleton-shimmer" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredOrders.length > 0 ? (
        <div className="space-y-3.5">
          {filteredOrders.map((order) => {
            const isPaid = order.paymentStatus === 'paid' || order.paymentStatus === 'verified';
            const isFailed = order.paymentStatus === 'failed' || order.paymentStatus === 'rejected';
            const isPending =
              !isPaid && !isFailed && order.paymentStatus !== 'refunded' && order.orderStatus !== 'cancelled';
            const displayRef = (order as Order & { orderNumber?: string }).orderNumber || order.id;
            const currency = normalizeDisplayCurrency(order.currency);
            const statusStyle = getStatusStyle(order);
            const firstItem = order.items[0];
            const milestoneIdx = getOrderMilestoneIndex(order);
            const kitItem = order.items.find(
              (item) => item.linkedProjectSlug || item.projectId || item.productSlug
            );

            return (
              <div
                key={order.id}
                onClick={() => navigate(`/orders/${order.id}`)}
                className="bg-white border border-[#E5E7EB] hover:border-[#2563EB]/40 rounded-2xl overflow-hidden transition-colors cursor-pointer"
              >
                {/* Header */}
                <div className="px-4 py-3 bg-[#F7F8FA] border-b border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-mono font-bold text-[#0F172A] select-all truncate">
                      {displayRef.startsWith('#') ? displayRef : `#${displayRef}`}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleCopyOrderId(displayRef, e)}
                      className="p-1 rounded-md text-[#334155] hover:text-[#2563EB] hover:bg-white transition-colors cursor-pointer shrink-0"
                      title="Copy Order ID"
                      aria-label="Copy Order ID"
                    >
                      {copiedOrderId === displayRef ? (
                        <Check className="w-3.5 h-3.5 text-[#2563EB]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <span className="text-[11px] text-[#334155] hidden sm:inline">
                      ·{' '}
                      {new Date(order.createdAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>

                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${statusStyle.className}`}>
                    {statusStyle.label}
                  </span>
                </div>

                {/* Milestone Progress Bar */}
                {order.orderStatus !== 'cancelled' && (
                  <div className="px-4 py-2.5 border-b border-[#F0F3F1] bg-white">
                    <div className="grid grid-cols-5 gap-1">
                      {TIMELINE_STEPS.map((step, idx) => {
                        const reached = idx <= milestoneIdx;
                        const current = idx === milestoneIdx;
                        return (
                          <div key={step} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full transition-colors ${
                                reached ? 'bg-[#2563EB]' : 'bg-[#F1F5F9]'
                              }`}
                            />
                            <p
                              className={`text-[10px] leading-none truncate ${
                                current
                                  ? 'font-extrabold text-[#2563EB]'
                                  : reached
                                  ? 'font-semibold text-[#0F172A]'
                                  : 'font-medium text-[#64748B]'
                              }`}
                            >
                              {step}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Pending / Failed UPI Action Strip */}
                {(isPending || isFailed) && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="px-4 py-2.5 border-b border-[#F1F5F9] bg-[#FFFBEB]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <p className="text-[#92400E] font-medium">
                      {isFailed
                        ? order.paymentRejectionReason || 'Payment was not completed. Retry via UPI.'
                        : `Complete ${currency}${order.total.toLocaleString('en-IN')} UPI payment to confirm dispatch.`}
                    </p>
                    <button
                      type="button"
                      disabled={payingOrderId === order.id}
                      onClick={(e) => void handleCompletePayment(order.id, e)}
                      className="h-8 px-3.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      {payingOrderId === order.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CreditCard className="w-3.5 h-3.5" />
                      )}
                      <span>Complete UPI Payment</span>
                    </button>
                  </div>
                )}

                {/* Item Thumbnails + Summary */}
                <div className="px-4 py-3.5 flex items-center gap-3.5">
                  <div className="flex items-center -space-x-2 shrink-0">
                    {order.items.slice(0, 3).map((item, idx) => {
                      const thumb = (item as { thumbnail?: string; image?: string }).thumbnail ||
                        (item as { thumbnail?: string; image?: string }).image;
                      return (
                        <div
                          key={`${item.productId}-${idx}`}
                          className="w-12 h-12 rounded-xl bg-[#F1F5F9] border-2 border-white shadow-2xs overflow-hidden flex items-center justify-center"
                        >
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={item.productName}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                              loading="lazy"
                            />
                          ) : (
                            <Package className="w-4 h-4 text-[#2563EB]" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-bold text-[#0F172A] truncate">
                      {firstItem?.productName || 'CraftoLearn Hardware Kit'}
                      {order.items.length > 1 ? ` + ${order.items.length - 1} more` : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#334155]">
                      <span>{order.items.reduce((s, i) => s + i.quantity, 0)} item(s)</span>
                      <span className="sm:hidden">
                        ·{' '}
                        {new Date(order.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0 flex items-center gap-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-[#64748B] block leading-none">
                        Total
                      </span>
                      <span className="text-sm sm:text-base font-mono font-extrabold text-[#0F172A] tabular-nums">
                        {currency}
                        {order.total.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#64748B]" />
                  </div>
                </div>

                {/* Footer Actions */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="px-4 py-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/track-order/${displayRef}`)}
                    className="h-8 px-3 bg-[#DBEAFE] hover:bg-[#D5EEDD] text-[#2563EB] text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Track</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate(`/orders/${order.id}`)}
                    className="h-8 px-3 bg-white hover:bg-[#F7F8FA] border border-[#E5E7EB] text-[#0F172A] text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#334155]" />
                    <span>Invoice &amp; Details</span>
                  </button>

                  {kitItem && isPaid && (
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/learn/${kitItem.linkedProjectSlug || kitItem.projectId || kitItem.productSlug}`
                        )
                      }
                      className="h-8 px-3 bg-[#0F172A] hover:bg-[#0F172A] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer ml-auto"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#86EFAC]" />
                      <span>Open Guide</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={Package}
          title="No orders found"
          description={
            filter !== 'all'
              ? `No ${filter.replace('_', ' ')} orders in your history.`
              : "You haven't placed any hardware orders yet."
          }
          actionText="Explore Kits"
          onAction={() => navigate('/kits')}
        />
      )}
    </div>
  );
};
