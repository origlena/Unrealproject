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

interface SignupPageProps {
  navigate: (path: string) => void;
}

const getSafeRedirect = (): string | null => {
  const params = new URLSearchParams(window.location.search);
  const redirect = params.get('redirect');
  if (redirect && redirect.startsWith('/') && !redirect.startsWith('//') && !redirect.startsWith('/\\')) {
    return redirect;
  }
  return null;
};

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

  const safeRedirect = getSafeRedirect();
  const loginPath = safeRedirect ? `/login?redirect=${encodeURIComponent(safeRedirect)}` : '/login';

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

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        {/* Header */}
        <div className="flex flex-col items-center text-center space-y-2">
          <Logo variant="icon" size="lg" onClick={() => navigate('/')} className="mb-2" />
          <h1 className="text-2xl font-display font-bold text-ori-primary tracking-tight">
            Create your Maker Account
          </h1>
          <p className="text-xs text-ori-muted max-w-xs">
            Order STEM hardware kits, track deliveries, and save your interactive lab progress.
          </p>
        </div>

        {/* Form Card / Confirmation Card */}
        {verificationNotice ? (
          <div className="p-7 sm:p-8 border border-stone-200 bg-white rounded-3xl shadow-xs space-y-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
              <MailCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-stone-900">Check your inbox</h2>
              <p className="text-xs text-stone-600 leading-relaxed">
                {verificationNotice.message}
              </p>
              <p className="text-[11px] text-stone-500">
                Verification sent to <strong className="text-stone-800">{verificationNotice.email}</strong>. Check
                your spam or promotions folder if it does not arrive within a minute.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(loginPath)}
              className="w-full py-3 px-4 bg-[#111111] hover:bg-[#262626] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              <span>Proceed to Sign In</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="p-7 sm:p-8 border border-stone-200 bg-white rounded-3xl shadow-xs space-y-4"
          >
            {!authConfigured && (
              <div className="p-3.5 border border-amber-200 bg-amber-50 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                <span>
                  Supabase authentication is not configured yet. Add{' '}
                  <code className="font-mono text-[11px] bg-amber-100 px-1 py-0.5 rounded">VITE_SUPABASE_URL</code>{' '}
                  and{' '}
                  <code className="font-mono text-[11px] bg-amber-100 px-1 py-0.5 rounded">
                    VITE_SUPABASE_PUBLISHABLE_KEY
                  </code>{' '}
                  to enable account registration.
                </span>
              </div>
            )}

            {formError && (
              <div
                role="alert"
                className="p-3.5 border border-rose-200 bg-rose-50 rounded-xl text-xs text-rose-800 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Full Name */}
            <div className="space-y-1.5">
              <label htmlFor="signup-name" className="block text-xs font-semibold text-stone-800">
                Full name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border bg-stone-50/60 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white transition-colors disabled:opacity-60 ${
                    fieldErrors.fullName
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                      : 'border-stone-200 focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10'
                  }`}
                />
              </div>
              {fieldErrors.fullName && <p className="text-[11px] font-medium text-rose-600">{fieldErrors.fullName}</p>}
            </div>

            {/* Email */}
            <div className="space-y-1.5">
              <label htmlFor="signup-email" className="block text-xs font-semibold text-stone-800">
                Email address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border bg-stone-50/60 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white transition-colors disabled:opacity-60 ${
                    fieldErrors.email
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                      : 'border-stone-200 focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10'
                  }`}
                />
              </div>
              {fieldErrors.email && <p className="text-[11px] font-medium text-rose-600">{fieldErrors.email}</p>}
            </div>

            {/* Mobile Phone (optional) */}
            <div className="space-y-1.5">
              <label htmlFor="signup-phone" className="block text-xs font-semibold text-stone-800">
                Mobile phone <span className="font-normal text-stone-400">(optional)</span>
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border bg-stone-50/60 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white transition-colors disabled:opacity-60 ${
                    fieldErrors.phone
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                      : 'border-stone-200 focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10'
                  }`}
                />
              </div>
              {fieldErrors.phone && <p className="text-[11px] font-medium text-rose-600">{fieldErrors.phone}</p>}
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <label htmlFor="signup-password" className="block text-xs font-semibold text-stone-800">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className={`w-full pl-10 pr-10 py-2.5 rounded-xl border bg-stone-50/60 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white transition-colors disabled:opacity-60 ${
                    fieldErrors.password
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                      : 'border-stone-200 focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password ? (
                <p className="text-[11px] font-medium text-rose-600">{fieldErrors.password}</p>
              ) : (
                <p className="text-[11px] text-stone-400">Use at least 8 characters.</p>
              )}
            </div>

            {/* Confirm Password */}
            <div className="space-y-1.5">
              <label htmlFor="signup-confirm-password" className="block text-xs font-semibold text-stone-800">
                Confirm password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className={`w-full pl-10 pr-10 py-2.5 rounded-xl border bg-stone-50/60 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white transition-colors disabled:opacity-60 ${
                    fieldErrors.confirmPassword
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                      : 'border-stone-200 focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p className="text-[11px] font-medium text-rose-600">{fieldErrors.confirmPassword}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-[#111111] hover:bg-[#262626] active:bg-black text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed mt-1"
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

            <p className="text-[11px] text-stone-500 text-center leading-relaxed pt-1">
              By signing up, you agree to our{' '}
              <button
                type="button"
                onClick={() => navigate('/terms')}
                className="underline hover:text-stone-800 cursor-pointer"
              >
                Terms
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => navigate('/privacy')}
                className="underline hover:text-stone-800 cursor-pointer"
              >
                Privacy Policy
              </button>
              .
            </p>

            <div className="pt-2 border-t border-stone-100 flex items-center justify-center gap-1.5 text-[11px] text-stone-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Passwords are salted and hashed via Supabase Auth</span>
            </div>
          </form>
        )}

        {/* Footer Link */}
        <p className="text-center text-xs text-ori-muted">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => navigate(loginPath)}
            className="font-bold text-ori-accent hover:underline cursor-pointer"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
};
