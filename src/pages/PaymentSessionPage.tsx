import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FlaskConical,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  paymentService,
  PaymentSessionStatusResponse,
  UpiSessionStatusResponse,
} from '../services/paymentService';

interface PaymentSessionPageProps {
  sessionId: string;
  navigate: (path: string) => void;
}

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PaymentSessionPage: React.FC<PaymentSessionPageProps> = ({
  sessionId,
  navigate,
}) => {
  const { currentUser, loading: authLoading } = useAuth();

  // Primary mode: Unique-Paise Lock UPI session
  const [upiSession, setUpiSession] = useState<UpiSessionStatusResponse | null>(null);
  // Graceful fallback mode: legacy pluggable payment_sessions UUID
  const [legacySession, setLegacySession] = useState<PaymentSessionStatusResponse | null>(null);
  const [mode, setMode] = useState<'loading' | 'upi' | 'legacy' | 'error'>('loading');

  const [error, setError] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(10 * 60 * 1000);
  const [retrying, setRetrying] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [simulating, setSimulating] = useState(false);

  // Copy states
  const [copiedVpa, setCopiedVpa] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);

  // Hybrid 12-digit UTR fallback (zero screenshot uploader)
  const [utrOpen, setUtrOpen] = useState(false);
  const [utrInput, setUtrInput] = useState('');
  const [utrSubmitting, setUtrSubmitting] = useState(false);
  const [utrError, setUtrError] = useState<string | null>(null);
  const [utrFeedback, setUtrFeedback] = useState<string | null>(null);

  const redirectTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const modeRef = useRef<'loading' | 'upi' | 'legacy' | 'error'>('loading');
  modeRef.current = mode;

  const scheduleVerifiedRedirect = useCallback(
    (orderId: string, explicitTarget?: string | null) => {
      if (redirectTimerRef.current) return;
      setRedirecting(true);
      const target = explicitTarget || `/order-confirmation/${orderId}`;
      redirectTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          navigate(target);
        }
      }, 2000);
    },
    [navigate]
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (redirectTimerRef.current) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!authLoading && !currentUser) {
      navigate(`/login?redirect=${encodeURIComponent(`/pay/${sessionId}`)}`);
    }
  }, [authLoading, currentUser, sessionId, navigate]);

  const fetchStatus = useCallback(
    async (isInitial = false) => {
      if (!currentUser) return;
      try {
        if (isInitial) {
          setMode('loading');
          setError(null);
        }

        if (isInitial || modeRef.current === 'upi') {
          try {
            const data = await paymentService.getUpiPaymentStatus(sessionId);
            if (!mountedRef.current) return;
            setUpiSession(data);
            setLegacySession(null);
            setMode('upi');
            setError(null);

            if (data.expiresAt) {
              setRemainingMs(Math.max(0, new Date(data.expiresAt).getTime() - Date.now()));
            }
            if (data.status === 'paid') {
              scheduleVerifiedRedirect(data.orderId, data.redirectUrl);
            }
            return;
          } catch (upiErr: any) {
            // If not found in upi_sessions on initial load, gracefully check legacy payment_sessions
            if (!isInitial) {
              throw upiErr;
            }
          }
        }

        const legacy = await paymentService.getPaymentStatus(sessionId);
        if (!mountedRef.current) return;
        setLegacySession(legacy);
        setUpiSession(null);
        setMode('legacy');
        setError(null);

        if (legacy.expiresAt) {
          setRemainingMs(Math.max(0, new Date(legacy.expiresAt).getTime() - Date.now()));
        }
        if (legacy.status === 'succeeded') {
          scheduleVerifiedRedirect(legacy.orderId, legacy.redirectUrl);
        }
      } catch (err: any) {
        if (!mountedRef.current) return;
        if (isInitial) {
          setMode('error');
        }
        setError(err?.message || 'Unable to load payment session.');
      }
    },
    [currentUser, sessionId, scheduleVerifiedRedirect]
  );

  // Initial load + 5s fallback polling + window focus refresh
  useEffect(() => {
    if (authLoading || !currentUser) return;
    void fetchStatus(true);

    const handleFocus = () => {
      void fetchStatus(false);
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, [authLoading, currentUser, fetchStatus]);

  const activeStatus = mode === 'upi' ? upiSession?.status : legacySession?.status;
  const isTerminal =
    activeStatus === 'paid' ||
    activeStatus === 'succeeded' ||
    activeStatus === 'expired' ||
    activeStatus === 'failed' ||
    activeStatus === 'rejected';

  useEffect(() => {
    if (authLoading || !currentUser || mode === 'loading' || mode === 'error' || isTerminal) {
      return;
    }

    const pollInterval = window.setInterval(() => {
      void fetchStatus(false);
    }, 5000);

    return () => window.clearInterval(pollInterval);
  }, [authLoading, currentUser, mode, isTerminal, fetchStatus]);

  // Supabase Realtime instant auto-redirect on public.upi_sessions UPDATE
  useEffect(() => {
    if (!supabase || mode !== 'upi' || !upiSession?.sessionId || isTerminal) {
      return;
    }

    const client = supabase;
    const channel = client
      .channel(`upi-session-${upiSession.sessionId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'upi_sessions',
          filter: `id=eq.${upiSession.sessionId}`,
        },
        (payload) => {
          const next = (payload.new || {}) as Record<string, any>;
          if (!mountedRef.current || !next.status) return;

          setUpiSession((prev) =>
            prev
              ? {
                  ...prev,
                  status: next.status,
                  utrNumber: next.utr_number ?? prev.utrNumber,
                  matchedVia: next.matched_via ?? prev.matchedVia,
                  adminNote: next.admin_note ?? prev.adminNote,
                  paidAt: next.paid_at ?? prev.paidAt,
                }
              : prev
          );

          if (next.status === 'paid') {
            scheduleVerifiedRedirect(
              String(next.order_id || upiSession.orderId),
              `/order-confirmation/${next.order_id || upiSession.orderId}`
            );
          } else {
            void fetchStatus(false);
          }
        }
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [mode, upiSession?.sessionId, upiSession?.orderId, isTerminal, scheduleVerifiedRedirect, fetchStatus]);

  // Live 1-second countdown timer
  const expiresAt = mode === 'upi' ? upiSession?.expiresAt : legacySession?.expiresAt;
  useEffect(() => {
    if (!expiresAt || isTerminal || activeStatus === 'manual_review') return;

    const tick = () => {
      const left = new Date(expiresAt).getTime() - Date.now();
      setRemainingMs(Math.max(0, left));
      if (left <= 0) {
        void fetchStatus(false);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt, isTerminal, activeStatus, fetchStatus]);

  // Dynamic crisp black-on-white QR code
  const activeUpiIntent = mode === 'upi' ? upiSession?.upiIntent : legacySession?.upiIntent;
  useEffect(() => {
    let active = true;
    if (!activeUpiIntent || !activeUpiIntent.startsWith('upi://')) {
      setQrDataUrl(null);
      return;
    }

    QRCode.toDataURL(activeUpiIntent, {
      width: 260,
      margin: 2,
      color: { dark: '#111111', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });

    return () => {
      active = false;
    };
  }, [activeUpiIntent]);

  const handleCopy = async (value: string, type: 'vpa' | 'amount') => {
    try {
      await navigator.clipboard.writeText(value);
      if (type === 'vpa') {
        setCopiedVpa(true);
        window.setTimeout(() => setCopiedVpa(false), 1800);
      } else {
        setCopiedAmount(true);
        window.setTimeout(() => setCopiedAmount(false), 1800);
      }
    } catch {
      // Clipboard API fallback ignored silently
    }
  };

  const handleGenerateFreshQr = async () => {
    const orderId = upiSession?.orderId || legacySession?.orderId;
    if (!orderId) return;
    try {
      setRetrying(true);
      setError(null);
      if (mode === 'upi') {
        const next = await paymentService.initiateUpiPayment(orderId);
        if (next.sessionId === sessionId) {
          await fetchStatus(false);
        } else {
          navigate(`/pay/${next.sessionId}`);
        }
      } else {
        const next = await paymentService.initiatePayment(orderId);
        navigate(`/pay/${next.sessionId}`);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to generate a fresh UPI QR session.');
    } finally {
      setRetrying(false);
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upiSession) return;

    const clean = utrInput.replace(/\D/g, '').trim();
    if (!/^\d{12}$/.test(clean)) {
      setUtrError('Please enter a valid 12-digit numeric UTR reference number.');
      return;
    }

    try {
      setUtrSubmitting(true);
      setUtrError(null);
      setUtrFeedback(null);
      const res = await paymentService.submitUpiUtr(upiSession.sessionId, clean);
      setUpiSession((prev) =>
        prev
          ? {
              ...prev,
              status: res.status,
              utrNumber: res.utrNumber,
            }
          : prev
      );

      if (res.status === 'paid') {
        setUtrFeedback(
          res.autoMatched
            ? 'Payment matched instantaneously with our bank bridge! Redirecting...'
            : 'Payment verified! Redirecting...'
        );
        scheduleVerifiedRedirect(res.orderId, res.redirectUrl);
      } else {
        setUtrFeedback(
          `UTR ${res.utrNumber} received. Your order is queued for quick 1-click verification by our team.`
        );
      }
    } catch (err: any) {
      setUtrError(err?.message || 'Could not submit UTR reference. Please check and retry.');
    } finally {
      setUtrSubmitting(false);
    }
  };

  const handleAdminSimulateBridge = async () => {
    if (!upiSession) return;
    try {
      setSimulating(true);
      setError(null);
      await paymentService.simulateUpiBridge(upiSession.sessionId);
      await fetchStatus(false);
    } catch (err: any) {
      setError(err?.message || 'Bridge webhook simulation failed.');
    } finally {
      setSimulating(false);
    }
  };

  if (authLoading || mode === 'loading') {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 py-20 gap-3 bg-[#F7F7F5]">
        <Loader2 className="w-6 h-6 animate-spin text-[#111111]" />
        <p className="text-xs font-mono uppercase tracking-wider text-[#5C5C56]">
          Locking Unique UPI Amount...
        </p>
      </div>
    );
  }

  if (mode === 'error' || (!upiSession && !legacySession)) {
    return (
      <div className="min-h-[70vh] bg-[#F7F7F5] flex items-center justify-center px-4 py-20">
        <div className="max-w-md w-full bg-white border border-[#E4E4DF] rounded-2xl p-8 text-center space-y-5 shadow-xs">
          <div className="w-12 h-12 rounded-2xl border border-rose-200 bg-rose-50 text-rose-700 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-[#111111]">Payment session unavailable</h1>
            <p className="text-xs text-[#5C5C56]">{error || 'This payment session could not be found.'}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/account/orders')}
            className="px-5 py-2.5 bg-[#111111] hover:bg-[#262626] text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            View My Orders
          </button>
        </div>
      </div>
    );
  }

  const orderId = upiSession?.orderId || legacySession?.orderId || '';
  const items = upiSession?.items || legacySession?.items || [];
  const exactAmountText = upiSession
    ? upiSession.formattedAmount
    : Number(legacySession?.amountInr || 0).toFixed(2);
  const formattedTotal = `₹${exactAmountText}`;
  const isPaid =
    redirecting ||
    upiSession?.status === 'paid' ||
    legacySession?.status === 'succeeded';
  const isManualReview = upiSession?.status === 'manual_review';
  const isExpired =
    upiSession?.status === 'expired' || legacySession?.status === 'expired';
  const isRejected = upiSession?.status === 'rejected';
  const isFailed = legacySession?.status === 'failed';
  const isPending = !isPaid && !isManualReview && !isExpired && !isRejected && !isFailed;
  const redirectTarget = `/order-confirmation/${orderId}`;

  return (
    <div className="min-h-[82vh] bg-[#F8FAFC] py-8 sm:py-10 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('/account/orders')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Orders</span>
          </button>

          <div className="inline-flex items-center gap-2 text-xs font-mono text-[#0F172A] bg-white border border-[#E2E8F0] px-3 py-1.5 rounded-lg">
            <Lock className="w-3.5 h-3.5 text-[#059669]" />
            <span>SESSION {sessionId.slice(0, 8).toUpperCase()}</span>
          </div>
        </div>

        {/* Verified Success & 2s Auto-Redirect */}
        {isPaid ? (
          <div className="bg-white border border-emerald-200 rounded-2xl p-8 sm:p-12 text-center space-y-5 shadow-xs">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border-2 border-emerald-500 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <p className="text-[11px] font-mono font-bold uppercase tracking-widest text-emerald-700">
                Payment Confirmed
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111111] tracking-tight">
                Payment Received! Unlocking Digital Lab...
              </h1>
              <p className="text-xs text-[#5C5C56] max-w-md mx-auto leading-relaxed">
                Order <span className="font-mono font-semibold text-[#111111]">{orderId}</span>{' '}
                (<span className="font-mono font-semibold text-[#111111]">{formattedTotal}</span>) is verified.
                Redirecting you to your order confirmation.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 text-xs font-mono text-[#5C5C56]">
              <Loader2 className="w-4 h-4 animate-spin text-[#FF4D00]" />
              <span>Redirecting automatically...</span>
            </div>
            <button
              type="button"
              onClick={() => navigate(redirectTarget)}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#111111] text-white rounded-xl text-xs font-bold hover:bg-[#262626] cursor-pointer"
            >
              <span>Go to Order Confirmation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Primary UPI Payment Workspace */}
            <div className="lg:col-span-7 space-y-5">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 space-y-6 shadow-[0_8px_28px_rgba(15,23,42,0.04)]">
                {/* Header */}
                <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
                  <div className="space-y-1">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#1D4ED8]">
                      Order {orderId}
                    </span>
                    <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
                      Pay Exact Amount via UPI
                    </h1>
                    <p className="text-xs text-[#64748B]">
                      0% gateway surcharge · Instant automatic verification
                    </p>
                  </div>
                  {isPending && (
                    <div className="shrink-0 text-right bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 rounded-xl">
                      <div className="flex items-center justify-end gap-1 text-[10px] font-mono uppercase tracking-wider text-[#64748B]">
                        <Clock className="w-3 h-3 text-[#EA580C]" />
                        <span>Expires</span>
                      </div>
                      <span
                        className={`font-mono text-base font-extrabold tabular-nums ${
                          remainingMs < 120000 ? 'text-[#DC2626]' : 'text-[#0F172A]'
                        }`}
                      >
                        {formatCountdown(remainingMs)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Exact Locked Paise Banner */}
                {mode === 'upi' && upiSession && (() => {
                  const diffPaise = upiSession.lockedAmountPaise - upiSession.baseAmountPaise;
                  const isDiscount = diffPaise < 0;
                  const absDiffFormatted = (Math.abs(diffPaise) / 100).toFixed(2);
                  const baseFormatted = (upiSession.baseAmountPaise / 100).toFixed(2);

                  return (
                    <div className="p-4 sm:p-5 rounded-2xl bg-[#0F172A] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-2">
                        <p className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                          Exact Payable Amount
                        </p>
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          {isDiscount && (
                            <span className="font-mono text-lg sm:text-xl font-semibold text-slate-400 line-through tabular-nums">
                              ₹{baseFormatted}
                            </span>
                          )}
                          <span className="font-mono text-3xl sm:text-4xl font-extrabold tracking-tight text-white tabular-nums">
                            {formattedTotal}
                          </span>
                          {!isDiscount && diffPaise > 0 && (
                            <span className="text-[11px] font-mono text-[#FB923C] font-bold">
                              (+{diffPaise}p lock)
                            </span>
                          )}
                        </div>
                        {isDiscount && (
                          <div className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#059669]/20 border border-[#34D399]/30 text-[#6EE7B7] text-[11px] font-semibold">
                            Instant UPI Discount: -₹{absDiffFormatted} applied
                          </div>
                        )}
                        <p className="text-[11px] text-amber-200 font-medium leading-snug">
                          Important: Pay the exact amount{' '}
                          <span className="font-mono font-bold text-white tabular-nums">{formattedTotal}</span>{' '}
                          (including paise) so automated verification succeeds instantly.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy(exactAmountText, 'amount')}
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-xs font-mono font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedAmount ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#34D399]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Amount</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })()}

                {error && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Manual Review Queued Banner */}
                {isManualReview && upiSession && (
                  <div className="p-5 rounded-xl border border-amber-300 bg-amber-50 space-y-3">
                    <div className="flex items-start gap-3">
                      <Clock className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
                      <div className="space-y-1">
                        <h2 className="text-sm font-bold text-amber-950">
                          UTR Submitted — Verification Pending
                        </h2>
                        <p className="text-xs text-amber-900 leading-relaxed">
                          We received your 12-digit UTR{' '}
                          <span className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-amber-200">
                            {upiSession.utrNumber}
                          </span>{' '}
                          for <span className="font-mono font-bold">{formattedTotal}</span>. Keep this page open—as soon as our team approves it (or the bank alert arrives), this screen unlocks automatically.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Expired / Rejected / Failed States */}
                {(isExpired || isRejected || isFailed) && (
                  <div className="p-5 rounded-xl border border-rose-200 bg-rose-50/80 space-y-4">
                    <div className="flex items-start gap-3">
                      <XCircle className="w-5 h-5 text-rose-600 mt-0.5 shrink-0" />
                      <div className="space-y-1">
                        <h2 className="text-sm font-bold text-rose-950">
                          {isExpired
                            ? 'UPI Amount Lock Expired'
                            : isRejected
                            ? 'UTR Verification Rejected'
                            : 'Payment Failed'}
                        </h2>
                        <p className="text-xs text-rose-800 leading-relaxed">
                          {isExpired
                            ? 'Your 10-minute unique paise lock has expired to keep amounts unambiguous. Generate a fresh QR code to complete payment safely.'
                            : isRejected
                            ? upiSession?.adminNote ||
                              'The submitted UTR could not be matched with our bank records. Generate a fresh QR or submit the correct 12-digit UTR below.'
                            : legacySession?.failureReason ||
                              'The payment did not go through. Please try again.'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={handleGenerateFreshQr}
                      className="w-full py-3 px-4 bg-[#111111] hover:bg-[#262626] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {retrying ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Generating fresh lock...</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-4 h-4" />
                          <span>Generate Fresh QR</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* QR Code + Deep Link + Copy UPI ID */}
                {isPending && activeUpiIntent && (
                  <div className="p-5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] flex flex-col items-center text-center space-y-4">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                      <QrCode className="w-4 h-4 text-[#1D4ED8]" />
                      <span>Scan with GPay, PhonePe, Paytm or BHIM</span>
                    </div>

                    {qrDataUrl ? (
                      <div className="p-3 bg-white border-2 border-[#0F172A] rounded-2xl shadow-xs">
                        <img
                          src={qrDataUrl}
                          alt={`UPI QR code for ${formattedTotal}`}
                          className="w-56 h-56 block"
                        />
                      </div>
                    ) : (
                      <div className="w-56 h-56 bg-white border border-[#E2E8F0] rounded-2xl flex items-center justify-center">
                        <Loader2 className="w-5 h-5 animate-spin text-[#64748B]" />
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full">
                      <a
                        href={activeUpiIntent}
                        className="w-full sm:w-auto px-6 py-3.5 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-[0_6px_18px_rgba(234,88,12,0.25)] whitespace-nowrap"
                      >
                        <Smartphone className="w-4 h-4" />
                        <span>Pay via UPI App</span>
                      </a>

                      {mode === 'upi' && upiSession && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(upiSession.upiVpa, 'vpa')}
                          className="w-full sm:w-auto px-4 py-3.5 bg-white border border-[#E2E8F0] hover:border-[#0F172A] text-[#0F172A] rounded-xl text-xs font-mono font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          {copiedVpa ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#059669]" />
                              <span>UPI ID Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span className="truncate max-w-[180px]">{upiSession.upiVpa}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Collapsible Hybrid Fallback: Strictly 12-Digit UTR (NO screenshot upload) */}
                {mode === 'upi' && upiSession && !isPaid && (
                  <div className="border border-[#E2E8F0] rounded-xl overflow-hidden bg-white">
                    <button
                      type="button"
                      onClick={() => setUtrOpen((prev) => !prev)}
                      className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-bold text-[#0F172A]">
                        Already Paid? Enter 12-Digit UTR
                      </span>
                      {utrOpen ? (
                        <ChevronUp className="w-4 h-4 text-[#64748B]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#64748B]" />
                      )}
                    </button>

                    {utrOpen && (
                      <form onSubmit={handleSubmitUtr} className="px-4 pb-4 pt-2 border-t border-[#E2E8F0] space-y-3 bg-[#F8FAFC]">
                        <p className="text-[11px] text-[#64748B] leading-relaxed">
                          If your UPI app deducted <strong>{formattedTotal}</strong> and this page hasn&apos;t updated within 30 seconds, enter the 12-digit UTR / UPI Ref ID from your receipt.
                        </p>

                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={12}
                            value={utrInput}
                            onChange={(e) => {
                              setUtrInput(e.target.value.replace(/\D/g, '').slice(0, 12));
                              setUtrError(null);
                            }}
                            placeholder="e.g. 435812345678"
                            className="flex-1 px-3.5 py-2.5 text-sm font-mono font-bold tracking-wider bg-white border border-[#E2E8F0] focus:border-[#1D4ED8] rounded-xl focus:outline-hidden text-[#0F172A]"
                          />
                          <button
                            type="submit"
                            disabled={utrSubmitting || utrInput.length !== 12}
                            className="px-5 py-2.5 bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0"
                          >
                            {utrSubmitting ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Checking...</span>
                              </>
                            ) : (
                              <span>Submit UTR</span>
                            )}
                          </button>
                        </div>

                        {utrError && (
                          <p className="text-[11px] font-semibold text-[#DC2626]">{utrError}</p>
                        )}
                        {utrFeedback && (
                          <p className="text-[11px] font-semibold text-[#059669]">{utrFeedback}</p>
                        )}
                      </form>
                    )}
                  </div>
                )}

                {/* Admin-only Sandbox Bridge Simulator (strictly gated server-side) */}
                {mode === 'upi' && upiSession?.simulatorEnabled && isPending && (
                  <div className="p-4 rounded-xl border-2 border-dashed border-[#FF4D00]/40 bg-[#FFF5F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <FlaskConical className="w-4 h-4 text-[#FF4D00] mt-0.5 shrink-0" />
                      <div>
                        <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#111111]">
                          Admin Test Bridge Webhook
                        </p>
                        <p className="text-[11px] text-[#5C5C56]">
                          Sends a signed HMAC-SHA256 credit alert for exact amount {formattedTotal}.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={handleAdminSimulateBridge}
                      className="shrink-0 px-4 py-2.5 bg-[#111111] hover:bg-[#262626] text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {simulating ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      <span>Test Bridge Webhook</span>
                    </button>
                  </div>
                )}

                {/* Realtime + Polling Status Footer */}
                {(isPending || isManualReview) && (
                  <div className="pt-2 border-t border-[#E4E4DF] flex items-center justify-between text-[11px] text-[#5C5C56]">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>
                        {isManualReview
                          ? 'Watching live for admin approval or bank alert'
                          : 'Listening live for instant payment confirmation'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void fetchStatus(false)}
                      className="font-mono font-semibold text-[#111111] hover:text-[#FF4D00] cursor-pointer"
                    >
                      Refresh
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Order Summary Sidebar */}
            <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5 shadow-[0_8px_28px_rgba(15,23,42,0.04)]">
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <h2 className="text-sm font-bold text-[#0F172A]">Order Summary</h2>
                <span className="text-[11px] font-mono text-[#64748B]">
                  {orderId}
                </span>
              </div>

              <div className="space-y-3">
                {Array.isArray(items) && items.length > 0 ? (
                  items.map((item, idx) => {
                    const qty = Number(item.quantity || 1);
                    const price = Number(item.unit_price_inr ?? item.unitPrice ?? item.price ?? 0);
                    return (
                      <div
                        key={`${item.product_id || item.productId || idx}-${idx}`}
                        className="flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0F172A] truncate">
                            {item.title || item.name || 'STEM Kit Item'}
                          </p>
                          <p className="font-mono text-[11px] text-[#64748B] tabular-nums">
                            Qty {qty} × ₹{price.toLocaleString('en-IN')}
                          </p>
                        </div>
                        <span className="font-mono font-bold text-[#0F172A] tabular-nums shrink-0">
                          ₹{(price * qty).toLocaleString('en-IN')}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Hardware kit order verified server-side.
                  </p>
                )}
              </div>

              {mode === 'upi' && upiSession && (() => {
                const diffPaise = upiSession.lockedAmountPaise - upiSession.baseAmountPaise;
                const isDiscount = diffPaise < 0;
                const absDiffFormatted = (Math.abs(diffPaise) / 100).toFixed(2);
                return (
                  <div className="pt-3 border-t border-[#E2E8F0] space-y-1.5 text-xs">
                    <div className="flex justify-between text-[#64748B]">
                      <span>Order Subtotal</span>
                      <span className="font-mono tabular-nums">₹{(upiSession.baseAmountPaise / 100).toFixed(2)}</span>
                    </div>
                    {diffPaise !== 0 && (
                      <div className="flex justify-between text-[#64748B]">
                        <span>{isDiscount ? 'Instant UPI Discount' : 'Unique Paise Lock'}</span>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            isDiscount ? 'text-[#059669]' : 'text-[#EA580C]'
                          }`}
                        >
                          {isDiscount ? `-₹${absDiffFormatted}` : `+₹${absDiffFormatted}`}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F172A]">Exact Payable</span>
                <span className="font-mono text-lg font-extrabold text-[#0F172A] tabular-nums">
                  {formattedTotal}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] text-[#065F46] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                <span>
                  Stock deduction and Digital Lab access unlock atomically once the exact-paise UPI transfer is verified by our server.
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
