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
import { useCart } from '../context/CartContext';
import { supabase } from '../lib/supabase';
import { PageSkeleton } from '../components/common/PageSkeleton';
import { CheckoutStepper } from '../components/common/CheckoutStepper';
import { buildAuthUrl, parseCheckoutPaymentMode } from '../utils/storefront';
import {
  paymentService,
  PaymentSessionStatusResponse,
  UpiSessionStatusResponse,
} from '../services/paymentService';

interface PaymentSessionPageProps {
  sessionId: string;
  navigate: (path: string, options?: { replace?: boolean }) => void;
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
  const { clearCart } = useCart();

  const initialPaymentMode = parseCheckoutPaymentMode(window.location.search);

  const [upiSession, setUpiSession] = useState<UpiSessionStatusResponse | null>(null);
  const [legacySession, setLegacySession] = useState<PaymentSessionStatusResponse | null>(null);
  const [mode, setMode] = useState<'loading' | 'upi' | 'legacy' | 'error'>('loading');

  const [error, setError] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(10 * 60 * 1000);
  const [retrying, setRetrying] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [simulating, setSimulating] = useState(false);

  const [copiedVpa, setCopiedVpa] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);

  const [utrOpen, setUtrOpen] = useState(initialPaymentMode === 'utr');
  const [utrInput, setUtrInput] = useState('');
  const [utrSubmitting, setUtrSubmitting] = useState(false);
  const [utrError, setUtrError] = useState<string | null>(null);
  const [utrFeedback, setUtrFeedback] = useState<string | null>(null);

  const redirectTimerRef = useRef<number | null>(null);
  const clearedCartRef = useRef(false);
  const utrLockRef = useRef(false);
  const retryLockRef = useRef(false);
  const utrSectionRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);
  const modeRef = useRef<'loading' | 'upi' | 'legacy' | 'error'>('loading');
  modeRef.current = mode;

  const scheduleVerifiedRedirect = useCallback(
    (orderId: string, explicitTarget?: string | null) => {
      if (!clearedCartRef.current) {
        clearedCartRef.current = true;
        clearCart();
      }
      if (redirectTimerRef.current) return;
      setRedirecting(true);
      const target = explicitTarget || `/order-confirmation/${orderId}`;
      redirectTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          navigate(target, { replace: true });
        }
      }, 2000);
    },
    [navigate, clearCart]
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
      navigate(
        buildAuthUrl('/login', `/pay/${sessionId}${window.location.search || ''}`),
        { replace: true }
      );
    }
  }, [authLoading, currentUser, sessionId, navigate]);

  useEffect(() => {
    if (initialPaymentMode === 'utr' && mode === 'upi' && utrSectionRef.current) {
      utrSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [initialPaymentMode, mode]);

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
      color: { dark: '#062811', light: '#FFFFFF' },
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
    if (retryLockRef.current) return;
    const orderId = upiSession?.orderId || legacySession?.orderId;
    if (!orderId) return;
    retryLockRef.current = true;
    try {
      setRetrying(true);
      setError(null);
      if (mode === 'upi') {
        const next = await paymentService.initiateUpiPayment(orderId);
        if (next.sessionId === sessionId) {
          await fetchStatus(false);
        } else {
          navigate(`/pay/${next.sessionId}${window.location.search || ''}`, { replace: true });
        }
      } else {
        const next = await paymentService.initiatePayment(orderId);
        navigate(`/pay/${next.sessionId}${window.location.search || ''}`, { replace: true });
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to generate a fresh UPI QR session.');
    } finally {
      retryLockRef.current = false;
      setRetrying(false);
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (utrLockRef.current || !upiSession) return;

    const clean = utrInput.replace(/\D/g, '').trim();
    if (!/^\d{12}$/.test(clean)) {
      setUtrError('Please enter a valid 12-digit numeric UTR reference number.');
      return;
    }

    utrLockRef.current = true;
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
      utrLockRef.current = false;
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
    return <PageSkeleton variant="checkout" />;
  }

  if (mode === 'error' || (!upiSession && !legacySession)) {
    return (
      <div className="min-h-[70vh] bg-[#F7FAF6] flex items-center justify-center px-4 py-20">
        <div className="max-w-md w-full bg-white border border-[#E1EAE1] rounded-2xl shadow-botanical p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#FDE6E6] text-[#C81E1E] flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-[#111C15]">Payment session unavailable</h1>
            <p className="text-xs text-[#5B6B60]">{error || 'This payment session could not be found.'}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/account?tab=orders')}
            className="px-5 py-2.5 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-xs font-bold cursor-pointer"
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
  const focusQr = initialPaymentMode === 'qr';
  const focusUpiApp = initialPaymentMode === 'upi_app';

  return (
    <div className="min-h-[82vh] bg-[#F7FAF6] py-6 sm:py-10 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-5">
        <CheckoutStepper currentStep={isPaid ? 3 : 2} className="pb-1" />

        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/account?tab=orders')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B6B60] hover:text-[#0D5C23] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Orders</span>
          </button>

          <div className="inline-flex items-center gap-2 text-[11px] font-mono font-bold text-[#0D5C23] bg-[#E3F4E0] border border-[#DCEAD8] px-3 py-1.5 rounded-full">
            <Lock className="w-3.5 h-3.5" />
            <span>SESSION {sessionId.slice(0, 8).toUpperCase()}</span>
          </div>
        </div>

        {/* Verified Success & 2s Auto-Redirect */}
        {isPaid ? (
          <div className="bg-white border border-[#DCEAD8] rounded-2xl shadow-botanical p-8 sm:p-12 text-center space-y-5">
            <div className="w-16 h-16 rounded-full bg-[#E3F4E0] border-2 border-[#0D5C23] text-[#0D5C23] flex items-center justify-center mx-auto animate-check-scale">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#0D5C23]">
                Payment Confirmed
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111C15] tracking-tight">
                Payment Received! Confirming Your Order...
              </h1>
              <p className="text-xs text-[#5B6B60] max-w-md mx-auto leading-relaxed">
                Order <span className="font-mono font-bold text-[#111C15]">{orderId}</span>{' '}
                (<span className="font-mono font-bold text-[#111C15]">{formattedTotal}</span>) is verified.
                Redirecting you to your order confirmation.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[#5B6B60]">
              <Loader2 className="w-4 h-4 animate-spin text-[#0D5C23]" />
              <span>Redirecting automatically...</span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!clearedCartRef.current) {
                  clearedCartRef.current = true;
                  clearCart();
                }
                navigate(redirectTarget, { replace: true });
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0D5C23] text-white rounded-xl text-xs font-bold hover:bg-[#084218] active:scale-[0.97] transition-[background-color,transform] duration-150 cursor-pointer"
            >
              <span>Go to Order Confirmation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Primary UPI Payment Workspace */}
            <div className="lg:col-span-7 space-y-5">
              <div className="bg-white border border-[#E1EAE1] rounded-2xl shadow-botanical p-5 sm:p-7 space-y-5">
                {/* Header */}
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EEF4EE]">
                  <div className="space-y-1">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0D5C23]">
                      Order {orderId}
                    </span>
                    <h1 className="text-xl sm:text-2xl font-extrabold text-[#111C15] tracking-tight">
                      Pay Exact Amount via UPI
                    </h1>
                    <p className="text-xs text-[#5B6B60]">
                      0% gateway fee · Instant automatic verification
                    </p>
                  </div>
                  {isPending && (() => {
                    const totalMs = 10 * 60 * 1000;
                    const ratio = Math.max(0, Math.min(1, remainingMs / totalMs));
                    const isUrgent = remainingMs < 120000;
                    const radius = 26;
                    const circumference = 2 * Math.PI * radius;
                    const strokeDashoffset = circumference * (1 - ratio);
                    return (
                      <div
                        className={`shrink-0 flex items-center gap-2.5 px-3 py-2 rounded-2xl border ${
                          isUrgent
                            ? 'bg-[#FEF3C7] border-[#FDE68A] animate-pulse motion-reduce:animate-none'
                            : 'bg-[#F7FAF6] border-[#E1EAE1]'
                        }`}
                      >
                        <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                          <svg
                            viewBox="0 0 64 64"
                            className="w-14 h-14 -rotate-90"
                            aria-hidden="true"
                          >
                            <circle
                              cx="32"
                              cy="32"
                              r={radius}
                              fill="none"
                              stroke={isUrgent ? '#FDE68A' : '#E1EAE1'}
                              strokeWidth="5"
                            />
                            <circle
                              cx="32"
                              cy="32"
                              r={radius}
                              fill="none"
                              stroke={isUrgent ? '#D97706' : '#0D5C23'}
                              strokeWidth="5"
                              strokeLinecap="round"
                              strokeDasharray={circumference}
                              strokeDashoffset={strokeDashoffset}
                              className="transition-[stroke-dashoffset,stroke] duration-500 ease-linear"
                            />
                          </svg>
                          <span
                            className={`absolute font-mono text-[11px] font-extrabold tabular-nums ${
                              isUrgent ? 'text-[#B45309]' : 'text-[#0D5C23]'
                            }`}
                          >
                            {formatCountdown(remainingMs)}
                          </span>
                        </div>
                        <div className="hidden sm:block text-left">
                          <p
                            className={`text-[10px] font-bold uppercase tracking-wider ${
                              isUrgent ? 'text-[#B45309]' : 'text-[#5B6B60]'
                            }`}
                          >
                            {isUrgent ? 'Hurry' : 'Lock Timer'}
                          </p>
                          <p className="text-[11px] font-medium text-[#5B6B60]">
                            {isUrgent ? 'Expiring soon' : '10-min window'}
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Exact Locked Paise Banner */}
                {mode === 'upi' && upiSession && (() => {
                  const diffPaise = upiSession.lockedAmountPaise - upiSession.baseAmountPaise;
                  const isDiscount = diffPaise < 0;
                  const absDiffFormatted = (Math.abs(diffPaise) / 100).toFixed(2);
                  const baseFormatted = (upiSession.baseAmountPaise / 100).toFixed(2);

                  return (
                    <div className="p-4 sm:p-5 rounded-2xl hero-botanical-gradient text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-[#C9DFCB]">
                          Exact Payable Amount
                        </p>
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          {isDiscount && (
                            <span className="font-mono text-lg sm:text-xl font-semibold text-[#C9DFCB]/80 line-through tabular-nums">
                              ₹{baseFormatted}
                            </span>
                          )}
                          <span className="font-mono text-3xl sm:text-4xl font-extrabold tracking-tight text-white tabular-nums">
                            {formattedTotal}
                          </span>
                          {!isDiscount && diffPaise > 0 && (
                            <span className="text-[11px] font-mono text-[#A8F04B] font-bold">
                              (+{diffPaise}p lock)
                            </span>
                          )}
                        </div>
                        {isDiscount && (
                          <div className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#8EE23E] text-[#0D3B18] text-[11px] font-bold">
                            Instant UPI Discount: -₹{absDiffFormatted} applied
                          </div>
                        )}
                        <p className="text-[11px] text-[#E3F4E0] font-medium leading-snug">
                          Important: Pay the exact amount{' '}
                          <span className="font-mono font-bold text-[#A8F04B] tabular-nums">{formattedTotal}</span>{' '}
                          (including paise) so automated verification succeeds instantly.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCopy(exactAmountText, 'amount')}
                        className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl text-xs font-mono font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedAmount ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#A8F04B]" />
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
                    className="p-3.5 rounded-xl border border-[#F8C9C9] bg-[#FDE6E6] text-xs text-[#C81E1E] flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Manual Review Banner */}
                {isManualReview && upiSession && (
                  <div className="p-4 sm:p-5 rounded-2xl border border-[#FDE68A] bg-[#FEF3C7] space-y-2">
                    <div className="flex items-start gap-3">
                      <Clock className="w-5 h-5 text-[#B45309] mt-0.5 shrink-0" />
                      <div className="space-y-1">
                        <h2 className="text-sm font-bold text-[#92400E]">
                          UTR Submitted — Verification Pending
                        </h2>
                        <p className="text-xs text-[#B45309] leading-relaxed">
                          We received your 12-digit UTR{' '}
                          <span className="font-mono font-bold bg-white px-1.5 py-0.5 rounded border border-[#FDE68A]">
                            {upiSession.utrNumber}
                          </span>{' '}
                          for <span className="font-mono font-bold">{formattedTotal}</span>. Keep this page open — as soon as our team approves it (or the bank alert arrives), this screen unlocks automatically.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Expired / Rejected / Failed States */}
                {(isExpired || isRejected || isFailed) && (
                  <div className="p-4 sm:p-5 rounded-2xl border border-[#F8C9C9] bg-[#FDE6E6]/70 space-y-4">
                    <div className="flex items-start gap-3">
                      <XCircle className="w-5 h-5 text-[#C81E1E] mt-0.5 shrink-0" />
                      <div className="space-y-1">
                        <h2 className="text-sm font-bold text-[#991B1B]">
                          {isExpired
                            ? 'UPI Amount Lock Expired'
                            : isRejected
                            ? 'UTR Verification Rejected'
                            : 'Payment Failed'}
                        </h2>
                        <p className="text-xs text-[#C81E1E] leading-relaxed">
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
                      className="w-full py-3 px-4 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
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
                  <div
                    className={`p-5 rounded-2xl border flex flex-col items-center text-center space-y-4 ${
                      focusQr
                        ? 'border-[#0D5C23] bg-[#EEF6EC] ring-2 ring-[#0D5C23]/15'
                        : 'border-[#E1EAE1] bg-[#F7FAF6]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold text-[#111C15]">
                      <QrCode className="w-4 h-4 text-[#0D5C23]" />
                      <span>Scan with GPay, PhonePe, Paytm or BHIM</span>
                    </div>

                    {qrDataUrl ? (
                      <div className="p-3 bg-white border-2 border-[#0D5C23] rounded-2xl shadow-botanical">
                        <img
                          src={qrDataUrl}
                          alt={`UPI QR code for ${formattedTotal}`}
                          className="w-56 h-56 block"
                        />
                      </div>
                    ) : (
                      <div className="w-56 h-56 bg-white border border-[#E1EAE1] rounded-2xl flex items-center justify-center">
                        <Loader2 className="w-5 h-5 animate-spin text-[#0D5C23]" />
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full">
                      <a
                        href={activeUpiIntent}
                        className={`w-full sm:w-auto px-6 py-3.5 bg-[#0D5C23] hover:bg-[#084218] active:scale-[0.97] text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 whitespace-nowrap ${
                          focusUpiApp ? 'ring-2 ring-[#0D5C23]/25 ring-offset-2' : ''
                        }`}
                      >
                        <Smartphone className="w-4 h-4" />
                        <span>Pay via UPI App</span>
                      </a>

                      {mode === 'upi' && upiSession && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(upiSession.upiVpa, 'vpa')}
                          className="w-full sm:w-auto px-4 py-3.5 bg-white border border-[#E1EAE1] hover:border-[#0D5C23] text-[#111C15] rounded-xl text-xs font-mono font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          {copiedVpa ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#0D5C23]" />
                              <span>UPI ID Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-[#0D5C23]" />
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
                  <div
                    ref={utrSectionRef}
                    className={`border rounded-2xl overflow-hidden bg-white ${
                      initialPaymentMode === 'utr'
                        ? 'border-[#0D5C23] ring-2 ring-[#0D5C23]/15'
                        : 'border-[#E1EAE1]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setUtrOpen((prev) => !prev)}
                      className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#F7FAF6] transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-bold text-[#111C15]">
                        Already Paid? Enter 12-Digit UTR
                      </span>
                      {utrOpen ? (
                        <ChevronUp className="w-4 h-4 text-[#5B6B60]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#5B6B60]" />
                      )}
                    </button>

                    {utrOpen && (
                      <form onSubmit={handleSubmitUtr} className="px-4 pb-4 pt-3 border-t border-[#EEF4EE] space-y-3 bg-[#F7FAF6]">
                        <p className="text-[11px] text-[#5B6B60] leading-relaxed">
                          If your UPI app deducted <strong className="text-[#111C15]">{formattedTotal}</strong> and this page hasn&apos;t updated within 30 seconds, enter the 12-digit UTR / UPI Ref ID from your receipt.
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
                            className="flex-1 h-10 px-3.5 text-sm font-mono font-bold tracking-wider bg-white border border-[#E1EAE1] focus:border-[#0D5C23] rounded-xl focus:outline-hidden text-[#111C15]"
                          />
                          <button
                            type="submit"
                            disabled={utrSubmitting || utrInput.length !== 12}
                            className="h-10 px-5 bg-[#0D5C23] hover:bg-[#084218] disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0"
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
                          <p className="text-[11px] font-semibold text-[#C81E1E]">{utrError}</p>
                        )}
                        {utrFeedback && (
                          <p className="text-[11px] font-semibold text-[#0D5C23]">{utrFeedback}</p>
                        )}
                      </form>
                    )}
                  </div>
                )}

                {/* Admin-only Sandbox Bridge Simulator */}
                {mode === 'upi' && upiSession?.simulatorEnabled && isPending && (
                  <div className="p-4 rounded-2xl border-2 border-dashed border-[#4E9E18]/50 bg-[#EEF6EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <FlaskConical className="w-4 h-4 text-[#0D5C23] mt-0.5 shrink-0" />
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#062811]">
                          Admin Test Bridge Webhook
                        </p>
                        <p className="text-[11px] text-[#5B6B60]">
                          Sends a signed HMAC-SHA256 credit alert for exact amount {formattedTotal}.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={simulating}
                      onClick={handleAdminSimulateBridge}
                      className="shrink-0 px-4 py-2.5 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {simulating ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#A8F04B]" />
                      )}
                      <span>Test Bridge Webhook</span>
                    </button>
                  </div>
                )}

                {/* Live Status Footer */}
                {(isPending || isManualReview) && (
                  <div className="pt-3 border-t border-[#EEF4EE] flex items-center justify-between text-[11px] text-[#5B6B60]">
                    <span className="inline-flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#4E9E18] animate-pulse" />
                      <span>
                        {isManualReview
                          ? 'Watching live for admin approval or bank alert'
                          : 'Listening live for instant payment confirmation'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => void fetchStatus(false)}
                      className="font-bold text-[#0D5C23] hover:underline cursor-pointer"
                    >
                      Refresh
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Order Summary Sidebar */}
            <div className="lg:col-span-5 bg-white border border-[#E1EAE1] rounded-2xl shadow-botanical p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#EEF4EE]">
                <h2 className="text-sm font-extrabold text-[#111C15]">Order Summary</h2>
                <span className="text-[11px] font-mono text-[#5B6B60]">{orderId}</span>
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
                          <p className="font-bold text-[#111C15] truncate">
                            {item.title || item.name || 'STEM Kit Item'}
                          </p>
                          <p className="text-[11px] text-[#5B6B60] tabular-nums">
                            Qty {qty} × ₹{price.toLocaleString('en-IN')}
                          </p>
                        </div>
                        <span className="font-bold text-[#111C15] tabular-nums shrink-0">
                          ₹{(price * qty).toLocaleString('en-IN')}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-[#5B6B60]">
                    Hardware kit order verified server-side.
                  </p>
                )}
              </div>

              {mode === 'upi' && upiSession && (() => {
                const diffPaise = upiSession.lockedAmountPaise - upiSession.baseAmountPaise;
                const isDiscount = diffPaise < 0;
                const absDiffFormatted = (Math.abs(diffPaise) / 100).toFixed(2);
                return (
                  <div className="pt-3 border-t border-[#EEF4EE] space-y-1.5 text-xs">
                    <div className="flex justify-between text-[#5B6B60]">
                      <span>Order Subtotal</span>
                      <span className="font-mono tabular-nums">₹{(upiSession.baseAmountPaise / 100).toFixed(2)}</span>
                    </div>
                    {diffPaise !== 0 && (
                      <div className="flex justify-between text-[#5B6B60]">
                        <span>{isDiscount ? 'Instant UPI Discount' : 'Unique Paise Lock'}</span>
                        <span className="font-mono font-bold tabular-nums text-[#0D5C23]">
                          {isDiscount ? `-₹${absDiffFormatted}` : `+₹${absDiffFormatted}`}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="pt-3 border-t border-[#E1EAE1] flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#111C15]">Exact Payable</span>
                <span className="font-mono text-lg font-extrabold text-[#0E6624] tabular-nums">
                  {formattedTotal}
                </span>
              </div>

              <div className="p-3.5 rounded-xl bg-[#EEF6EC] border border-[#DCEAD8] text-[11px] text-[#0D3B18] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0D5C23] mt-0.5 shrink-0" />
                <span>
                  Stock deduction and eligible Kit Digital Lab access update atomically once the exact-paise UPI transfer is verified.
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
