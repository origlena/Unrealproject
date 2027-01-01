import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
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
  MessageCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { supabase } from '../lib/supabase';
import {
  buildAuthUrl,
  getEmailPrefill,
  getSafeNextPath,
  normalizeIndianMobileInput,
} from '../utils/storefront';
import {
  AUTH_INPUT_BASE,
  AuthCelebration,
  AuthShell,
  TACTILE_PRIMARY_BTN,
} from '../components/auth/AuthShell';
import { OtpCodeInput } from '../components/auth/OtpCodeInput';

interface LoginPageProps {
  navigate: (path: string, options?: { replace?: boolean }) => void;
}

type LoginMethod = 'whatsapp' | 'email';

const isValidEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const LoginPage: React.FC<LoginPageProps> = ({ navigate }) => {
  const {
    signIn,
    refreshProfile,
    currentUser,
    role: authRole,
    needsProfileCompletion: authNeedsProfileCompletion,
    loading: authLoading,
    authConfigured,
    authNotice,
    clearAuthNotice,
  } = useAuth();

  const search = typeof window !== 'undefined' ? window.location.search : '';
  const safeRedirect = getSafeNextPath(search);
  const prefilledEmail = getEmailPrefill(search);
  const resetSuccess = (() => {
    try {
      return new URLSearchParams(search).get('reset') === 'success';
    } catch {
      return false;
    }
  })();

  const signupPath = buildAuthUrl('/signup', safeRedirect);
  const forgotPath = buildAuthUrl('/forgot-password', safeRedirect, prefilledEmail || undefined);

  // Default to Email when arriving with ?email= or ?reset=success, otherwise WhatsApp OTP
  const [method, setMethod] = useState<LoginMethod>(
    prefilledEmail || resetSuccess ? 'email' : 'whatsapp'
  );

  // Email login state
  const [email, setEmail] = useState(prefilledEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // WhatsApp OTP login state
  const [waStep, setWaStep] = useState<'phone' | 'otp'>('phone');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [waLoading, setWaLoading] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);
  const [waInfo, setWaInfo] = useState<string | null>(null);
  const [resendTimer, setResendTimer] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);

  // Celebration transition state
  const [celebrating, setCelebrating] = useState<{ title: string; subtitle: string } | null>(null);

  const sendInFlightRef = useRef(false);
  const verifyInFlightRef = useRef(false);
  const redirectTimerRef = useRef<number | null>(null);

  // Redirect already-authenticated users smoothly instead of flashing login form
  useEffect(() => {
    if (authLoading || celebrating) return;
    if (currentUser) {
      if (authNeedsProfileCompletion) {
        const cpTarget = safeRedirect
          ? `/complete-profile?next=${encodeURIComponent(safeRedirect)}`
          : '/complete-profile';
        navigate(cpTarget, { replace: true });
        return;
      }
      const target = safeRedirect || (authRole === 'admin' ? '/admin' : '/account');
      navigate(target, { replace: true });
    }
  }, [authLoading, celebrating, currentUser, authNeedsProfileCompletion, authRole, safeRedirect, navigate]);

  // Countdown timer for OTP resend
  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = window.setInterval(() => {
      setResendTimer((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [resendTimer]);

  // Cleanup redirect timer on unmount
  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const triggerCelebrationAndRedirect = useCallback(
    (title: string, subtitle: string, role?: string) => {
      const target = safeRedirect || (role === 'admin' ? '/admin' : '/account');
      setCelebrating({ title, subtitle });
      redirectTimerRef.current = window.setTimeout(() => {
        navigate(target, { replace: true });
      }, 720);
    },
    [navigate, safeRedirect]
  );

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailLoading || celebrating) return;
    clearAuthNotice();
    setEmailError(null);
    setPasswordError(null);
    setFormError(null);

    const trimmedEmail = email.trim().toLowerCase();
    let hasValidationError = false;

    if (!trimmedEmail) {
      setEmailError('Please enter your email address.');
      hasValidationError = true;
    } else if (!isValidEmail(trimmedEmail)) {
      setEmailError('Please enter a valid email address.');
      hasValidationError = true;
    }

    if (!password) {
      setPasswordError('Please enter your password.');
      hasValidationError = true;
    }

    if (hasValidationError) return;

    try {
      setEmailLoading(true);
      const result = await signIn(trimmedEmail, password);
      triggerCelebrationAndRedirect(
        'Signed in!',
        safeRedirect ? 'Taking you back where you left off...' : 'Opening your workspace...',
        result.role
      );
    } catch (err: any) {
      setFormError(err?.message || 'Unable to sign in. Please check your credentials and try again.');
    } finally {
      setEmailLoading(false);
    }
  };

  const phoneState = normalizeIndianMobileInput(phoneDigits);

  const handleSendWhatsappOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (sendInFlightRef.current || waLoading || celebrating) return;
    clearAuthNotice();
    setPhoneTouched(true);
    setWaError(null);
    setWaInfo(null);

    if (!phoneState.isValid) {
      setWaError('Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.');
      return;
    }

    sendInFlightRef.current = true;
    try {
      setWaLoading(true);
      const res = await apiRequest<{
        ok: boolean;
        cooldownSeconds?: number;
        data?: { cooldownSeconds?: number };
      }>('/api/auth/whatsapp-otp/send', {
        method: 'POST',
        body: JSON.stringify({ phone: phoneState.digits }),
      });

      const cooldown = Math.max(1, Number(res?.cooldownSeconds ?? res?.data?.cooldownSeconds ?? 60));
      setWaStep('otp');
      setOtpDigits(['', '', '', '', '', '']);
      setResendTimer(cooldown);
      setWaInfo(`6-digit code sent to your WhatsApp (+91 ${phoneState.formatted}).`);
    } catch (err: any) {
      const retryAfter = Number(err?.data?.retryAfterSeconds || 0);
      if (retryAfter > 0) {
        setResendTimer(retryAfter);
      }
      setWaError(
        err?.message ||
          'WhatsApp OTP is temporarily unavailable. Please try Email & Password instead.'
      );
    } finally {
      setWaLoading(false);
      sendInFlightRef.current = false;
    }
  };

  const verifyWhatsappCode = useCallback(
    async (rawCode: string) => {
      if (verifyInFlightRef.current || celebrating) return;
      clearAuthNotice();
      setWaError(null);

      const code = rawCode.replace(/\D+/g, '');
      if (!/^\d{6}$/.test(code)) {
        setWaError('Please enter all 6 digits of your verification code.');
        setShakeKey((k) => k + 1);
        return;
      }

      verifyInFlightRef.current = true;
      try {
        setWaLoading(true);
        const res = await apiRequest<{
          ok: boolean;
          access_token?: string;
          refresh_token?: string;
          isNewUser?: boolean;
          needsProfileCompletion?: boolean;
          user?: { role?: string };
          data?: {
            access_token?: string;
            refresh_token?: string;
            isNewUser?: boolean;
            needsProfileCompletion?: boolean;
            user?: { role?: string };
          };
        }>('/api/auth/whatsapp-otp/verify', {
          method: 'POST',
          body: JSON.stringify({
            phone: phoneState.digits,
            code,
          }),
        });

        const accessToken = res?.access_token || res?.data?.access_token;
        const refreshToken = res?.refresh_token || res?.data?.refresh_token;
        const role = res?.user?.role || res?.data?.user?.role || 'customer';
        const isNewUser = Boolean(res?.isNewUser ?? res?.data?.isNewUser);
        const needsOnboarding = Boolean(
          isNewUser || (res?.needsProfileCompletion ?? res?.data?.needsProfileCompletion)
        );

        if (!accessToken || !refreshToken || !supabase) {
          throw new Error('Unable to start your authenticated session. Please try again.');
        }

        const { error: sessionErr } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (sessionErr) throw sessionErr;

        // Wait for AuthContext hydration before redirecting so guards see the active session
        await refreshProfile().catch(() => {});

        if (needsOnboarding) {
          const cpTarget = safeRedirect
            ? `/complete-profile?next=${encodeURIComponent(safeRedirect)}`
            : '/complete-profile';
          setCelebrating({
            title: 'WhatsApp Verified!',
            subtitle: 'One quick step to finish setting up your account...',
          });
          redirectTimerRef.current = window.setTimeout(() => {
            navigate(cpTarget, { replace: true });
          }, 550);
          return;
        }

        triggerCelebrationAndRedirect(
          'WhatsApp Verified!',
          safeRedirect ? 'Taking you right back...' : 'Launching your CraftoLearn hub...',
          role
        );
      } catch (err: any) {
        setWaError(err?.message || 'Incorrect or expired verification code.');
        setShakeKey((k) => k + 1);
      } finally {
        setWaLoading(false);
        verifyInFlightRef.current = false;
      }
    },
    [celebrating, clearAuthNotice, navigate, phoneState.digits, refreshProfile, safeRedirect, triggerCelebrationAndRedirect]
  );

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void verifyWhatsappCode(otpDigits.join(''));
  };

  if (celebrating) {
    return (
      <AuthShell
        navigate={navigate}
        title="You're in!"
        subtitle="Verified with CraftoLearn."
      >
        <AuthCelebration title={celebrating.title} subtitle={celebrating.subtitle} />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      navigate={navigate}
      title="Welcome back"
      subtitle="Sign in to track your kit orders, manage addresses, and open your 5-step Learn Guides."
      footer={
        <>
          New to CraftoLearn?{' '}
          <button
            type="button"
            onClick={() => navigate(signupPath)}
            className="font-bold text-[#2563EB] hover:underline cursor-pointer"
          >
            Create an account
          </button>
        </>
      }
    >
      {!authConfigured && (
        <div className="p-3 border border-[#FDE68A] bg-[#FFFBEB] rounded-xl text-xs text-[#92400E] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-[#92400E] mt-0.5 shrink-0" />
          <span>
            Supabase authentication is not configured yet. Add{' '}
            <code className="font-mono text-[11px] bg-white/70 px-1 py-0.5 rounded">VITE_SUPABASE_URL</code>{' '}
            and{' '}
            <code className="font-mono text-[11px] bg-white/70 px-1 py-0.5 rounded">
              VITE_SUPABASE_PUBLISHABLE_KEY
            </code>{' '}
            to enable sign-in.
          </span>
        </div>
      )}

      {authNotice && (
        <div
          role="alert"
          className="p-3 border border-[#F8C9C9] bg-[#FEE2E2] rounded-xl text-xs font-medium text-[#DC2626] flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{authNotice}</span>
        </div>
      )}

      {resetSuccess && !authNotice && (
        <div className="p-3 border border-[#C6E6D0] bg-[#EFF6FF] rounded-xl text-xs font-medium text-[#2563EB] flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>Your password has been updated. Sign in with your new password below.</span>
        </div>
      )}

      {/* Sliding Pill Method Switcher */}
      <div
        role="tablist"
        aria-label="Sign-in method"
        className="relative grid grid-cols-2 p-1 rounded-xl bg-[#F1F5F9] border border-[#DCE6DC]"
      >
        <span
          aria-hidden="true"
          className={`absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-white shadow-sm border border-[#DCE6DC]/70 transition-transform duration-250 ease-out pointer-events-none ${
            method === 'email' ? 'translate-x-full' : 'translate-x-0'
          }`}
        />
        <button
          type="button"
          role="tab"
          aria-selected={method === 'whatsapp'}
          onClick={() => {
            setMethod('whatsapp');
            setFormError(null);
          }}
          className={`relative z-10 h-9 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            method === 'whatsapp' ? 'text-[#2563EB]' : 'text-[#334155] hover:text-[#0F172A]'
          }`}
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
          <span>WhatsApp OTP</span>
          <span className="hidden sm:inline-block ml-0.5 px-1.5 py-0.5 rounded bg-[#C4F82A] text-[#0F172A] text-[9px] font-extrabold leading-none">
            Fastest
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={method === 'email'}
          onClick={() => {
            setMethod('email');
            setWaError(null);
          }}
          className={`relative z-10 h-9 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            method === 'email' ? 'text-[#2563EB]' : 'text-[#334155] hover:text-[#0F172A]'
          }`}
        >
          <Mail className="w-3.5 h-3.5 shrink-0" />
          <span>Email &amp; Password</span>
        </button>
      </div>

      {method === 'whatsapp' ? (
        waStep === 'phone' ? (
          <form
            key="wa-phone"
            onSubmit={handleSendWhatsappOtp}
            noValidate
            className="space-y-4 animate-auth-step"
          >
            {waError && (
              <div
                role="alert"
                className="p-3 border border-[#F8C9C9] bg-[#FEE2E2] rounded-xl text-xs font-medium text-[#DC2626] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{waError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="login-whatsapp-phone" className="block text-xs font-bold text-[#0F172A]">
                WhatsApp mobile number
              </label>
              <div
                className={`flex items-stretch rounded-xl border bg-[#F1F5F9] focus-within:bg-white focus-within:ring-2 overflow-hidden transition-all ${
                  phoneTouched && phoneDigits && !phoneState.isValid
                    ? 'border-[#DC2626] focus-within:border-[#DC2626] focus-within:ring-[#DC2626]/15'
                    : phoneState.isValid
                    ? 'border-[#2563EB] focus-within:border-[#2563EB] focus-within:ring-[#2563EB]/15'
                    : 'border-[#DCE6DC] focus-within:border-[#2563EB] focus-within:ring-[#2563EB]/15'
                }`}
              >
                <span className="px-3.5 inline-flex items-center font-mono text-sm font-bold text-[#0F172A] border-r border-[#DCE6DC] bg-[#EFF6FF] select-none">
                  +91
                </span>
                <input
                  id="login-whatsapp-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  value={phoneDigits}
                  onChange={(e) => {
                    const normalized = normalizeIndianMobileInput(e.target.value);
                    setPhoneDigits(normalized.digits);
                    if (waError) setWaError(null);
                  }}
                  onPaste={(e) => {
                    e.preventDefault();
                    const pasted = e.clipboardData.getData('text');
                    const normalized = normalizeIndianMobileInput(pasted);
                    setPhoneDigits(normalized.digits);
                    setPhoneTouched(true);
                    if (waError) setWaError(null);
                  }}
                  onBlur={() => setPhoneTouched(true)}
                  placeholder="9876543210"
                  disabled={waLoading}
                  className="flex-1 h-11 px-3.5 bg-transparent text-sm font-mono font-semibold tracking-wider text-[#0F172A] placeholder:text-[#64748B] placeholder:font-normal focus:outline-hidden disabled:opacity-60"
                />
                {phoneState.isValid && (
                  <span className="pr-3 inline-flex items-center text-[#2563EB]" aria-hidden="true">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] min-h-[16px]">
                <span className={phoneTouched && phoneDigits && !phoneState.isValid ? 'text-[#DC2626] font-semibold' : 'text-[#334155]'}>
                  {phoneState.isValid
                    ? `Ready to send to +91 ${phoneState.formatted}`
                    : phoneTouched && phoneDigits
                    ? 'Must be 10 digits starting with 6–9'
                    : 'Paste +91 or 0-prefixed numbers — we clean it automatically.'}
                </span>
                <span className="font-mono text-[#64748B] shrink-0 ml-2">
                  {phoneDigits.length}/10
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={waLoading || resendTimer > 0}
              className={TACTILE_PRIMARY_BTN}
            >
              {waLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending OTP...</span>
                </>
              ) : resendTimer > 0 ? (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span className="font-mono">Wait {resendTimer}s to resend</span>
                </>
              ) : (
                <>
                  <span>Send OTP on WhatsApp</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form
            key="wa-otp"
            onSubmit={handleVerifySubmit}
            noValidate
            className="space-y-4 animate-auth-step"
          >
            {waInfo && !waError && (
              <div className="p-3 border border-[#C6E6D0] bg-[#EFF6FF] rounded-xl text-xs text-[#2563EB] font-medium flex items-start gap-2">
                <MessageCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{waInfo}</span>
              </div>
            )}

            {waError && (
              <div
                role="alert"
                className="p-3 border border-[#F8C9C9] bg-[#FEE2E2] rounded-xl text-xs font-medium text-[#DC2626] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{waError}</span>
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#0F172A]">Enter 6-digit code</span>
                <button
                  type="button"
                  disabled={waLoading}
                  onClick={() => {
                    setWaStep('phone');
                    setWaError(null);
                    setWaInfo(null);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer disabled:opacity-50"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Change Number</span>
                </button>
              </div>

              <OtpCodeInput
                digits={otpDigits}
                onChange={(next) => {
                  setOtpDigits(next);
                  if (waError) setWaError(null);
                }}
                disabled={waLoading}
                hasError={Boolean(waError)}
                shakeKey={shakeKey}
                onComplete={(completedCode) => {
                  void verifyWhatsappCode(completedCode);
                }}
              />
            </div>

            <button
              type="submit"
              disabled={waLoading || otpDigits.join('').length !== 6}
              className={TACTILE_PRIMARY_BTN}
            >
              {waLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <span>Verify &amp; Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between text-[11px] text-[#334155]">
              <span>Didn&apos;t get the WhatsApp message?</span>
              <button
                type="button"
                disabled={waLoading || resendTimer > 0}
                onClick={() => void handleSendWhatsappOtp()}
                className="font-bold text-[#2563EB] hover:underline disabled:text-[#64748B] disabled:no-underline cursor-pointer disabled:cursor-not-allowed inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" />
                <span className="font-mono">
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                </span>
              </button>
            </div>
          </form>
        )
      ) : (
        <form
          key="email-form"
          onSubmit={handleEmailSubmit}
          noValidate
          className="space-y-4 animate-auth-step"
        >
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
            <label htmlFor="login-email" className="block text-xs font-bold text-[#0F172A]">
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                  if (formError) setFormError(null);
                }}
                placeholder="you@example.com"
                disabled={emailLoading}
                aria-invalid={Boolean(emailError)}
                className={`${AUTH_INPUT_BASE(Boolean(emailError))} pl-10 pr-3.5`}
              />
            </div>
            {emailError && <p className="text-[11px] font-semibold text-[#DC2626]">{emailError}</p>}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="block text-xs font-bold text-[#0F172A]">
                Password
              </label>
              <button
                type="button"
                onClick={() => navigate(forgotPath)}
                className="text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (passwordError) setPasswordError(null);
                  if (formError) setFormError(null);
                }}
                placeholder="Enter your password"
                disabled={emailLoading}
                aria-invalid={Boolean(passwordError)}
                className={`${AUTH_INPUT_BASE(Boolean(passwordError))} pl-10 pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {passwordError && (
              <p className="text-[11px] font-semibold text-[#DC2626]">{passwordError}</p>
            )}
          </div>

          <button type="submit" disabled={emailLoading} className={TACTILE_PRIMARY_BTN}>
            {emailLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      )}

      <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-center gap-1.5 text-[11px] text-[#334155]">
        <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
        <span>Protected by encrypted authentication sessions</span>
      </div>
    </AuthShell>
  );
};
