import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { apiRequest } from '../lib/api';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  buildAuthUrl,
  getSafeNextPath,
  normalizeIndianMobileInput,
} from '../utils/storefront';
import {
  AUTH_INPUT_BASE,
  AuthCelebration,
  AuthShell,
  PasswordStrengthMeter,
  TACTILE_PRIMARY_BTN,
} from '../components/auth/AuthShell';
import { OtpCodeInput } from '../components/auth/OtpCodeInput';

interface SignupPageProps {
  navigate: (path: string, options?: { replace?: boolean }) => void;
}

const isValidEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

interface FieldErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
}

interface VerifySignupResponse {
  ok: boolean;
  access_token: string;
  refresh_token: string;
  expires_at?: number | null;
  error?: string;
}

interface SendOtpResponse {
  ok: boolean;
  sent?: boolean;
  cooldownSeconds?: number;
  expiresInMinutes?: number;
  retryAfterSeconds?: number;
  error?: string;
}

export const SignupPage: React.FC<SignupPageProps> = ({ navigate }) => {
  const { authConfigured, currentUser, role: authRole, loading: authLoading, refreshProfile } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isEmailConflict, setIsEmailConflict] = useState(false);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [celebrating, setCelebrating] = useState(false);

  const sendInFlightRef = useRef(false);
  const verifyInFlightRef = useRef(false);
  const redirectTimerRef = useRef<number | null>(null);

  const search = typeof window !== 'undefined' ? window.location.search : '';
  const safeRedirect = getSafeNextPath(search);
  const loginPath = buildAuthUrl('/login', safeRedirect);
  const conflictLoginPath = buildAuthUrl('/login', safeRedirect, email.trim().toLowerCase());

  // Redirect already-authenticated users cleanly
  useEffect(() => {
    if (authLoading || celebrating) return;
    if (currentUser) {
      const target = safeRedirect || (authRole === 'admin' ? '/admin' : '/account');
      navigate(target, { replace: true });
    }
  }, [authLoading, celebrating, currentUser, authRole, safeRedirect, navigate]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const clearFieldError = (key: keyof FieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError(null);
    if (isEmailConflict) setIsEmailConflict(false);
  };

  const requestCode = async (cleanEmail: string) => {
    if (sendInFlightRef.current || sendingOtp) return;
    sendInFlightRef.current = true;
    setFormError(null);
    setIsEmailConflict(false);
    setInfoNotice(null);
    setSendingOtp(true);
    try {
      const res = await apiRequest<SendOtpResponse>('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({
          email: cleanEmail.toLowerCase(),
          purpose: 'signup',
        }),
      });
      setOtpDigits(['', '', '', '', '', '']);
      setCooldownSec(Math.max(1, Number(res?.cooldownSeconds || 60)));
      setStep(2);
      setInfoNotice(
        `6-digit code sent to ${cleanEmail.toLowerCase()}. Check your inbox (and Spam/Promotions).`
      );
    } catch (err: any) {
      const retryAfter = Number(err?.data?.retryAfterSeconds || 0);
      if (retryAfter > 0) {
        setCooldownSec(retryAfter);
      }
      if (err?.status === 409) {
        setIsEmailConflict(true);
      }
      setFormError(err?.message || 'Unable to send verification code. Please try again.');
    } finally {
      setSendingOtp(false);
      sendInFlightRef.current = false;
    }
  };

  const handleStepOneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingOtp || verifying) return;
    setFormError(null);
    setIsEmailConflict(false);
    const errors: FieldErrors = {};

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const phoneState = normalizeIndianMobileInput(phone);

    if (cleanName.length < 2) {
      errors.fullName = 'Please enter your full name (at least 2 characters).';
    }

    if (!cleanEmail) {
      errors.email = 'Please enter your email address.';
    } else if (!isValidEmail(cleanEmail)) {
      errors.email = 'Please enter a valid email address.';
    }

    if (phone.trim() && !phoneState.isValid) {
      errors.phone = 'Enter a valid 10-digit Indian mobile number or leave blank.';
    }

    if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters long.';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Please confirm your password.';
    } else if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    await requestCode(cleanEmail);
  };

  const verifySignupCode = useCallback(
    async (rawCode: string) => {
      if (verifyInFlightRef.current || celebrating) return;
      setFormError(null);

      const code = rawCode.replace(/\D+/g, '');
      if (!/^\d{6}$/.test(code)) {
        setFormError('Please enter the complete 6-digit verification code.');
        setShakeKey((k) => k + 1);
        return;
      }

      const phoneState = normalizeIndianMobileInput(phone);
      verifyInFlightRef.current = true;
      try {
        setVerifying(true);
        const res = await apiRequest<VerifySignupResponse>('/api/auth/otp/verify-signup', {
          method: 'POST',
          body: JSON.stringify({
            name: fullName.trim(),
            email: email.trim().toLowerCase(),
            phone: phoneState.isValid ? `+91${phoneState.digits}` : undefined,
            password,
            code,
          }),
        });

        if (supabase && res?.access_token && res?.refresh_token) {
          const { error: sessionErr } = await supabase.auth.setSession({
            access_token: res.access_token,
            refresh_token: res.refresh_token,
          });
          if (sessionErr) {
            console.warn('Could not persist browser session after verified signup:', sessionErr.message);
          } else {
            await refreshProfile().catch(() => {});
          }
        }

        setCelebrating(true);
        redirectTimerRef.current = window.setTimeout(() => {
          navigate(safeRedirect || '/account', { replace: true });
        }, 720);
      } catch (err: any) {
        if (err?.status === 409) {
          setIsEmailConflict(true);
        }
        setFormError(
          err?.message || 'Unable to verify code. Please check the digits and try again.'
        );
        setShakeKey((k) => k + 1);
      } finally {
        setVerifying(false);
        verifyInFlightRef.current = false;
      }
    },
    [celebrating, email, fullName, navigate, password, phone, refreshProfile, safeRedirect]
  );

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void verifySignupCode(otpDigits.join(''));
  };

  const cleanEmailLower = email.trim().toLowerCase();
  const isBusy = sendingOtp || verifying;

  if (celebrating) {
    return (
      <AuthShell
        navigate={navigate}
        title="Account ready!"
        subtitle="Welcome to CraftoLearn."
      >
        <AuthCelebration
          title="Welcome aboard!"
          subtitle={
            safeRedirect
              ? 'Taking you back to finish what you started...'
              : 'Opening your Maker account...'
          }
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      navigate={navigate}
      title={step === 1 ? 'Create your Maker account' : 'Verify your email'}
      subtitle={
        step === 1
          ? 'Order hardware kits, track deliveries, and unlock your 5-step Learn Guides.'
          : 'One quick check — enter the 6-digit code we sent to your inbox.'
      }
      stepIndicator={
        <div className="flex items-center gap-2 text-[11px] font-bold">
          <span
            className={`px-2.5 py-0.5 rounded-md transition-colors ${
              step === 1
                ? 'bg-[#0D5C23] text-white'
                : 'bg-[#E3F4E0] text-[#0D5C23]'
            }`}
          >
            1. Details
          </span>
          <span className="text-[#8A998E]" aria-hidden="true">→</span>
          <span
            className={`px-2.5 py-0.5 rounded-md transition-colors ${
              step === 2
                ? 'bg-[#0D5C23] text-white'
                : 'bg-[#EEF4EE] text-[#8A998E]'
            }`}
          >
            2. Email OTP
          </span>
        </div>
      }
      footer={
        <>
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => navigate(loginPath)}
            className="font-bold text-[#0D5C23] hover:underline cursor-pointer"
          >
            Sign in
          </button>
        </>
      }
    >
      {step === 2 ? (
        <form
          key="signup-step-2"
          onSubmit={handleVerifySubmit}
          noValidate
          className="space-y-4 animate-auth-step"
        >
          <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F5F8F4] border border-[#DCE6DC]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#E3F4E0] text-[#0D5C23] flex items-center justify-center shrink-0">
                <MailCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-[#5B6B60]">Sent to</p>
                <p className="text-xs font-bold text-[#111C15] truncate">{cleanEmailLower}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setStep(1);
                setFormError(null);
                setInfoNotice(null);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0D5C23] hover:underline cursor-pointer disabled:opacity-60 shrink-0"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>Change Email</span>
            </button>
          </div>

          {infoNotice && !formError && (
            <div className="p-3 border border-[#C6E6D0] bg-[#EEF6EC] rounded-xl text-[11px] font-medium text-[#0D5C23] flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{infoNotice}</span>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="p-3 border border-[#F8C9C9] bg-[#FEE2E2] rounded-xl text-xs font-medium text-[#DC2626] space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
              {isEmailConflict && (
                <button
                  type="button"
                  onClick={() => navigate(conflictLoginPath)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0D5C23] hover:underline cursor-pointer"
                >
                  <span>Sign In Instead</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <OtpCodeInput
            digits={otpDigits}
            onChange={(next) => {
              setOtpDigits(next);
              if (formError) setFormError(null);
            }}
            disabled={isBusy}
            hasError={Boolean(formError)}
            shakeKey={shakeKey}
            onComplete={(completedCode) => {
              void verifySignupCode(completedCode);
            }}
          />

          <button
            type="submit"
            disabled={isBusy || otpDigits.join('').length !== 6}
            className={TACTILE_PRIMARY_BTN}
          >
            {verifying ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Verifying &amp; Creating Account...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Verify &amp; Create Account</span>
              </>
            )}
          </button>

          <div className="pt-2 border-t border-[#EEF4EE] flex items-center justify-between text-[11px] text-[#5B6B60]">
            <span>Didn&apos;t get the email? Check Spam/Promotions</span>
            <button
              type="button"
              disabled={isBusy || cooldownSec > 0}
              onClick={() => void requestCode(cleanEmailLower)}
              className="inline-flex items-center gap-1 font-bold text-[#0D5C23] hover:underline cursor-pointer disabled:text-[#8A998E] disabled:no-underline disabled:cursor-not-allowed shrink-0 ml-2"
            >
              {sendingOtp ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              <span className="font-mono">
                {cooldownSec > 0 ? `Resend in ${cooldownSec}s` : 'Resend'}
              </span>
            </button>
          </div>
        </form>
      ) : (
        <form
          key="signup-step-1"
          onSubmit={handleStepOneSubmit}
          noValidate
          className="space-y-3.5 animate-auth-step"
        >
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
                to enable registration.
              </span>
            </div>
          )}

          {formError && (
            <div
              role="alert"
              className="p-3 border border-[#F8C9C9] bg-[#FEE2E2] rounded-xl text-xs font-medium text-[#DC2626] space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
              {isEmailConflict && (
                <button
                  type="button"
                  onClick={() => navigate(conflictLoginPath)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#DCE6DC] text-xs font-bold text-[#0D5C23] hover:bg-[#EEF6EC] transition-colors cursor-pointer"
                >
                  <span>Sign In Instead</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="signup-name" className="block text-xs font-bold text-[#111C15]">
              Full name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  clearFieldError('fullName');
                }}
                placeholder="Aarav Sen"
                disabled={isBusy}
                aria-invalid={Boolean(fieldErrors.fullName)}
                className={`${AUTH_INPUT_BASE(Boolean(fieldErrors.fullName))} pl-10 pr-3.5`}
              />
            </div>
            {fieldErrors.fullName && (
              <p className="text-[11px] font-semibold text-[#DC2626]">{fieldErrors.fullName}</p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="signup-email" className="block text-xs font-bold text-[#111C15]">
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError('email');
                }}
                placeholder="you@example.com"
                disabled={isBusy}
                aria-invalid={Boolean(fieldErrors.email)}
                className={`${AUTH_INPUT_BASE(Boolean(fieldErrors.email))} pl-10 pr-3.5`}
              />
            </div>
            {fieldErrors.email && (
              <p className="text-[11px] font-semibold text-[#DC2626]">{fieldErrors.email}</p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="signup-phone" className="block text-xs font-bold text-[#111C15]">
              Mobile phone <span className="font-normal text-[#8A998E]">(optional)</span>
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="signup-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearFieldError('phone');
                }}
                placeholder="+91 98765 43210"
                disabled={isBusy}
                aria-invalid={Boolean(fieldErrors.phone)}
                className={`${AUTH_INPUT_BASE(Boolean(fieldErrors.phone))} pl-10 pr-3.5 font-mono text-[13px]`}
              />
            </div>
            {fieldErrors.phone && (
              <p className="text-[11px] font-semibold text-[#DC2626]">{fieldErrors.phone}</p>
            )}
          </div>

          <div className="space-y-1">
            <label htmlFor="signup-password" className="block text-xs font-bold text-[#111C15]">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
                placeholder="Minimum 6 characters"
                disabled={isBusy}
                aria-invalid={Boolean(fieldErrors.password)}
                className={`${AUTH_INPUT_BASE(Boolean(fieldErrors.password))} pl-10 pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8A998E] hover:text-[#111C15] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <PasswordStrengthMeter password={password} />
            {fieldErrors.password && (
              <p className="text-[11px] font-semibold text-[#DC2626]">{fieldErrors.password}</p>
            )}
          </div>

          <div className="space-y-1">
            <label
              htmlFor="signup-confirm-password"
              className="block text-xs font-bold text-[#111C15]"
            >
              Confirm password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="signup-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  clearFieldError('confirmPassword');
                }}
                placeholder="Re-enter your password"
                disabled={isBusy}
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                className={`${AUTH_INPUT_BASE(Boolean(fieldErrors.confirmPassword))} pl-10 pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8A998E] hover:text-[#111C15] cursor-pointer"
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {fieldErrors.confirmPassword && (
              <p className="text-[11px] font-semibold text-[#DC2626]">
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>

          <button type="submit" disabled={isBusy} className={`${TACTILE_PRIMARY_BTN} mt-1`}>
            {sendingOtp ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Sending code...</span>
              </>
            ) : (
              <>
                <span>Send Verification Code</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <p className="text-[11px] text-[#5B6B60] text-center leading-relaxed pt-1">
            By signing up, you agree to our{' '}
            <button
              type="button"
              onClick={() => navigate('/terms')}
              className="font-semibold text-[#0D5C23] hover:underline cursor-pointer"
            >
              Terms
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => navigate('/privacy')}
              className="font-semibold text-[#0D5C23] hover:underline cursor-pointer"
            >
              Privacy Policy
            </button>
            .
          </p>
        </form>
      )}
    </AuthShell>
  );
};
