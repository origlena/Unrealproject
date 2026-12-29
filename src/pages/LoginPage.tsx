import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { Logo } from '../components/common/Logo';
import { apiRequest } from '../lib/api';
import { supabase } from '../lib/supabase';
import { buildAuthUrl, getSafeNextPath } from '../utils/storefront';

interface LoginPageProps {
  navigate: (path: string) => void;
}

type LoginMethod = 'email' | 'whatsapp';

const isValidEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const isValidIndianMobile = (value: string): boolean => /^[6-9]\d{9}$/.test(value.replace(/\D+/g, ''));

export const LoginPage: React.FC<LoginPageProps> = ({ navigate }) => {
  const { signIn, authConfigured } = useAuth();
  const [method, setMethod] = useState<LoginMethod>('email');

  // Email login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // WhatsApp OTP login state
  const [waStep, setWaStep] = useState<'phone' | 'otp'>('phone');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [waLoading, setWaLoading] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);
  const [waInfo, setWaInfo] = useState<string | null>(null);
  const [resendTimer, setResendTimer] = useState(0);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const safeRedirect = getSafeNextPath(window.location.search);
  const signupPath = buildAuthUrl('/signup', safeRedirect);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setInterval(() => {
      setResendTimer((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [resendTimer]);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    setPasswordError(null);
    setFormError(null);

    const trimmedEmail = email.trim();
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
      setLoading(true);
      const result = await signIn(trimmedEmail, password);
      if (safeRedirect) {
        navigate(safeRedirect);
      } else if (result.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/account');
      }
    } catch (err: any) {
      setFormError(err?.message || 'Unable to sign in. Please check your credentials and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendWhatsappOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setWaError(null);
    setWaInfo(null);

    const cleaned = phoneDigits.replace(/\D+/g, '');
    if (!isValidIndianMobile(cleaned)) {
      setWaError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    try {
      setWaLoading(true);
      const res = await apiRequest<{
        ok: boolean;
        cooldownSeconds?: number;
        data?: { cooldownSeconds?: number };
      }>('/api/auth/whatsapp-otp/send', {
        method: 'POST',
        body: JSON.stringify({ phone: cleaned }),
      });

      const cooldown = res?.cooldownSeconds ?? res?.data?.cooldownSeconds ?? 60;
      setWaStep('otp');
      setOtpDigits(['', '', '', '', '', '']);
      setResendTimer(cooldown);
      setWaInfo(`We sent a 6-digit code to +91 ${cleaned} on WhatsApp.`);
      setTimeout(() => otpRefs.current[0]?.focus(), 80);
    } catch (err: any) {
      setWaError(err?.message || 'Unable to send WhatsApp OTP right now. Please try Email.');
    } finally {
      setWaLoading(false);
    }
  };

  const handleOtpChange = (index: number, raw: string) => {
    const digit = raw.replace(/\D+/g, '').slice(-1);
    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = digit;
      return next;
    });
    if (waError) setWaError(null);
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D+/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    const focusIdx = Math.min(5, pasted.length);
    otpRefs.current[focusIdx]?.focus();
  };

  const handleVerifyWhatsappOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaError(null);

    const code = otpDigits.join('');
    if (!/^\d{6}$/.test(code)) {
      setWaError('Please enter all 6 digits of your verification code.');
      return;
    }

    try {
      setWaLoading(true);
      const res = await apiRequest<{
        ok: boolean;
        access_token?: string;
        refresh_token?: string;
        user?: { role?: string };
        data?: {
          access_token?: string;
          refresh_token?: string;
          user?: { role?: string };
        };
      }>('/api/auth/whatsapp-otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          phone: phoneDigits.replace(/\D+/g, ''),
          code,
        }),
      });

      const accessToken = res?.access_token || res?.data?.access_token;
      const refreshToken = res?.refresh_token || res?.data?.refresh_token;
      const role = res?.user?.role || res?.data?.user?.role || 'customer';

      if (!accessToken || !refreshToken || !supabase) {
        throw new Error('Unable to start your authenticated session. Please try again.');
      }

      const { error: sessionErr } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (sessionErr) throw sessionErr;

      if (safeRedirect) {
        navigate(safeRedirect);
      } else if (role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/account');
      }
    } catch (err: any) {
      setWaError(err?.message || 'Invalid or expired verification code.');
    } finally {
      setWaLoading(false);
    }
  };

  return (
    <div className="relative min-h-[82vh] overflow-hidden bg-gradient-to-b from-[#EEF6EC] via-[#F7FAF6] to-[#FFFFFF] flex items-center justify-center px-4 py-10 sm:py-14">
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 220"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 sm:h-36 w-full opacity-90"
      >
        <path
          d="M0,128 C240,190 480,60 760,120 C1040,180 1240,90 1440,118 L1440,220 L0,220 Z"
          fill="#E3F4E0"
        />
        <path
          d="M0,164 C300,110 560,206 900,152 C1140,114 1320,160 1440,148 L1440,220 L0,220 Z"
          fill="#0D5C23"
          fillOpacity="0.08"
        />
      </svg>

      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <Logo variant="full" size="lg" subtitle="by Origlena" onClick={() => navigate('/')} />
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#111C15] tracking-tight">
              Welcome Back
            </h1>
            <p className="text-xs text-[#5B6B60] max-w-xs mx-auto">
              Sign in to track your kit orders, manage addresses, and open your Digital Labs.
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 border border-[#E1EAE1] bg-white rounded-2xl shadow-botanical space-y-4">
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
                to enable sign-in.
              </span>
            </div>
          )}

          {/* Method Switcher: Email | WhatsApp OTP */}
          <div
            role="tablist"
            aria-label="Sign-in method"
            className="grid grid-cols-2 p-1 rounded-xl bg-[#F7FAF6] border border-[#E1EAE1]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={method === 'email'}
              onClick={() => {
                setMethod('email');
                setWaError(null);
              }}
              className={`h-9 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                method === 'email'
                  ? 'bg-[#0D5C23] text-white'
                  : 'text-[#5B6B60] hover:text-[#111C15]'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={method === 'whatsapp'}
              onClick={() => {
                setMethod('whatsapp');
                setFormError(null);
              }}
              className={`h-9 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                method === 'whatsapp'
                  ? 'bg-[#0D5C23] text-white'
                  : 'text-[#5B6B60] hover:text-[#111C15]'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp OTP</span>
            </button>
          </div>

          {method === 'email' ? (
            <form onSubmit={handleEmailSubmit} noValidate className="space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="p-3 border border-[#F8C9C9] bg-[#FDE6E6] rounded-xl text-xs text-[#C81E1E] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-xs font-bold text-[#111C15]">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    disabled={loading}
                    aria-invalid={Boolean(emailError)}
                    className={`w-full h-11 pl-10 pr-3.5 rounded-xl border bg-[#EEF4EE]/60 text-sm text-[#111C15] placeholder:text-[#8A998E] focus:outline-hidden focus:bg-white focus:ring-2 transition-colors disabled:opacity-60 ${
                      emailError
                        ? 'border-[#C81E1E] focus:border-[#C81E1E] focus:ring-[#C81E1E]/15'
                        : 'border-[#E1EAE1] focus:border-[#0D5C23] focus:ring-[#0D5C23]/12'
                    }`}
                  />
                </div>
                {emailError && <p className="text-[11px] font-semibold text-[#C81E1E]">{emailError}</p>}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="login-password" className="block text-xs font-bold text-[#111C15]">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => navigate('/forgot-password')}
                    className="text-[11px] font-bold text-[#0D5C23] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                    disabled={loading}
                    aria-invalid={Boolean(passwordError)}
                    className={`w-full h-11 pl-10 pr-10 rounded-xl border bg-[#EEF4EE]/60 text-sm text-[#111C15] placeholder:text-[#8A998E] focus:outline-hidden focus:bg-white focus:ring-2 transition-colors disabled:opacity-60 ${
                      passwordError
                        ? 'border-[#C81E1E] focus:border-[#C81E1E] focus:ring-[#C81E1E]/15'
                        : 'border-[#E1EAE1] focus:border-[#0D5C23] focus:ring-[#0D5C23]/12'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8A998E] hover:text-[#111C15] transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {passwordError && (
                  <p className="text-[11px] font-semibold text-[#C81E1E]">{passwordError}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] active:scale-[0.97] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-60 shadow-botanical"
              >
                {loading ? (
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
          ) : waStep === 'phone' ? (
            <form onSubmit={handleSendWhatsappOtp} noValidate className="space-y-4">
              {waError && (
                <div
                  role="alert"
                  className="p-3 border border-[#F8C9C9] bg-[#FDE6E6] rounded-xl text-xs text-[#C81E1E] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{waError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="login-whatsapp-phone" className="block text-xs font-bold text-[#111C15]">
                  WhatsApp mobile number
                </label>
                <div className="flex items-stretch rounded-xl border border-[#E1EAE1] bg-[#EEF4EE]/60 focus-within:bg-white focus-within:border-[#0D5C23] focus-within:ring-2 focus-within:ring-[#0D5C23]/12 overflow-hidden transition-colors">
                  <span className="px-3.5 inline-flex items-center text-sm font-bold text-[#111C15] border-r border-[#E1EAE1] bg-[#EEF6EC] select-none">
                    +91
                  </span>
                  <input
                    id="login-whatsapp-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    value={phoneDigits}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D+/g, '').slice(0, 10);
                      setPhoneDigits(digits);
                      if (waError) setWaError(null);
                    }}
                    placeholder="9876543210"
                    disabled={waLoading}
                    className="flex-1 h-11 px-3.5 bg-transparent text-sm font-mono tracking-wide text-[#111C15] placeholder:text-[#8A998E] focus:outline-hidden disabled:opacity-60"
                  />
                </div>
                <p className="text-[11px] text-[#5B6B60]">
                  We&apos;ll send a 6-digit login code directly to your WhatsApp.
                </p>
              </div>

              <button
                type="submit"
                disabled={waLoading}
                className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] active:scale-[0.97] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-60 shadow-botanical"
              >
                {waLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending OTP...</span>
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
            <form onSubmit={handleVerifyWhatsappOtp} noValidate className="space-y-4">
              {waInfo && (
                <div className="p-3 border border-[#CBE2C8] bg-[#EEF6EC] rounded-xl text-xs text-[#0D5C23] font-medium">
                  {waInfo}
                </div>
              )}

              {waError && (
                <div
                  role="alert"
                  className="p-3 border border-[#F8C9C9] bg-[#FDE6E6] rounded-xl text-xs text-[#C81E1E] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{waError}</span>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#111C15] text-center">
                  Enter 6-digit WhatsApp code
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      onPaste={idx === 0 ? handleOtpPaste : undefined}
                      disabled={waLoading}
                      aria-label={`Digit ${idx + 1}`}
                      className="h-12 rounded-xl border border-[#E1EAE1] bg-[#EEF4EE]/60 focus:bg-white focus:border-[#0D5C23] focus:ring-2 focus:ring-[#0D5C23]/15 focus:outline-hidden text-center text-lg font-mono font-extrabold text-[#111C15] disabled:opacity-60"
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={waLoading}
                className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] active:scale-[0.97] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-60 shadow-botanical"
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

              <div className="flex items-center justify-between text-[11px] pt-1">
                <button
                  type="button"
                  disabled={waLoading}
                  onClick={() => {
                    setWaStep('phone');
                    setWaError(null);
                    setWaInfo(null);
                  }}
                  className="inline-flex items-center gap-1 font-bold text-[#5B6B60] hover:text-[#111C15] cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" />
                  <span>Change Number</span>
                </button>

                <button
                  type="button"
                  disabled={waLoading || resendTimer > 0}
                  onClick={() => void handleSendWhatsappOtp()}
                  className="font-bold text-[#0D5C23] hover:underline disabled:text-[#8A998E] disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                >
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          <div className="pt-3 border-t border-[#EEF4EE] flex items-center justify-center gap-1.5 text-[11px] text-[#5B6B60]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0D5C23] shrink-0" />
            <span>Protected by encrypted Supabase Auth sessions</span>
          </div>
        </div>

        <p className="text-center text-xs text-[#5B6B60]">
          New to CraftoLearn?{' '}
          <button
            type="button"
            onClick={() => navigate(signupPath)}
            className="font-bold text-[#0D5C23] hover:underline cursor-pointer"
          >
            Create an account
          </button>
        </p>
      </div>
    </div>
  );
};
