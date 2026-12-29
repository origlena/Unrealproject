import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Loader2,
  Mail,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import { buildAuthUrl, getEmailPrefill, getSafeNextPath } from '../utils/storefront';
import {
  AUTH_INPUT_BASE,
  AuthShell,
  TACTILE_PRIMARY_BTN,
} from '../components/auth/AuthShell';

interface ForgotPasswordPageProps {
  navigate: (path: string, options?: { replace?: boolean }) => void;
}

const isValidEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const ForgotPasswordPage: React.FC<ForgotPasswordPageProps> = ({ navigate }) => {
  const { resetPassword, authConfigured } = useAuth();
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const safeRedirect = getSafeNextPath(search);
  const prefilledEmail = getEmailPrefill(search);
  const loginPath = buildAuthUrl('/login', safeRedirect, prefilledEmail || undefined);

  const [email, setEmail] = useState(prefilledEmail);
  const [loading, setLoading] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  const inFlightRef = useRef(false);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [cooldownSec]);

  const dispatchResetLink = async (trimmedEmail: string) => {
    if (inFlightRef.current || loading) return;
    inFlightRef.current = true;
    setFormError(null);
    try {
      setLoading(true);
      await resetPassword(trimmedEmail);
      setSubmittedEmail(trimmedEmail);
      setCooldownSec(60);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to send reset instructions. Please try again.');
    } finally {
      setLoading(false);
      inFlightRef.current = false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setFormError(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setEmailError('Please enter the email address linked to your account.');
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setEmailError('Please enter a valid email address.');
      return;
    }

    await dispatchResetLink(trimmedEmail);
  };

  return (
    <AuthShell
      navigate={navigate}
      title={submittedEmail ? 'Check your inbox' : 'Reset your password'}
      subtitle={
        submittedEmail
          ? 'We sent a secure reset link so you can choose a new password.'
          : 'Enter your account email and we will send you a secure link to pick a new password.'
      }
      footer={
        <button
          type="button"
          onClick={() => navigate(loginPath)}
          className="inline-flex items-center gap-1.5 font-bold text-[#0D5C23] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Sign In</span>
        </button>
      }
    >
      {submittedEmail ? (
        <div className="space-y-4 animate-auth-step">
          <div className="p-5 border border-[#C6E6D0] bg-[#EEF6EC] rounded-2xl text-center space-y-2.5">
            <div className="w-12 h-12 rounded-xl bg-white border border-[#C6E6D0] text-[#0D5C23] flex items-center justify-center mx-auto">
              <MailCheck className="w-6 h-6" />
            </div>
            <p className="text-xs text-[#111C15] leading-relaxed">
              If an account exists for <strong className="break-all">{submittedEmail}</strong>, a
              password reset link is on its way.
            </p>
            <p className="text-[11px] text-[#5B6B60]">
              Didn&apos;t get the email? Check your Spam or Promotions folder, or resend once the
              timer ends.
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              className="p-3 border border-[#F8C9C9] bg-[#FEE2E2] rounded-xl text-xs font-medium text-[#DC2626] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => navigate(buildAuthUrl('/login', safeRedirect, submittedEmail))}
            className={TACTILE_PRIMARY_BTN}
          >
            <span>Return to Sign In</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="flex items-center justify-between text-[11px] pt-1">
            <button
              type="button"
              onClick={() => {
                setSubmittedEmail(null);
                setFormError(null);
              }}
              className="font-semibold text-[#5B6B60] hover:text-[#111C15] cursor-pointer"
            >
              Try another email
            </button>

            <button
              type="button"
              disabled={loading || cooldownSec > 0}
              onClick={() => void dispatchResetLink(submittedEmail)}
              className="inline-flex items-center gap-1 font-bold text-[#0D5C23] hover:underline disabled:text-[#8A998E] disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
            >
              {loading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              <span className="font-mono">
                {cooldownSec > 0 ? `Resend in ${cooldownSec}s` : 'Resend link'}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4 animate-auth-step">
          {!authConfigured && (
            <div className="p-3 border border-[#FDE68A] bg-[#FEF3C7] rounded-xl text-xs text-[#92400E] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#B45309] mt-0.5 shrink-0" />
              <span>
                Supabase authentication is not configured yet. Add{' '}
                <code className="font-mono text-[11px] bg-white/70 px-1 py-0.5 rounded">VITE_SUPABASE_URL</code>{' '}
                and{' '}
                <code className="font-mono text-[11px] bg-white/70 px-1 py-0.5 rounded">
                  VITE_SUPABASE_PUBLISHABLE_KEY
                </code>{' '}
                to enable password resets.
              </span>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="p-3 border border-[#F8C9C9] bg-[#FEE2E2] rounded-xl text-xs font-medium text-[#DC2626] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="forgot-email" className="block text-xs font-bold text-[#111C15]">
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                  if (formError) setFormError(null);
                }}
                placeholder="you@example.com"
                disabled={loading}
                aria-invalid={Boolean(emailError)}
                className={`${AUTH_INPUT_BASE(Boolean(emailError))} pl-10 pr-3.5`}
              />
            </div>
            {emailError && <p className="text-[11px] font-semibold text-[#DC2626]">{emailError}</p>}
          </div>

          <button type="submit" disabled={loading || cooldownSec > 0} className={TACTILE_PRIMARY_BTN}>
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Sending reset link...</span>
              </>
            ) : (
              <>
                <KeyRound className="w-4 h-4" />
                <span>Send Reset Link</span>
              </>
            )}
          </button>
        </form>
      )}
    </AuthShell>
  );
};
