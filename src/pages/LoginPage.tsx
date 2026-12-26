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
    <div className="min-h-[82vh] bg-[#F5F7F6] flex items-center justify-center px-4 py-10 sm:py-14">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <Logo variant="full" size="md" onClick={() => navigate('/')} />
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#111814] tracking-tight">
              Welcome Back
            </h1>
            <p className="text-xs text-[#5A655E] max-w-xs mx-auto">
              Sign in to track your kit orders, manage addresses, and open your Digital Labs.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="p-6 sm:p-8 border border-[#E2E8E4] bg-white rounded-[20px] shadow-[0_8px_28px_rgba(6,44,21,0.05)] space-y-4"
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
              className="p-3 border border-[#FECACA] bg-[#FEE2E2] rounded-xl text-xs text-[#DC2626] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-bold text-[#111814]">
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#8A948E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                className={`w-full h-11 pl-10 pr-3.5 rounded-xl border bg-[#EDF1EE] text-sm text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:bg-white transition-colors disabled:opacity-60 ${
                  emailError
                    ? 'border-[#DC2626] focus:border-[#DC2626]'
                    : 'border-[#E2E8E4] focus:border-[#0B5D2A]'
                }`}
              />
            </div>
            {emailError && <p className="text-[11px] font-semibold text-[#DC2626]">{emailError}</p>}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="block text-xs font-bold text-[#111814]">
                Password
              </label>
              <button
                type="button"
                onClick={() => navigate('/forgot-password')}
                className="text-[11px] font-bold text-[#0B5D2A] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8A948E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                className={`w-full h-11 pl-10 pr-10 rounded-xl border bg-[#EDF1EE] text-sm text-[#111814] placeholder:text-[#8A948E] focus:outline-hidden focus:bg-white transition-colors disabled:opacity-60 ${
                  passwordError
                    ? 'border-[#DC2626] focus:border-[#DC2626]'
                    : 'border-[#E2E8E4] focus:border-[#0B5D2A]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8A948E] hover:text-[#111814] transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {passwordError && <p className="text-[11px] font-semibold text-[#DC2626]">{passwordError}</p>}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 px-4 bg-[#0B5D2A] hover:bg-[#07421D] active:scale-[0.97] text-white rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-60"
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

          <div className="pt-3 border-t border-[#EDF1EE] flex items-center justify-center gap-1.5 text-[11px] text-[#5A655E]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0B5D2A] shrink-0" />
            <span>Protected by encrypted Supabase Auth sessions</span>
          </div>
        </form>

        <p className="text-center text-xs text-[#5A655E]">
          New to CraftoLearn?{' '}
          <button
            type="button"
            onClick={() => navigate(signupPath)}
            className="font-bold text-[#0B5D2A] hover:underline cursor-pointer"
          >
            Create an account
          </button>
        </p>
      </div>
    </div>
  );
};
