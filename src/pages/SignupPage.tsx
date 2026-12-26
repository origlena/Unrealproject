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
    `w-full h-11 pl-10 rounded-xl border bg-[#EDF1EE] text-sm text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:bg-white transition-colors disabled:opacity-60 ${
      hasErr ? 'border-[#DC2626] focus:border-[#DC2626]' : 'border-[#E2E8E4] focus:border-[#0B5D2A]'
    }`;

  return (
    <div className="min-h-[82vh] bg-[#F5F7F6] flex items-center justify-center px-4 py-10 sm:py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <Logo variant="full" size="md" onClick={() => navigate('/')} />
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#111814] tracking-tight">
              Create your Maker Account
            </h1>
            <p className="text-xs text-[#5A655E] max-w-xs mx-auto">
              Order hardware kits, track deliveries, and save your Digital Lab progress.
            </p>
          </div>
        </div>

        {verificationNotice ? (
          <div className="p-6 sm:p-8 border border-[#C6E6D0] bg-white rounded-[20px] shadow-[0_8px_28px_rgba(6,44,21,0.05)] space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#E8F5EC] text-[#0B5D2A] flex items-center justify-center mx-auto">
              <MailCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-[#111814]">Check your inbox</h2>
              <p className="text-xs text-[#5A655E] leading-relaxed">{verificationNotice.message}</p>
              <p className="text-[11px] text-[#8A948E]">
                Verification sent to <strong className="text-[#111814]">{verificationNotice.email}</strong>. Check spam if it doesn&apos;t arrive within a minute.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(loginPath)}
              className="w-full h-11 px-4 bg-[#0B5D2A] hover:bg-[#07421D] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Proceed to Sign In</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="p-6 sm:p-8 border border-[#E2E8E4] bg-white rounded-[20px] shadow-[0_8px_28px_rgba(6,44,21,0.05)] space-y-3.5"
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
                className="p-3 border border-[#FECACA] bg-[#FEE2E2] rounded-xl text-xs text-[#DC2626] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="signup-name" className="block text-xs font-bold text-[#111814]">
                Full name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#8A948E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
              {fieldErrors.fullName && <p className="text-[11px] font-semibold text-[#DC2626]">{fieldErrors.fullName}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="signup-email" className="block text-xs font-bold text-[#111814]">
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#8A948E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
              {fieldErrors.email && <p className="text-[11px] font-semibold text-[#DC2626]">{fieldErrors.email}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="signup-phone" className="block text-xs font-bold text-[#111814]">
                Mobile phone <span className="font-normal text-[#8A948E]">(optional)</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-[#8A948E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
              {fieldErrors.phone && <p className="text-[11px] font-semibold text-[#DC2626]">{fieldErrors.phone}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="signup-password" className="block text-xs font-bold text-[#111814]">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8A948E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8A948E] hover:text-[#111814] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && <p className="text-[11px] font-semibold text-[#DC2626]">{fieldErrors.password}</p>}
            </div>

            <div className="space-y-1">
              <label htmlFor="signup-confirm-password" className="block text-xs font-bold text-[#111814]">
                Confirm password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8A948E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8A948E] hover:text-[#111814] cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p className="text-[11px] font-semibold text-[#DC2626]">{fieldErrors.confirmPassword}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 px-4 bg-[#0B5D2A] hover:bg-[#07421D] active:scale-[0.97] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-60 mt-1"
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

            <p className="text-[11px] text-[#5A655E] text-center leading-relaxed pt-1">
              By signing up, you agree to our{' '}
              <button
                type="button"
                onClick={() => navigate('/terms')}
                className="font-semibold text-[#0B5D2A] hover:underline cursor-pointer"
              >
                Terms
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => navigate('/privacy')}
                className="font-semibold text-[#0B5D2A] hover:underline cursor-pointer"
              >
                Privacy Policy
              </button>
              .
            </p>

            <div className="pt-2 border-t border-[#EDF1EE] flex items-center justify-center gap-1.5 text-[11px] text-[#5A655E]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0B5D2A] shrink-0" />
              <span>Secured via encrypted Supabase Auth</span>
            </div>
          </form>
        )}

        <p className="text-center text-xs text-[#5A655E]">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => navigate(loginPath)}
            className="font-bold text-[#0B5D2A] hover:underline cursor-pointer"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
};
