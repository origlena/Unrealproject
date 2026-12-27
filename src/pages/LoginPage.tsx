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
  ShieldCheck,
} from 'lucide-react';
import { Logo } from '../components/common/Logo';
import { buildAuthUrl, getSafeNextPath } from '../utils/storefront';

interface LoginPageProps {
  navigate: (path: string) => void;
}

const isValidEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const LoginPage: React.FC<LoginPageProps> = ({ navigate }) => {
  const { signIn, authConfigured } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const safeRedirect = getSafeNextPath(window.location.search);
  const signupPath = buildAuthUrl('/signup', safeRedirect);

  const handleSubmit = async (e: React.FormEvent) => {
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

        <form
          onSubmit={handleSubmit}
          noValidate
          className="p-6 sm:p-8 border border-[#E1EAE1] bg-white rounded-2xl shadow-botanical space-y-4"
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
                to enable sign-in.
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
            {passwordError && <p className="text-[11px] font-semibold text-[#C81E1E]">{passwordError}</p>}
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

          <div className="pt-3 border-t border-[#EEF4EE] flex items-center justify-center gap-1.5 text-[11px] text-[#5B6B60]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0D5C23] shrink-0" />
            <span>Protected by encrypted Supabase Auth sessions</span>
          </div>
        </form>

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
