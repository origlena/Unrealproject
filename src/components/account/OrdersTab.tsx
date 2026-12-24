import React, { useState } from 'react';
import { Order } from '../../types';
import { EmptyState } from '../common/EmptyState';
import { Badge } from '../common/Badge';
import { Package, Truck, FileText, BookOpen, Copy, Check, CreditCard } from 'lucide-react';

interface OrdersTabProps {
  orders: Order[];
  loading: boolean;
  navigate: (path: string) => void;
}

export const OrdersTab: React.FC<OrdersTabProps> = ({ orders, loading, navigate }) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'delivered'>('all');
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);

  const handleCopyOrderId = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedOrderId(id);
    setTimeout(() => setCopiedOrderId(null), 2000);
  };

  const filteredOrders = orders.filter((order) => {
    if (filter === 'delivered') return order.orderStatus === 'delivered';
    if (filter === 'active') return order.orderStatus !== 'delivered' && order.orderStatus !== 'cancelled';
    return true;
  });

  const getOrderPill = (order: Order) => {
    const isPaid = order.paymentStatus === 'paid' || order.paymentStatus === 'verified';
    const isFailed = order.paymentStatus === 'failed' || order.paymentStatus === 'rejected';
    const isRefunded = order.paymentStatus === 'refunded';

    if (order.orderStatus === 'delivered') {
      return <Badge variant="emerald" size="sm">Delivered</Badge>;
    }
    if (order.orderStatus === 'cancelled') {
      return <Badge variant="rose" size="sm">Cancelled</Badge>;
    }
    if (order.orderStatus === 'shipped') {
      return <Badge variant="blue" size="sm">Dispatched</Badge>;
    }
    if (isPaid) {
      return <Badge variant="emerald" size="sm">Paid &amp; Confirmed</Badge>;
    }
    if (isRefunded) {
      return <Badge variant="stone" size="sm">Refunded</Badge>;
    }
    if (isFailed) {
      return <Badge variant="rose" size="sm">Payment Failed</Badge>;
    }
    return <Badge variant="amber" size="sm">Pending Payment</Badge>;
  };

  const activeCount = orders.filter((o) => o.orderStatus !== 'delivered' && o.orderStatus !== 'cancelled').length;
  const deliveredCount = orders.filter((o) => o.orderStatus === 'delivered').length;

  return (
    <div className="space-y-4">
      {/* Compact Header & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#111111]">Orders &amp; Kits</h2>
          <p className="text-xs text-[#5C5C56]">
            Track dispatches, open digital labs, and download receipts.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-white border border-[#E4E4DF] p-1 rounded-lg self-start sm:self-auto">
          {[
            { key: 'all' as const, label: `All (${orders.length})` },
            { key: 'active' as const, label: `Active (${activeCount})` },
            { key: 'delivered' as const, label: `Delivered (${deliveredCount})` },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                filter === item.key
                  ? 'bg-[#111111] text-white'
                  : 'text-[#5C5C56] hover:text-[#111111]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 bg-white border border-[#E4E4DF] rounded-xl" />
          ))}
        </div>
      ) : filteredOrders.length > 0 ? (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const isPaid = order.paymentStatus === 'paid' || order.paymentStatus === 'verified';
            const isFailed = order.paymentStatus === 'failed' || order.paymentStatus === 'rejected';
            const isPending = !isPaid && !isFailed && order.paymentStatus !== 'refunded';
            const displayRef = (order as Order & { orderNumber?: string }).orderNumber || order.id;
            const currency = order.currency || '₹';

            return (
              <div
                key={order.id}
                className="bg-white border border-[#E4E4DF] hover:border-[#C8C8C0] rounded-xl overflow-hidden transition-colors"
              >
                {/* Header: Mono Order ID + Copy + Date + Status Pill */}
                <div className="px-4 py-3 bg-[#F7F7F5] border-b border-[#E4E4DF] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-mono font-bold text-[#111111] select-all truncate">
                      {displayRef}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleCopyOrderId(displayRef, e)}
                      className="p-1 rounded text-[#5C5C56] hover:text-[#111111] hover:bg-white transition-colors cursor-pointer shrink-0"
                      title="Copy Order ID"
                      aria-label="Copy Order ID"
                    >
                      {copiedOrderId === displayRef ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <span className="text-xs font-mono text-[#5C5C56] hidden sm:inline">
                      · {new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  </div>

                  {getOrderPill(order)}
                </div>

                {/* Automated Razorpay Payment Action Strip (only when unpaid/failed) */}
                {(isPending || isFailed) && (
                  <div className="px-4 py-2.5 border-b border-[#E4E4DF] bg-[#FFF5F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <p className="text-[#111111]">
                      {isFailed
                        ? order.paymentRejectionReason || 'Online payment was not completed. Retry securely via Razorpay.'
                        : `Payment of ${currency}${order.total.toLocaleString('en-IN')} pending. Complete checkout via Razorpay to confirm dispatch.`}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate(`/payment/${order.id}`)}
                      className="h-8 px-3 bg-[#FF4D00] hover:bg-[#E04400] text-white font-semibold text-xs rounded-lg inline-flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-auto transition-colors"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Complete Payment</span>
                    </button>
                  </div>
                )}

                {/* Itemized Rows */}
                <div className="divide-y divide-[#E4E4DF]">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-[#F4F4F1] border border-[#E4E4DF] flex items-center justify-center font-mono text-[11px] font-bold text-[#111111] shrink-0">
                          ×{item.quantity}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-[#111111] truncate">
                            {item.productName}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#5C5C56]">
                            <span className="font-mono">{currency}{item.price.toLocaleString('en-IN')} ea</span>
                            {item.productSlug && isPaid && (
                              <button
                                type="button"
                                onClick={() => navigate(`/learn/${item.productSlug}`)}
                                className="inline-flex items-center gap-1 font-semibold text-[#FF4D00] hover:underline cursor-pointer"
                              >
                                <BookOpen className="w-3 h-3" />
                                Open Lab
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <span className="text-xs sm:text-sm font-mono font-semibold text-[#111111] tabular-nums shrink-0">
                        {currency}{(item.price * item.quantity).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Footer: Actions Left + Bold Mono Total Right */}
                <div className="px-4 py-3 border-t border-[#E4E4DF] bg-[#F7F7F5] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/track-order/${displayRef}`)}
                      className="h-8 px-3 bg-white hover:bg-[#F4F4F1] border border-[#E4E4DF] hover:border-[#C8C8C0] text-[#111111] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5 text-[#5C5C56]" />
                      <span>Track</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/orders/${order.id}`)}
                      className="h-8 px-3 bg-[#111111] hover:bg-[#262626] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Receipt</span>
                    </button>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#5C5C56] block leading-none">
                      Total
                    </span>
                    <span className="text-sm sm:text-base font-mono font-bold text-[#111111] tabular-nums">
                      {currency}{order.total.toLocaleString('en-IN')}
                    </span>
                  </div>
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
              ? `No ${filter} orders in your history.`
              : "You haven't placed any hardware orders yet."
          }
          actionText="Explore Kits"
          onAction={() => navigate('/projects')}
        />
      )}
    </div>
  );
};
