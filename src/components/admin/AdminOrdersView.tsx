import React, { useState, useEffect } from 'react';
import { Order, OrderStatus, PaymentStatus } from '../../types';
import { orderService } from '../../services/orderService';
import { buildSafeGoogleMapsUrl, formatAddressDisplayLabel } from '../../services/addressService';
import { AdminUpiReviewItem, paymentService } from '../../services/paymentService';
import { useAuth } from '../../context/AuthContext';
import { Badge } from '../common/Badge';
import { EmptyState } from '../common/EmptyState';
import { Modal } from '../common/Modal';
import { normalizeDisplayCurrency } from '../../utils/catalog';
import {
  ShoppingBag,
  Search,
  RefreshCw,
  Eye,
  Truck,
  CreditCard,
  User,
  MapPin,
  Calendar,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  QrCode,
  Trash2,
  Copy,
  Check
} from 'lucide-react';

export const AdminOrdersView: React.FC = () => {
  const { currentUser } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [updating, setUpdating] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectInput, setShowRejectInput] = useState(false);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [utrQueue, setUtrQueue] = useState<AdminUpiReviewItem[]>([]);
  const [utrBusyId, setUtrBusyId] = useState<string | null>(null);
  const [utrRejectId, setUtrRejectId] = useState<string | null>(null);
  const [utrRejectNote, setUtrRejectNote] = useState('');
  const [utrBannerError, setUtrBannerError] = useState<string | null>(null);

  const handleCopyOrderId = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedOrderId(id);
    setTimeout(() => setCopiedOrderId(null), 2000);
  };

  const [deletingOrder, setDeletingOrder] = useState(false);

  const handleDeleteOrder = async (orderId: string) => {
    if (!confirm(`Are you sure you want to permanently delete order #${orderId}? This action cannot be undone.`)) {
      return;
    }

    try {
      setDeletingOrder(true);
      await orderService.deleteOrder(orderId);
      setOrders((prev) => prev.filter((o) => o.id !== orderId));
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(null);
      }
    } catch (err) {
      console.error('Error deleting order:', err);
      alert('Failed to delete order. Please try again.');
    } finally {
      setDeletingOrder(false);
    }
  };

  const loadOrders = async () => {
    try {
      setLoading(true);
      setUtrBannerError(null);
      const [data, queueResp] = await Promise.all([
        orderService.getAllOrders(),
        paymentService.getAdminUpiReviewQueue().catch(() => ({ queue: [], unmatchedCredits: [] })),
      ]);
      setOrders(data);
      setUtrQueue(queueResp.queue || []);
    } catch (err) {
      console.error('Error loading admin orders:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleResolveUtr = async (
    sessionId: string,
    action: 'approve' | 'reject',
    note?: string
  ) => {
    try {
      setUtrBusyId(sessionId);
      setUtrBannerError(null);
      await paymentService.resolveAdminUpiUtr(sessionId, action, note);
      setUtrQueue((prev) => prev.filter((item) => item.sessionId !== sessionId));
      setUtrRejectId(null);
      setUtrRejectNote('');
      await loadOrders();
    } catch (err: any) {
      setUtrBannerError(err?.message || `Failed to ${action} UTR review.`);
    } finally {
      setUtrBusyId(null);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const handleUpdateStatus = async (
    orderId: string,
    orderStatus?: OrderStatus,
    paymentStatus?: PaymentStatus
  ) => {
    try {
      setUpdating(true);
      await orderService.updateOrderStatus(orderId, {
        orderStatus,
        paymentStatus,
        trackingNumber: trackingNumber || undefined,
      });

      // Update locally
      setOrders((prev) =>
        prev.map((o) => {
          if (o.id === orderId) {
            return {
              ...o,
              ...(orderStatus ? { orderStatus } : {}),
              ...(paymentStatus ? { paymentStatus } : {}),
              ...(trackingNumber ? { trackingNumber } : {}),
            };
          }
          return o;
        })
      );

      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder((prev) =>
          prev
            ? {
                ...prev,
                ...(orderStatus ? { orderStatus } : {}),
                ...(paymentStatus ? { paymentStatus } : {}),
                ...(trackingNumber ? { trackingNumber } : {}),
              }
            : null
        );
      }
    } catch (err) {
      console.error('Error updating order:', err);
    } finally {
      setUpdating(false);
    }
  };

  // Payment verification is handled automatically via signed payment gateway webhooks.

  const getOrderStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'delivered':
        return <Badge variant="emerald">Delivered</Badge>;
      case 'shipped':
        return <Badge variant="blue">Shipped</Badge>;
      case 'processing':
        return <Badge variant="amber">Processing</Badge>;
      case 'cancelled':
        return <Badge variant="rose">Cancelled</Badge>;
      default:
        return <Badge variant="stone">Pending</Badge>;
    }
  };

  const getPaymentStatusBadge = (status: PaymentStatus) => {
    switch (status) {
      case 'verified':
      case 'paid':
        return <Badge variant="emerald">Paid & Verified</Badge>;
      case 'verification_pending':
        return <Badge variant="amber">Verification Pending</Badge>;
      case 'rejected':
        return <Badge variant="rose">Rejected</Badge>;
      case 'refunded':
        return <Badge variant="stone">Refunded</Badge>;
      case 'failed':
        return <Badge variant="rose">Failed</Badge>;
      default:
        return <Badge variant="stone">Pending</Badge>;
    }
  };

  const pendingVerificationCount = orders.filter(
    (o) => o.paymentStatus === 'verification_pending'
  ).length;

  const filteredOrders = orders.filter((o) => {
    const matchesSearch =
      !searchQuery.trim() ||
      o.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.userEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.shippingAddress.fullName.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === 'all' || o.orderStatus === statusFilter;
    const matchesPayment =
      paymentFilter === 'all' ||
      (paymentFilter === 'verification_pending' && o.paymentStatus === 'verification_pending') ||
      (paymentFilter === 'verified' && (o.paymentStatus === 'verified' || o.paymentStatus === 'paid')) ||
      (paymentFilter === 'rejected' && o.paymentStatus === 'rejected') ||
      (paymentFilter === 'pending' && o.paymentStatus === 'pending');

    return matchesSearch && matchesStatus && matchesPayment;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-stone-200">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            Fulfillment & Sales
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight mt-0.5">
            Customer Orders ({orders.length})
          </h1>
        </div>

        <button
          type="button"
          onClick={loadOrders}
          className="p-2 border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer self-start sm:self-auto rounded-lg"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Pending UTR Reviews — 1-Click Approval Queue */}
      {utrQueue.length > 0 && (
        <div className="p-5 bg-white border-2 border-[#FF4D00]/40 rounded-2xl space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-stone-200">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFF5F0] border border-[#FF4D00]/30 text-[#FF4D00] flex items-center justify-center shrink-0">
                <QrCode className="w-4.5 h-4.5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-stone-900">
                  Pending UTR Reviews ({utrQueue.length})
                </h2>
                <p className="text-[11px] text-stone-500">
                  Approving atomically marks the order paid, deducts stock, and unlocks Digital Lab access.
                </p>
              </div>
            </div>
          </div>

          {utrBannerError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{utrBannerError}</span>
            </div>
          )}

          <div className="space-y-3">
            {utrQueue.map((item) => {
              const isBusy = utrBusyId === item.sessionId;
              const isRejecting = utrRejectId === item.sessionId;
              const hasExactHint = item.matchingCreditHints.some(
                (h) => h.exactAmountMatch && h.exactUtrMatch
              );
              return (
                <div
                  key={item.sessionId}
                  className="p-4 rounded-xl border border-stone-200 bg-stone-50 space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 flex-1 text-xs">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                          Order ID
                        </span>
                        <span className="font-mono font-bold text-stone-900">{item.orderId}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                          Customer
                        </span>
                        <span className="font-bold text-stone-900">{item.customerName}</span>
                        {item.customerPhone && (
                          <span className="block text-[11px] text-stone-500">{item.customerPhone}</span>
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                          Locked Amount
                        </span>
                        <span className="font-mono font-extrabold text-sm text-stone-900">
                          ₹{item.formattedAmount}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                          Submitted 12-Digit UTR
                        </span>
                        <span className="font-mono font-bold text-stone-900 select-all">
                          {item.utrNumber}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleResolveUtr(item.sessionId, 'approve')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isBusy ? 'Processing...' : 'Approve'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setUtrRejectId(isRejecting ? null : item.sessionId);
                          setUtrRejectNote('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-rose-300 hover:bg-rose-50 text-rose-800 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>

                  {item.matchingCreditHints.length > 0 && (
                    <div
                      className={`p-2.5 rounded-lg border text-[11px] space-y-1 ${
                        hasExactHint
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <p className="font-bold flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {hasExactHint
                            ? 'Exact amount & UTR alert found in bank bridge log:'
                            : 'Possible unmatched bank bridge alert(s):'}
                        </span>
                      </p>
                      {item.matchingCreditHints.map((hint) => (
                        <p key={hint.id} className="font-mono text-[10px]">
                          ₹{hint.formattedAmount} · UTR {hint.utrNumber || 'N/A'} ·{' '}
                          {hint.sourceApp || 'UPI'} ·{' '}
                          {new Date(hint.receivedAt).toLocaleString('en-IN')}
                        </p>
                      ))}
                    </div>
                  )}

                  {isRejecting && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-stone-200">
                      <input
                        type="text"
                        value={utrRejectNote}
                        onChange={(e) => setUtrRejectNote(e.target.value)}
                        placeholder="Optional rejection reason (e.g., UTR not found in bank statement)"
                        className="flex-1 px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl focus:outline-hidden focus:border-rose-500 text-stone-900"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleResolveUtr(item.sessionId, 'reject', utrRejectNote)
                        }
                        className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
                      >
                        Confirm Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Verification Pending Quick Banner */}
      {pendingVerificationCount > 0 && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-amber-950">
                {pendingVerificationCount} payment{pendingVerificationCount > 1 ? 's' : ''} awaiting review
              </p>
              <p className="text-[11px] text-amber-700">
                Automatic UPI credits confirm instantly via the signed bridge webhook.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPaymentFilter('verification_pending');
              setStatusFilter('all');
            }}
            className="px-3.5 py-1.5 bg-amber-800 hover:bg-amber-900 text-white rounded-xl text-xs font-bold transition-colors shrink-0 cursor-pointer self-start sm:self-auto"
          >
            Filter Pending ({pendingVerificationCount})
          </button>
        </div>
      )}

      {/* Filter and Search */}
      <div className="bg-stone-50 p-4 border border-stone-200 rounded-2xl flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by order ID, email, or customer name..."
            className="w-full pl-9.5 pr-4 py-2 text-xs border border-stone-200 bg-white text-stone-900 rounded-xl focus:outline-hidden focus:border-emerald-600 font-medium"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-stone-500 font-bold">Payment:</span>
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-stone-200 bg-white text-stone-900 rounded-xl focus:outline-hidden focus:border-emerald-600 cursor-pointer font-medium"
            >
              <option value="all">All Payments</option>
              <option value="verification_pending">
                Awaiting Verification {pendingVerificationCount > 0 ? `(${pendingVerificationCount})` : ''}
              </option>
              <option value="verified">Paid & Verified</option>
              <option value="rejected">Rejected</option>
              <option value="pending">Pending Payment</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs text-stone-500 font-bold">Fulfillment:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-stone-200 bg-white text-stone-900 rounded-xl focus:outline-hidden focus:border-emerald-600 cursor-pointer font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="processing">Processing</option>
              <option value="shipped">Shipped</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {/* Orders Table */}
      {loading ? (
        <div className="space-y-3 skeleton-shimmer">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 border border-stone-200 bg-stone-50 rounded-xl" />
          ))}
        </div>
      ) : filteredOrders.length > 0 ? (
        <div className="overflow-x-auto border border-stone-200 bg-white rounded-2xl shadow-2xs">
          <table className="w-full text-left text-xs text-stone-600">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase text-[10px] font-bold tracking-wider">
              <tr>
                <th className="py-3 px-4">Order ID & Date</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Items</th>
                <th className="py-3 px-4">Total</th>
                <th className="py-3 px-4">Fulfillment</th>
                <th className="py-3 px-4">Payment Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 font-medium">
              {filteredOrders.map((order) => (
                <tr key={order.id} className="hover:bg-stone-50/80 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-stone-900 select-all">{order.id}</span>
                      <button
                        type="button"
                        onClick={(e) => handleCopyOrderId(order.id, e)}
                        className="p-1 rounded text-stone-400 hover:text-stone-800 hover:bg-stone-100 transition-colors cursor-pointer"
                        title="Copy Full Order ID"
                      >
                        {copiedOrderId === order.id ? (
                          <Check className="w-3 h-3 text-emerald-600 inline" />
                        ) : (
                          <Copy className="w-3 h-3 inline" />
                        )}
                      </button>
                    </div>
                    <span className="text-[11px] text-stone-500">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </span>
                  </td>

                  <td className="py-3.5 px-4">
                    <p className="font-bold text-stone-900">{order.shippingAddress.fullName}</p>
                    <span className="text-[11px] text-stone-500">{order.shippingAddress.city}, {order.shippingAddress.state}</span>
                  </td>

                  <td className="py-3.5 px-4 font-bold text-stone-900">
                    {order.items.reduce((sum, item) => sum + item.quantity, 0)} kit(s)
                  </td>

                  <td className="py-3.5 px-4 font-black text-stone-900 text-sm">
                    {normalizeDisplayCurrency(order.currency)}{order.total.toLocaleString('en-IN')}
                  </td>

                  <td className="py-3.5 px-4">{getOrderStatusBadge(order.orderStatus)}</td>

                  <td className="py-3.5 px-4">
                    <div className="space-y-1">
                      {getPaymentStatusBadge(order.paymentStatus)}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOrder(order);
                          setTrackingNumber(order.trackingNumber || '');
                          setShowRejectInput(false);
                          setRejectionReason('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-stone-100 hover:bg-stone-200 text-stone-900 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Manage
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteOrder(order.id)}
                        disabled={deletingOrder}
                        className="p-1.5 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Delete Order"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="No customer orders recorded yet"
          description="Orders placed by users on the store will appear here for shipping status updates and address verification."
        />
      ) : (
        <EmptyState
          icon={Search}
          title="No matching orders"
          description="No orders match your current filter or search criteria."
          actionText="Reset Filters"
          onAction={() => {
            setSearchQuery('');
            setStatusFilter('all');
            setPaymentFilter('all');
          }}
        />
      )}

      {/* Order Details & Status Manager Modal */}
      {selectedOrder && (
        <Modal
          isOpen={Boolean(selectedOrder)}
          onClose={() => {
            setSelectedOrder(null);
            setShowRejectInput(false);
            setRejectionReason('');
          }}
          title={`Order Management: ${selectedOrder.id}`}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-6 max-h-[80vh] overflow-y-auto pr-1">
            {/* 1. PAYMENT GATEWAY DETAILS CARD */}
            <div className="p-5 border border-stone-200 bg-stone-50 rounded-2xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-emerald-100 text-emerald-800 rounded-lg">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-900">
                      Payment Details
                    </h3>
                    <p className="text-[11px] text-stone-500">
                      Expected Amount: <strong className="text-stone-900">₹{selectedOrder.total.toLocaleString('en-IN')}</strong>
                      {' · '}Provider: <span className="font-semibold text-stone-800">{selectedOrder.paymentVerifiedBy || 'Payment Gateway'}</span>
                    </p>
                  </div>
                </div>
                {getPaymentStatusBadge(selectedOrder.paymentStatus)}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-white border border-stone-200 rounded-xl">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                    Gateway Order ID
                  </span>
                  <span className="font-mono font-bold text-stone-900 break-all">
                    {(selectedOrder as any).razorpayOrderId || '—'}
                  </span>
                </div>
                <div className="p-3 bg-white border border-stone-200 rounded-xl">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block">
                    Gateway Payment ID
                  </span>
                  <span className="font-mono font-bold text-stone-900 break-all">
                    {(selectedOrder as any).razorpayPaymentId || '—'}
                  </span>
                </div>
              </div>

              {selectedOrder.paymentVerifiedAt && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs space-y-0.5">
                  <p className="font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                    Payment Confirmed
                  </p>
                  <p className="text-[11px] text-emerald-700">
                    Source: {selectedOrder.paymentVerifiedBy || 'Gateway Webhook'} on{' '}
                    {new Date(selectedOrder.paymentVerifiedAt).toLocaleString('en-IN')}
                  </p>
                </div>
              )}

              <p className="text-[11px] text-stone-500">
                Payments are verified automatically via signed payment gateway webhooks. Use the override selector below only for exceptional manual adjustments (e.g., refunds).
              </p>
            </div>

            {/* 2. FULFILLMENT & TRACKING STATUS PANEL */}
            <div className="p-4 border border-stone-200 bg-stone-50 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">
                  Fulfillment Status
                </label>
                <select
                  value={selectedOrder.orderStatus}
                  disabled={updating}
                  onChange={(e) =>
                    handleUpdateStatus(selectedOrder.id, e.target.value as OrderStatus)
                  }
                  className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white font-bold cursor-pointer text-stone-900"
                >
                  <option value="pending">Pending Confirmation</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="processing">Processing Kit Assembly</option>
                  <option value="shipped">Shipped / In Transit</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 mb-1.5">
                  Direct Payment Status Override
                </label>
                <select
                  value={selectedOrder.paymentStatus}
                  disabled={updating}
                  onChange={(e) =>
                    handleUpdateStatus(
                      selectedOrder.id,
                      undefined,
                      e.target.value as PaymentStatus
                    )
                  }
                  className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white font-bold cursor-pointer text-stone-900"
                >
                  <option value="pending">Pending Payment</option>
                  <option value="verification_pending">Verification Pending</option>
                  <option value="verified">Verified (Unlocks Lab)</option>
                  <option value="paid">Paid (Unlocks Lab)</option>
                  <option value="rejected">Rejected</option>
                  <option value="refunded">Refunded</option>
                  <option value="failed">Failed</option>
                </select>
              </div>

              <div className="sm:col-span-2 flex gap-2 pt-2 border-t border-stone-200">
                <input
                  type="text"
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="Courier Tracking AWB Number (e.g. BLUEDART12345)"
                  className="flex-1 px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white font-mono text-stone-900"
                />
                <button
                  type="button"
                  onClick={() => handleUpdateStatus(selectedOrder.id)}
                  disabled={updating}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-stone-900 text-white hover:bg-stone-800 cursor-pointer"
                >
                  Save Tracking
                </button>
              </div>
            </div>

            {/* Customer & Address Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
              <div className="p-4 border border-stone-200 bg-white rounded-2xl space-y-2 shadow-2xs">
                <h4 className="font-bold text-stone-900 flex items-center gap-1.5">
                  <User className="w-4 h-4 text-emerald-700" />
                  Customer Information
                </h4>
                <p className="font-bold text-stone-900">{selectedOrder.shippingAddress.fullName}</p>
                <p className="text-stone-600">{selectedOrder.shippingAddress.email}</p>
                <p className="text-stone-600">Phone: {selectedOrder.shippingAddress.phone}</p>
              </div>

              <div className="p-4 border border-stone-200 bg-white rounded-2xl space-y-2 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-stone-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-emerald-700" />
                    Delivery Address
                  </h4>
                  {selectedOrder.shippingAddress.label && (
                    <span className="rounded bg-[#DBEAFE] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#2563EB]">
                      {formatAddressDisplayLabel(selectedOrder.shippingAddress)}
                    </span>
                  )}
                </div>
                <p className="text-stone-600">
                  {selectedOrder.shippingAddress.addressLine1}
                  {selectedOrder.shippingAddress.addressLine2 ? `, ${selectedOrder.shippingAddress.addressLine2}` : ''}
                </p>
                {selectedOrder.shippingAddress.landmark && (
                  <p className="text-stone-500">
                    Landmark: {selectedOrder.shippingAddress.landmark}
                  </p>
                )}
                <p className="text-stone-600">
                  {selectedOrder.shippingAddress.city}, {selectedOrder.shippingAddress.state} -{' '}
                  {selectedOrder.shippingAddress.postalCode}
                </p>
                {selectedOrder.shippingAddress.deliveryInstructions && (
                  <p className="rounded-lg bg-[#F7F8FA] px-2.5 py-1.5 text-[11px] text-stone-600">
                    Note: {selectedOrder.shippingAddress.deliveryInstructions}
                  </p>
                )}
                {(() => {
                  const mapsUrl = buildSafeGoogleMapsUrl(
                    selectedOrder.shippingAddress.latitude,
                    selectedOrder.shippingAddress.longitude
                  );
                  if (!mapsUrl) return null;
                  return (
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2563EB]/25 bg-[#DBEAFE] px-2.5 py-1.5 text-[11px] font-bold text-[#2563EB] transition-colors hover:bg-[#D7EDDF]"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Open in Google Maps
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  );
                })()}
              </div>
            </div>

            {/* Items table */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-stone-900">
                Ordered Kit Items
              </h4>
              <div className="border border-stone-200 rounded-2xl divide-y divide-stone-100 overflow-hidden text-xs">
                {selectedOrder.items.map((item, idx) => (
                  <div key={idx} className="p-3.5 flex items-center justify-between">
                    <div>
                      <p className="font-bold text-stone-900">{item.productName}</p>
                      <span className="text-[11px] text-stone-500">
                        Qty: {item.quantity} × {normalizeDisplayCurrency(selectedOrder.currency)}{item.price.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <span className="font-extrabold text-stone-900">
                      {normalizeDisplayCurrency(selectedOrder.currency)}{(item.price * item.quantity).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="p-4 border border-stone-200 bg-stone-50 rounded-2xl text-xs space-y-2 text-stone-600">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>₹{selectedOrder.subtotal.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span>Shipping Fee</span>
                <span>₹{selectedOrder.shipping.toLocaleString('en-IN')}</span>
              </div>
              <div className="pt-2 border-t border-stone-200 flex justify-between font-bold text-sm text-stone-900">
                <span>Grand Total</span>
                <span className="text-emerald-700">₹{selectedOrder.total.toLocaleString('en-IN')}</span>
              </div>
            </div>

            {/* Admin Delete Action */}
            <div className="pt-3 border-t border-stone-200 flex items-center justify-between">
              <p className="text-[11px] text-stone-400">Order ID: {selectedOrder.id}</p>
              <button
                type="button"
                onClick={() => handleDeleteOrder(selectedOrder.id)}
                disabled={deletingOrder}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 rounded-xl border border-rose-200 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingOrder ? 'Deleting...' : 'Delete Order'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

