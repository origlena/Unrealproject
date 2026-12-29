import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  Lock,
} from 'lucide-react';
import {
  AUTH_INPUT_BASE,
  AuthCelebration,
  AuthShell,
  PasswordStrengthMeter,
  TACTILE_PRIMARY_BTN,
} from '../components/auth/AuthShell';

interface ResetPasswordPageProps {
  navigate: (path: string, options?: { replace?: boolean }) => void;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({ navigate }) => {
  const {
    updatePassword,
    signOut,
    isRecoveryMode,
    currentUser,
    loading: authLoading,
    authConfigured,
  } = useAuth();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [updated, setUpdated] = useState(false);

  const inFlightRef = useRef(false);
  const redirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const canReset = isRecoveryMode || Boolean(currentUser);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlightRef.current || submitting) return;
    setPasswordError(null);
    setConfirmError(null);
    setFormError(null);

    let hasError = false;
    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters long.');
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

    const cameFromRecovery = isRecoveryMode;
    inFlightRef.current = true;
    try {
      setSubmitting(true);
      await updatePassword(newPassword);
      setUpdated(true);

      if (cameFromRecovery) {
        // Sign out recovery session so user signs in freshly with their new password
        await signOut().catch(() => {});
        redirectTimerRef.current = window.setTimeout(() => {
          navigate('/login?reset=success', { replace: true });
        }, 900);
      } else {
        redirectTimerRef.current = window.setTimeout(() => {
          navigate('/account', { replace: true });
        }, 900);
      }
    } catch (err: any) {
      setFormError(
        err?.message || 'Unable to update your password. The reset link may have expired.'
      );
    } finally {
      setSubmitting(false);
      inFlightRef.current = false;
    }
  };

  if (updated) {
    return (
      <AuthShell
        navigate={navigate}
        title="Password updated!"
        subtitle="Your new password is active."
      >
        <AuthCelebration
          title="All set!"
          subtitle="Taking you to Sign In with your new password..."
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell
      navigate={navigate}
      title="Set a new password"
      subtitle="Choose a strong password to keep your CraftoLearn account safe."
      footer={
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="font-bold text-[#0D5C23] hover:underline cursor-pointer"
        >
          Back to Sign In
        </button>
      }
    >
      {authLoading ? (
        <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#0D5C23]" />
          <p className="text-xs font-medium text-[#5B6B60]">Verifying your recovery link...</p>
        </div>
      ) : !canReset ? (
        <div className="space-y-4 animate-auth-step">
          <div className="p-5 border border-[#FDE68A] bg-[#FEF3C7] rounded-2xl text-center space-y-2">
            <div className="w-11 h-11 rounded-xl bg-white border border-[#FDE68A] text-[#B45309] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="text-sm font-extrabold text-[#92400E]">Reset link missing or expired</h2>
            <p className="text-xs text-[#92400E]/90 leading-relaxed">
              {authConfigured
                ? 'Open the latest password reset link from your email, or request a fresh one below.'
                : 'Supabase authentication is not configured yet. Configure your keys and try again.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/forgot-password')}
            className={TACTILE_PRIMARY_BTN}
          >
            <span>Request a New Reset Link</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4 animate-auth-step">
          {formError && (
            <div
              role="alert"
              className="p-3 border border-[#F8C9C9] bg-[#FEE2E2] rounded-xl text-xs font-medium text-[#DC2626] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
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
                placeholder="Minimum 6 characters"
                disabled={submitting}
                aria-invalid={Boolean(passwordError)}
                className={`${AUTH_INPUT_BASE(Boolean(passwordError))} pl-10 pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8A998E] hover:text-[#111C15] cursor-pointer"
              >
                {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <PasswordStrengthMeter password={newPassword} />
            {passwordError && (
              <p className="text-[11px] font-semibold text-[#DC2626]">{passwordError}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reset-confirm-password"
              className="block text-xs font-bold text-[#111C15]"
            >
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
                className={`${AUTH_INPUT_BASE(Boolean(confirmError))} pl-10 pr-10`}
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
            {confirmError && (
              <p className="text-[11px] font-semibold text-[#DC2626]">{confirmError}</p>
            )}
          </div>

          <button type="submit" disabled={submitting} className={TACTILE_PRIMARY_BTN}>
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
    </AuthShell>
  );
};
