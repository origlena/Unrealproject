import React, { useState, useEffect } from 'react';
import { orderService, PublicOrderTrackingResult } from '../services/orderService';
import { Badge } from '../components/common/Badge';
import {
  Search,
  Truck,
  CheckCircle2,
  Clock,
  Calendar,
  AlertCircle,
  Copy,
  Check,
  Lock,
  XCircle,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';

interface TrackOrderPageProps {
  orderId?: string;
  navigate: (path: string) => void;
}

const getSafeTrackingUrl = (raw?: string): string | null => {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
};

export const TrackOrderPage: React.FC<TrackOrderPageProps> = ({ orderId, navigate }) => {
  const [searchId, setSearchId] = useState(orderId || '');
  const [contactQuery, setContactQuery] = useState('');
  const [tracking, setTracking] = useState<PublicOrderTrackingResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const fetchTracking = async (idToSearch: string, contact: string) => {
    const cleanId = idToSearch.trim().replace(/^#+/, '');
    const cleanContact = contact.trim();

    if (!cleanId) {
      setError('Please enter your Order ID.');
      return;
    }

    if (!cleanContact) {
      setError('Please enter the email address or 10-digit phone number used at checkout to verify ownership.');
      return;
    }

    const isEmail = cleanContact.includes('@');
    try {
      setLoading(true);
      setError(null);
      setTracking(null);
      const res = await orderService.trackOrderPublic({
        orderId: cleanId,
        email: isEmail ? cleanContact : undefined,
        phone: isEmail ? undefined : cleanContact,
      });
      setTracking(res);
    } catch (err: any) {
      setTracking(null);
      setError(
        err?.message ||
          'We could not find an order matching that Order ID and contact detail. Please check your confirmation receipt and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyOrderId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  useEffect(() => {
    if (orderId) {
      setSearchId(orderId);
    }
  }, [orderId]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTracking(searchId, contactQuery);
  };

  const isPaid = tracking?.paymentStatus === 'paid' || tracking?.paymentStatus === 'verified';
  const isFailed = tracking?.paymentStatus === 'failed' || tracking?.paymentStatus === 'rejected';
  const isRefunded = tracking?.paymentStatus === 'refunded';

  const getStatusBadge = () => {
    if (!tracking) return null;
    if (tracking.fulfillmentStatus === 'delivered' || tracking.orderStatus === 'delivered') {
      return <Badge variant="emerald" size="md">DELIVERED</Badge>;
    }
    if (tracking.fulfillmentStatus === 'cancelled' || tracking.orderStatus === 'cancelled') {
      return <Badge variant="rose" size="md">CANCELLED</Badge>;
    }
    if (tracking.fulfillmentStatus === 'shipped' || tracking.orderStatus === 'shipped') {
      return <Badge variant="blue" size="md">SHIPPED</Badge>;
    }
    if (isPaid) {
      return <Badge variant="emerald" size="md">PAID &amp; CONFIRMED</Badge>;
    }
    if (isRefunded) {
      return <Badge variant="stone" size="md">REFUNDED</Badge>;
    }
    if (isFailed) {
      return <Badge variant="rose" size="md">PAYMENT FAILED</Badge>;
    }
    return <Badge variant="amber" size="md">PAYMENT PENDING</Badge>;
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6">
      {/* Compact Header */}
      <div className="space-y-1.5 pb-4 border-b border-[#E5E7EB]">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider text-[#2563EB]">
          <Truck className="w-3.5 h-3.5" />
          Shipment Lookup
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
          Track Your Order
        </h1>
        <p className="text-xs sm:text-sm text-[#334155]">
          Enter your Order ID and the checkout email or mobile number to verify shipment milestones.
        </p>
      </div>

      {/* Search Form */}
      <form
        onSubmit={handleSearchSubmit}
        className="bg-white border border-[#E5E7EB] rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <label className="block text-[11px] font-mono font-semibold text-[#0F172A] uppercase tracking-wider mb-1.5">
              Order ID *
            </label>
            <div className="relative">
              <input
                type="text"
                required
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                placeholder="e.g. ORD-2026-A1B2C3"
                className="w-full h-10 pl-9 pr-3 bg-[#F7F8FA] border border-[#E5E7EB] rounded-lg text-[#0F172A] text-sm font-mono focus:bg-white focus:border-[#2563EB] outline-hidden transition-colors"
              />
              <Search className="w-4 h-4 text-[#334155] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="sm:col-span-6">
            <label className="block text-[11px] font-mono font-semibold text-[#0F172A] uppercase tracking-wider mb-1.5">
              Email or Mobile *
            </label>
            <input
              type="text"
              required
              value={contactQuery}
              onChange={(e) => setContactQuery(e.target.value)}
              placeholder="you@example.com or 10-digit phone"
              className="w-full h-10 px-3 bg-[#F7F8FA] border border-[#E5E7EB] rounded-lg text-[#0F172A] text-sm focus:bg-white focus:border-[#2563EB] outline-hidden transition-colors"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full h-10 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white font-semibold text-xs rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
          <span>{loading ? 'Checking Status...' : 'Track Package'}</span>
        </button>

        <p className="text-[11px] text-[#334155] flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#334155] shrink-0" />
          <span>Only masked destination and milestone status are displayed publicly.</span>
        </p>
      </form>

      {/* Loading Skeleton */}
      {loading && (
        <div className="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-4 skeleton-shimmer">
          <div className="h-5 w-44 bg-[#F1F5F9] rounded" />
          <div className="h-16 bg-[#F1F5F9] rounded-lg" />
          <div className="h-32 bg-[#F1F5F9] rounded-lg" />
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="p-4 bg-white border border-rose-300 text-[#0F172A] rounded-xl text-xs flex items-start gap-3">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-rose-700">{error}</p>
            <p className="text-[11px] text-[#334155] mt-0.5">
              Signed-in customers can view full order history under Account &rarr; Orders.
            </p>
          </div>
        </div>
      )}

      {/* Tracking Result */}
      {!loading && tracking && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
            <div className="px-5 py-4 bg-[#F7F8FA] border-b border-[#E5E7EB] flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#334155] block">
                  Order Reference
                </span>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold font-mono text-[#0F172A] select-all">
                    {tracking.orderNumber || tracking.orderId}
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleCopyOrderId(tracking.orderNumber || tracking.orderId)}
                    className="p-1 rounded text-[#334155] hover:text-[#0F172A] hover:bg-white transition-colors cursor-pointer"
                    title="Copy Order Reference"
                  >
                    {copiedId ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                {tracking.createdAt && (
                  <span className="text-xs font-mono text-[#334155] block">
                    {new Date(tracking.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                    {' · '}
                    {tracking.itemCount} item{tracking.itemCount === 1 ? '' : 's'}
                    {' · '}₹{Number(tracking.totalAmount || 0).toLocaleString('en-IN')}
                  </span>
                )}
              </div>

              <div className="flex flex-col items-end gap-1.5">
                {getStatusBadge()}
                {tracking.trackingId && isPaid && (
                  <span className="text-[11px] font-mono font-semibold text-[#0F172A] bg-white border border-[#E5E7EB] px-2 py-0.5 rounded-md">
                    {tracking.courierName ? `${tracking.courierName}: ` : 'AWB: '}
                    {tracking.trackingId}
                  </span>
                )}
              </div>
            </div>

            <div className="p-5 space-y-5">
              {!isPaid && !isRefunded && (
                <div className="p-4 rounded-lg border border-[#E5E7EB] bg-[#FFF5F0] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-[#0F172A]">
                      {isFailed ? (
                        <>
                          <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>Payment Not Completed</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>Awaiting Online Payment Confirmation</span>
                        </>
                      )}
                    </div>
                    <p className="text-[#334155] leading-relaxed">
                      Dispatch begins automatically once your UPI payment is confirmed. Any included kit guides unlock right after verification.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/payment/${tracking.orderId}`)}
                    className="h-9 px-4 rounded-lg font-semibold text-xs text-white bg-[#2563EB] hover:bg-[#1D4ED8] shrink-0 transition-colors cursor-pointer self-start sm:self-auto"
                  >
                    Complete Payment
                  </button>
                </div>
              )}

              {/* Masked Destination */}
              <div className="bg-[#F7F8FA] border border-[#E5E7EB] rounded-lg p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-white border border-[#E5E7EB] text-[#0F172A] flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4 text-[#2563EB]" />
                  </div>
                  <div>
                    <span className="text-[10px] font-mono font-semibold text-[#334155] uppercase tracking-wider block">
                      Last Updated
                    </span>
                    <span className="text-sm font-mono font-bold text-[#0F172A]">
                      {tracking.updatedAt
                        ? new Date(tracking.updatedAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : 'Processing'}
                    </span>
                  </div>
                </div>

                <div className="text-xs sm:text-right">
                  <span className="text-[10px] font-mono font-semibold text-[#334155] uppercase tracking-wider block">
                    Destination
                  </span>
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {[tracking.destination.city, tracking.destination.state]
                      .filter(Boolean)
                      .join(', ') || 'India'}
                    {tracking.destination.pincodeMasked
                      ? ` (${tracking.destination.pincodeMasked})`
                      : ''}
                  </span>
                </div>
              </div>

              {/* Milestones */}
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#334155]">
                    Shipment Milestones
                  </h3>
                  {(() => {
                    const safeUrl = isPaid ? getSafeTrackingUrl(tracking.trackingUrl) : null;
                    if (!safeUrl) return null;
                    return (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                      >
                        <span>Courier Tracking</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    );
                  })()}
                </div>

                <div className="space-y-4 relative before:absolute before:left-3.5 before:top-2 before:bottom-2 before:w-px before:bg-[#E5E7EB]">
                  {tracking.milestones.map((step, idx) => (
                    <div key={step.key} className="relative flex items-start gap-3.5 pl-0.5">
                      <div
                        className={`w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-mono font-bold z-10 shrink-0 ${
                          step.completed
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-[#F1F5F9] text-[#334155] border border-[#E5E7EB]'
                        }`}
                      >
                        {step.completed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#2563EB]" />
                        ) : !isPaid && idx > 1 ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <span>{idx + 1}</span>
                        )}
                      </div>
                      <div className="space-y-0.5 pt-0.5">
                        <h4
                          className={`text-xs sm:text-sm font-semibold ${
                            step.completed ? 'text-[#0F172A]' : 'text-[#334155]'
                          }`}
                        >
                          {step.label}
                        </h4>
                        <p className="text-[11px] font-mono text-[#334155]">
                          {step.timestamp
                            ? new Date(step.timestamp).toLocaleString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : !isPaid && idx > 1
                            ? 'Unlocks after payment verification'
                            : 'Pending'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 bg-white rounded-xl border border-[#E5E7EB] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <p className="text-[#334155]">Need help with this shipment?</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/account/orders')}
                className="h-8 px-3 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg font-semibold cursor-pointer"
              >
                My Orders
              </button>
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="h-8 px-3 border border-[#E5E7EB] hover:border-[#C8C8C0] bg-white text-[#0F172A] rounded-lg font-semibold cursor-pointer"
              >
                Support
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
