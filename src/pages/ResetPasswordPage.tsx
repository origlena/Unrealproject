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
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <Logo variant="icon" size="lg" onClick={() => navigate('/')} className="mb-2" />
          <h1 className="text-2xl font-display font-bold text-ori-primary tracking-tight">
            Set a new password
          </h1>
          <p className="text-xs text-ori-muted max-w-xs">
            Choose a strong password to secure your CraftoLearn account.
          </p>
        </div>

        {authLoading ? (
          <div className="p-8 border border-stone-200 bg-white rounded-3xl shadow-xs flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-stone-800" />
            <p className="text-xs font-medium text-stone-600">Verifying your recovery link...</p>
          </div>
        ) : updated ? (
          <div className="p-7 sm:p-8 border border-stone-200 bg-white rounded-3xl shadow-xs space-y-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-stone-900">Password updated</h2>
              <p className="text-xs text-stone-600 leading-relaxed">
                Your new password is active. You can now continue to your account dashboard.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(currentUser ? '/account' : '/login')}
              className="w-full py-3 px-4 bg-[#111111] hover:bg-[#262626] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              <span>{currentUser ? 'Go to My Account' : 'Proceed to Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : !canReset ? (
          <div className="p-7 sm:p-8 border border-stone-200 bg-white rounded-3xl shadow-xs space-y-5 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-stone-900">Reset link missing or expired</h2>
              <p className="text-xs text-stone-600 leading-relaxed">
                {authConfigured
                  ? 'Please open the latest password reset link from your email, or request a new one below.'
                  : 'Supabase authentication is not configured yet. Configure your Supabase keys and request a reset link.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/forgot-password')}
              className="w-full py-3 px-4 bg-[#111111] hover:bg-[#262626] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              <span>Request a New Reset Link</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="text-xs font-semibold text-stone-500 hover:text-stone-900 transition-colors cursor-pointer"
            >
              Back to Sign In
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="p-7 sm:p-8 border border-stone-200 bg-white rounded-3xl shadow-xs space-y-5"
          >
            {formError && (
              <div
                role="alert"
                className="p-3.5 border border-rose-200 bg-rose-50 rounded-xl text-xs text-rose-800 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="reset-password" className="block text-xs font-semibold text-stone-800">
                New password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className={`w-full pl-10 pr-10 py-2.5 rounded-xl border bg-stone-50/60 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white transition-colors disabled:opacity-60 ${
                    passwordError
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
                      : 'border-stone-200 focus:border-stone-900 focus:ring-2 focus:ring-stone-900/10'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 transition-colors cursor-pointer"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {passwordError ? (
                <p className="text-[11px] font-medium text-rose-600">{passwordError}</p>
              ) : (
                <p className="text-[11px] text-stone-400">Use at least 8 characters.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reset-confirm-password" className="block text-xs font-semibold text-stone-800">
                Confirm new password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                  className={`w-full pl-10 pr-10 py-2.5 rounded-xl border bg-stone-50/60 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:bg-white transition-colors disabled:opacity-60 ${
                    confirmError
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
              {confirmError && <p className="text-[11px] font-medium text-rose-600">{confirmError}</p>}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 bg-[#111111] hover:bg-[#262626] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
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
