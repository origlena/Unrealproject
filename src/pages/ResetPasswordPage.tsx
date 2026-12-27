import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
} from 'lucide-react';
import { Logo } from '../components/common/Logo';

interface ResetPasswordPageProps {
  navigate: (path: string) => void;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({ navigate }) => {
  const { updatePassword, isRecoveryMode, currentUser, loading: authLoading, authConfigured } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [updated, setUpdated] = useState(false);

  const canReset = isRecoveryMode || Boolean(currentUser);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setConfirmError(null);
    setFormError(null);

    let hasError = false;
    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters long.');
      hasError = true;
    }
    if (!confirmPassword) {
      setConfirmError('Please confirm your new password.');
      hasError = true;
    } else if (newPassword !== confirmPassword) {
      setConfirmError('Passwords do not match.');
      hasError = true;
    }
    if (hasError) return;

    try {
      setSubmitting(true);
      await updatePassword(newPassword);
      setUpdated(true);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to update your password. The reset link may have expired.');
    } finally {
      setSubmitting(false);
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
            Set a new password
          </h1>
          <p className="text-xs text-[#5B6B60] max-w-xs">
            Choose a strong password to secure your CraftoLearn account.
          </p>
        </div>

        {authLoading ? (
          <div className="p-8 border border-[#E1EAE1] bg-white rounded-2xl shadow-botanical flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#0D5C23]" />
            <p className="text-xs font-medium text-[#5B6B60]">Verifying your recovery link...</p>
          </div>
        ) : updated ? (
          <div className="p-7 sm:p-8 border border-[#E1EAE1] bg-white rounded-2xl shadow-botanical space-y-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#E3F4E0] border border-[#C6E6D0] text-[#0D5C23] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-[#111C15]">Password updated</h2>
              <p className="text-xs text-[#5B6B60] leading-relaxed">
                Your new password is active. You can now continue to your account dashboard.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(currentUser ? '/account' : '/login')}
              className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-botanical"
            >
              <span>{currentUser ? 'Go to My Account' : 'Proceed to Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : !canReset ? (
          <div className="p-7 sm:p-8 border border-[#E1EAE1] bg-white rounded-2xl shadow-botanical space-y-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-extrabold text-[#111C15]">Reset link missing or expired</h2>
              <p className="text-xs text-[#5B6B60] leading-relaxed">
                {authConfigured
                  ? 'Please open the latest password reset link from your email, or request a new one below.'
                  : 'Supabase authentication is not configured yet. Configure your Supabase keys and request a reset link.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/forgot-password')}
              className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-botanical"
            >
              <span>Request a New Reset Link</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="text-xs font-semibold text-[#5B6B60] hover:text-[#111C15] transition-colors cursor-pointer"
            >
              Back to Sign In
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="p-7 sm:p-8 border border-[#E1EAE1] bg-white rounded-2xl shadow-botanical space-y-5"
          >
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
              <label htmlFor="reset-password" className="block text-xs font-bold text-[#111C15]">
                New password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reset-password"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (passwordError) setPasswordError(null);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Minimum 8 characters"
                  disabled={submitting}
                  aria-invalid={Boolean(passwordError)}
                  className={`w-full h-11 pl-10 pr-10 rounded-xl border bg-[#EEF4EE]/60 text-sm text-[#111C15] placeholder:text-[#8A998E] focus:outline-hidden focus:bg-white focus:ring-2 transition-colors disabled:opacity-60 ${
                    passwordError
                      ? 'border-[#C81E1E] focus:border-[#C81E1E] focus:ring-[#C81E1E]/15'
                      : 'border-[#E1EAE1] focus:border-[#0D5C23] focus:ring-[#0D5C23]/12'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8A998E] hover:text-[#111C15] transition-colors cursor-pointer"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {passwordError ? (
                <p className="text-[11px] font-semibold text-[#C81E1E]">{passwordError}</p>
              ) : (
                <p className="text-[11px] text-[#8A998E]">Use at least 8 characters.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reset-confirm-password" className="block text-xs font-bold text-[#111C15]">
                Confirm new password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8A998E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reset-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (confirmError) setConfirmError(null);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Re-enter your new password"
                  disabled={submitting}
                  aria-invalid={Boolean(confirmError)}
                  className={`w-full h-11 pl-10 pr-10 rounded-xl border bg-[#EEF4EE]/60 text-sm text-[#111C15] placeholder:text-[#8A998E] focus:outline-hidden focus:bg-white focus:ring-2 transition-colors disabled:opacity-60 ${
                    confirmError
                      ? 'border-[#C81E1E] focus:border-[#C81E1E] focus:ring-[#C81E1E]/15'
                      : 'border-[#E1EAE1] focus:border-[#0D5C23] focus:ring-[#0D5C23]/12'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#8A998E] hover:text-[#111C15] transition-colors cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {confirmError && <p className="text-[11px] font-semibold text-[#C81E1E]">{confirmError}</p>}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-botanical disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Updating password...</span>
                </>
              ) : (
                <>
                  <span>Update Password</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
