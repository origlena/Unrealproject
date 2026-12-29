import React, { useEffect, useRef, useState } from 'react';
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
import { Logo } from '../components/common/Logo';
import { buildAuthUrl, getSafeNextPath } from '../utils/storefront';

interface SignupPageProps {
  navigate: (path: string) => void;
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
  const { authConfigured } = useAuth();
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
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const safeRedirect = getSafeNextPath(window.location.search);
  const loginPath = buildAuthUrl('/login', safeRedirect);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  useEffect(() => {
    if (step === 2) {
      window.setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 60);
    }
  }, [step]);

  const clearFieldError = (key: keyof FieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError(null);
  };

  const requestCode = async (cleanEmail: string) => {
    setFormError(null);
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
      setInfoNotice(`Verification code sent to ${cleanEmail.toLowerCase()}. Check your inbox (and spam folder).`);
    } catch (err: any) {
      const retryAfter = Number(err?.data?.retryAfterSeconds || 0);
      if (retryAfter > 0) {
        setCooldownSec(retryAfter);
      }
      setFormError(err?.message || 'Unable to send verification code. Please try again.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleStepOneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const errors: FieldErrors = {};

    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');

    if (cleanName.length < 2) {
      errors.fullName = 'Please enter your full name (at least 2 characters).';
    }

    if (!cleanEmail) {
      errors.email = 'Please enter your email address.';
    } else if (!isValidEmail(cleanEmail)) {
      errors.email = 'Please enter a valid email address.';
    }

    if (cleanPhone && phoneDigits.length < 10) {
      errors.phone = 'Enter a valid 10-digit mobile number or leave this blank.';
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

  const handleOtpChange = (index: number, rawValue: string) => {
    if (formError) setFormError(null);
    const digitsOnly = rawValue.replace(/\D/g, '');
    if (!digitsOnly) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (digitsOnly.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6 && index + i < 6; i += 1) {
        next[index + i] = digitsOnly[i] || '';
      }
      setOtpDigits(next);
      const focusIdx = Math.min(5, index + digitsOnly.length);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    setOtpDigits((prev) => {
      const next = [...prev];
      next[index] = digitsOnly[0];
      return next;
    });
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        setOtpDigits((prev) => {
          const next = [...prev];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        otpInputRefs.current[index - 1]?.focus();
        setOtpDigits((prev) => {
          const next = [...prev];
          next[index - 1] = '';
          return next;
        });
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < 6; i += 1) {
      next[i] = pasted[i] || '';
    }
    setOtpDigits(next);
    if (formError) setFormError(null);
    const focusIdx = Math.min(5, Math.max(0, pasted.length - 1));
    otpInputRefs.current[focusIdx]?.focus();
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const code = otpDigits.join('');
    if (!/^\d{6}$/.test(code)) {
      setFormError('Please enter the complete 6-digit verification code.');
      return;
    }

    try {
      setVerifying(true);
      const res = await apiRequest<VerifySignupResponse>('/api/auth/otp/verify-signup', {
        method: 'POST',
        body: JSON.stringify({
          name: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim() || undefined,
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
        }
      }

      navigate(safeRedirect || '/account');
    } catch (err: any) {
      setFormError(err?.message || 'Unable to verify code. Please check the digits and try again.');
    } finally {
      setVerifying(false);
    }
  };

  const inputBase = (hasErr?: boolean) =>
    `w-full h-11 pl-10 rounded-xl border bg-[#EEF4EE]/60 text-sm text-[#111C15] placeholder:text-[#8A998E] focus:outline-hidden focus:bg-white focus:ring-2 transition-colors disabled:opacity-60 ${
      hasErr
        ? 'border-[#C81E1E] focus:border-[#C81E1E] focus:ring-[#C81E1E]/15'
        : 'border-[#E1EAE1] focus:border-[#0D5C23] focus:ring-[#0D5C23]/12'
    }`;

  const cleanEmailLower = email.trim().toLowerCase();
  const isBusy = sendingOtp || verifying;

  return (
    <div className="relative min-h-[82vh] overflow-hidden bg-gradient-to-b from-[#EEF6EC] via-[#F7FAF6] to-[#FFFFFF] flex items-center justify-center px-4 py-10 sm:py-12">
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
              {step === 1 ? 'Create your Maker Account' : 'Verify your Email'}
            </h1>
            <p className="text-xs text-[#5B6B60] max-w-xs mx-auto">
              {step === 1
                ? 'Order hardware kits, track deliveries, and unlock your 5-step Learn Guides.'
                : 'One quick step — confirm your inbox with the 6-digit verification code.'}
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold">
            <span
              className={`px-2.5 py-1 rounded-full border ${
                step === 1
                  ? 'bg-[#0D5C23] text-white border-[#0D5C23]'
                  : 'bg-[#E3F4E0] text-[#0D5C23] border-[#C6E6D0]'
              }`}
            >
              1. Account Details
            </span>
            <ArrowRight className="w-3 h-3 text-[#8A998E]" />
            <span
              className={`px-2.5 py-1 rounded-full border ${
                step === 2
                  ? 'bg-[#0D5C23] text-white border-[#0D5C23]'
                  : 'bg-[#F7FAF6] text-[#8A998E] border-[#E1EAE1]'
              }`}
            >
              2. Email OTP
            </span>
          </div>
        </div>

        {step === 2 ? (
          <form
            onSubmit={handleVerifySubmit}
            noValidate
            className="p-6 sm:p-8 border border-[#C6E6D0] bg-white rounded-2xl shadow-botanical space-y-5"
          >
            <div className="flex flex-col items-center text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#E3F4E0] text-[#0D5C23] flex items-center justify-center">
                <MailCheck className="w-6 h-6" />
              </div>
              <p className="text-xs text-[#5B6B60] leading-relaxed">
                Enter the 6-digit code sent to{' '}
                <strong className="text-[#111C15] break-all">{cleanEmailLower}</strong>
              </p>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setStep(1);
                  setFormError(null);
                  setInfoNotice(null);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0D5C23] hover:underline cursor-pointer disabled:opacity-60"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Change Email</span>
              </button>
            </div>

            {infoNotice && !formError && (
              <div className="p-3 border border-[#C6E6D0] bg-[#F7FAF6] rounded-xl text-[11px] text-[#0D5C23] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{infoNotice}</span>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="p-3 border border-[#F8C9C9] bg-[#FDE6E6] rounded-xl text-xs text-[#C81E1E] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex items-center justify-center gap-2 sm:gap-2.5" aria-label="6-digit verification code">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpInputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={6}
                  aria-label={`Digit ${idx + 1}`}
                  value={digit}
                  disabled={isBusy}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  className="w-10 h-12 sm:w-12 sm:h-14 text-center font-mono text-xl sm:text-2xl font-bold rounded-xl border border-[#C6E6D0] bg-[#F7FAF6] text-[#111C15] focus:outline-hidden focus:bg-white focus:border-[#0D5C23] focus:ring-2 focus:ring-[#0D5C23]/20 transition-colors disabled:opacity-60"
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={isBusy || otpDigits.join('').length !== 6}
              className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] active:scale-[0.97] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-60 shadow-botanical"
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
              <span>Didn&apos;t receive the code?</span>
              <button
                type="button"
                disabled={isBusy || cooldownSec > 0}
                onClick={() => void requestCode(cleanEmailLower)}
                className="inline-flex items-center gap-1 font-bold text-[#0D5C23] hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sendingOtp ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <RefreshCw className="w-3 h-3" />
                )}
                <span>{cooldownSec > 0 ? `Resend in ${cooldownSec}s` : 'Resend Code'}</span>
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleStepOneSubmit}
            noValidate
            className="p-6 sm:p-8 border border-[#E1EAE1] bg-white rounded-2xl shadow-botanical space-y-3.5"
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
                className="p-3 border border-[#F8C9C9] bg-[#FDE6E6] rounded-xl text-xs text-[#C81E1E] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{formError}</span>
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
                  className={`${inputBase(Boolean(fieldErrors.fullName))} pr-3.5`}
                />
              </div>
              {fieldErrors.fullName && <p className="text-[11px] font-semibold text-[#C81E1E]">{fieldErrors.fullName}</p>}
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
                  className={`${inputBase(Boolean(fieldErrors.email))} pr-3.5`}
                />
              </div>
              {fieldErrors.email && <p className="text-[11px] font-semibold text-[#C81E1E]">{fieldErrors.email}</p>}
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
                  className={`${inputBase(Boolean(fieldErrors.phone))} pr-3.5`}
                />
              </div>
              {fieldErrors.phone && <p className="text-[11px] font-semibold text-[#C81E1E]">{fieldErrors.phone}</p>}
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
                  className={`${inputBase(Boolean(fieldErrors.password))} pr-10`}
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
              {fieldErrors.password && <p className="text-[11px] font-semibold text-[#C81E1E]">{fieldErrors.password}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="signup-confirm-password" className="block text-xs font-bold text-[#111C15]">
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
                  className={`${inputBase(Boolean(fieldErrors.confirmPassword))} pr-10`}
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
                <p className="text-[11px] font-semibold text-[#C81E1E]">{fieldErrors.confirmPassword}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] active:scale-[0.97] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-60 mt-1 shadow-botanical"
            >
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

            <div className="pt-2 border-t border-[#EEF4EE] flex items-center justify-center gap-1.5 text-[11px] text-[#5B6B60]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0D5C23] shrink-0" />
              <span>6-digit OTP email verification · Encrypted Supabase Auth</span>
            </div>
          </form>
        )}

        <p className="text-center text-xs text-[#5B6B60]">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => navigate(loginPath)}
            className="font-bold text-[#0D5C23] hover:underline cursor-pointer"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
};
