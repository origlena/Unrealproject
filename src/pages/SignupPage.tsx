import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  Phone,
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

export const SignupPage: React.FC<SignupPageProps> = ({ navigate }) => {
  const { signUp, authConfigured } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<{ email: string; message: string } | null>(null);

  const safeRedirect = getSafeNextPath(window.location.search);
  const loginPath = buildAuthUrl('/login', safeRedirect);

  const clearFieldError = (key: keyof FieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (formError) setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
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

    if (password.length < 8) {
      errors.password = 'Password must be at least 8 characters long.';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Please confirm your password.';
    } else if (password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    try {
      setLoading(true);
      const result = await signUp(cleanEmail, password, cleanName, cleanPhone || undefined);
      if (result.needsEmailVerification) {
        setVerificationNotice({
          email: cleanEmail.toLowerCase(),
          message: result.message,
        });
      } else {
        navigate(safeRedirect || '/account');
      }
    } catch (err: any) {
      setFormError(err?.message || 'Unable to create your account. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const inputBase = (hasErr?: boolean) =>
    `w-full h-11 pl-10 rounded-xl border bg-[#EEF4EE]/60 text-sm text-[#111C15] placeholder:text-[#8A998E] focus:outline-hidden focus:bg-white focus:ring-2 transition-colors disabled:opacity-60 ${
      hasErr
        ? 'border-[#C81E1E] focus:border-[#C81E1E] focus:ring-[#C81E1E]/15'
        : 'border-[#E1EAE1] focus:border-[#0D5C23] focus:ring-[#0D5C23]/12'
    }`;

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
              Create your Maker Account
            </h1>
            <p className="text-xs text-[#5B6B60] max-w-xs mx-auto">
              Order hardware kits, track deliveries, and save your Digital Lab progress.
            </p>
          </div>
        </div>

        {verificationNotice ? (
          <div className="p-6 sm:p-8 border border-[#C6E6D0] bg-white rounded-2xl shadow-botanical space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#E3F4E0] text-[#0D5C23] flex items-center justify-center mx-auto">
              <MailCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-[#111C15]">Check your inbox</h2>
              <p className="text-xs text-[#5B6B60] leading-relaxed">{verificationNotice.message}</p>
              <p className="text-[11px] text-[#8A998E]">
                Verification sent to <strong className="text-[#111C15]">{verificationNotice.email}</strong>. Check spam if it doesn&apos;t arrive within a minute.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(loginPath)}
              className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-botanical"
            >
              <span>Proceed to Sign In</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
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
                  disabled={loading}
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
                  disabled={loading}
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
                  disabled={loading}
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
                  placeholder="Minimum 8 characters"
                  disabled={loading}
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
                  disabled={loading}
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
              disabled={loading}
              className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] active:scale-[0.97] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-60 mt-1 shadow-botanical"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating account...</span>
                </>
              ) : (
                <>
                  <span>Create Account</span>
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
              <span>Secured via encrypted Supabase Auth</span>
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
