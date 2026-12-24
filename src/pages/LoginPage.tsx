import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { AlertCircle, ShieldCheck, Sparkles, Package } from 'lucide-react';
import { Logo } from '../components/common/Logo';

interface LoginPageProps {
  navigate: (path: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ navigate }) => {
  const { loginWithGoogle } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    try {
      setLoading(true);
      const profile = await loginWithGoogle();
      const params = new URLSearchParams(window.location.search);
      const redirect = params.get('redirect');
      const safeRedirect = redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : null;
      if (safeRedirect) {
        navigate(safeRedirect);
      } else if (profile?.role === 'admin') {
        navigate('/admin');
      } else {
        navigate('/account');
      }
    } catch (err: any) {
      console.error('Google login error:', err);
      setError(err.message || 'Google sign-in was cancelled or failed.');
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
            Welcome back to CraftoLearn
          </h1>
          <p className="text-xs text-ori-muted">
            Sign in to access your orders, track kit shipments, and unlock digital labs.
          </p>
        </div>

        {/* Form Card */}
        <div className="p-8 border border-stone-200 bg-white rounded-3xl shadow-xs space-y-6">
          {error && (
            <div className="p-3.5 border border-rose-200 bg-rose-50 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Account Highlights */}
          <div className="space-y-2.5 bg-stone-50/80 border border-stone-200/70 p-4 rounded-2xl text-xs text-stone-600">
            <div className="flex items-center gap-2.5">
              <div className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Package className="w-3.5 h-3.5" />
              </div>
              <span>Track kit orders & live postal dispatch status</span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <span>Saved project milestones & lab workbenches</span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-5 h-5 rounded-md bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
              <span>Fast, secure 1-click Google authentication</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-3.5 px-4 border border-stone-200 bg-white hover:bg-stone-50 rounded-2xl text-xs font-bold text-stone-800 flex items-center justify-center gap-3 transition-colors cursor-pointer shadow-xs hover:border-stone-300"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>{loading ? 'Signing in with Google...' : 'Sign in with Google'}</span>
          </button>
        </div>

        {/* Footer Link */}
        <p className="text-center text-xs text-ori-muted">
          Don't have an account yet?{' '}
          <button
            type="button"
            onClick={() => navigate('/signup')}
            className="font-bold text-ori-accent hover:underline cursor-pointer"
          >
            Create one now
          </button>
        </p>
      </div>
    </div>
  );
};
