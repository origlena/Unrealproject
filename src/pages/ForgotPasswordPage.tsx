import React, { useState } from 'react';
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
} from 'lucide-react';
import { Logo } from '../components/common/Logo';

interface ForgotPasswordPageProps {
  navigate: (path: string) => void;
}

const isValidEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

export const ForgotPasswordPage: React.FC<ForgotPasswordPageProps> = ({ navigate }) => {
  const { resetPassword, authConfigured } = useAuth();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);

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

    try {
      setLoading(true);
      await resetPassword(trimmedEmail);
      setSubmittedEmail(trimmedEmail);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to send reset instructions. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-[80vh] overflow-hidden bg-gradient-to-b from-[#EEF6EC] via-[#F7FAF6] to-[#FFFFFF] flex items-center justify-center px-4 py-12">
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
        <div className="flex flex-col items-center text-center space-y-2.5">
          <Logo variant="full" size="md" subtitle="by Origlena" onClick={() => navigate('/')} className="mb-1" />
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#111C15] tracking-tight">
            Reset your password
          </h1>
          <p className="text-xs text-[#5B6B60] max-w-xs">
            Enter your account email and we will send you a secure link to choose a new password.
          </p>
        </div>

        {submittedEmail ? (
          <div className="p-7 sm:p-8 border border-[#E1EAE1] bg-white rounded-2xl shadow-botanical space-y-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#E3F4E0] border border-[#C6E6D0] text-[#0D5C23] flex items-center justify-center mx-auto">
              <MailCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-[#111C15]">Reset link sent</h2>
              <p className="text-xs text-[#5B6B60] leading-relaxed">
                If an account exists for <strong className="text-[#111C15]">{submittedEmail}</strong>, we have sent a
                password reset link. Check your inbox and spam folder.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-botanical"
            >
              <span>Return to Sign In</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSubmittedEmail(null);
                setFormError(null);
              }}
              className="text-xs font-semibold text-[#5B6B60] hover:text-[#111C15] transition-colors cursor-pointer"
            >
              Try a different email address
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="p-7 sm:p-8 border border-[#E1EAE1] bg-white rounded-2xl shadow-botanical space-y-5"
          >
            {!authConfigured && (
              <div className="p-3.5 border border-[#FDE68A] bg-[#FEF3C7] rounded-xl text-xs text-[#92400E] flex items-start gap-2.5">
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
                className="p-3.5 border border-[#F8C9C9] bg-[#FDE6E6] rounded-xl text-xs text-[#C81E1E] flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-[#C81E1E] mt-0.5 shrink-0" />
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
                  className={`w-full h-11 pl-10 pr-3.5 rounded-xl border bg-[#EEF4EE]/60 text-sm text-[#111C15] placeholder:text-[#8A998E] focus:outline-hidden focus:bg-white focus:ring-2 transition-colors disabled:opacity-60 ${
                    emailError
                      ? 'border-[#C81E1E] focus:border-[#C81E1E] focus:ring-[#C81E1E]/15'
                      : 'border-[#E1EAE1] focus:border-[#0D5C23] focus:ring-[#0D5C23]/12'
                  }`}
                />
              </div>
              {emailError && <p className="text-[11px] font-semibold text-[#C81E1E]">{emailError}</p>}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-botanical disabled:opacity-60 disabled:cursor-not-allowed"
            >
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

            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-[#5B6B60] hover:text-[#0D5C23] transition-colors cursor-pointer pt-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
