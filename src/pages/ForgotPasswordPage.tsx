import React from 'react';
import { ShieldCheck, ArrowLeft, Cpu } from 'lucide-react';

interface ForgotPasswordPageProps {
  navigate: (path: string) => void;
}

export const ForgotPasswordPage: React.FC<ForgotPasswordPageProps> = ({ navigate }) => {
  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-xl border border-stone-200 bg-stone-900 text-emerald-400 flex items-center justify-center mx-auto shadow-xs">
            <Cpu className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-display font-bold text-stone-900 tracking-tight">
            Account Access
          </h1>
          <p className="text-xs text-stone-500">
            CraftoLearn uses secure, 1-click Google authentication.
          </p>
        </div>

        <div className="p-8 border border-stone-200 bg-white rounded-xl shadow-xs space-y-6">
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 space-y-2">
            <div className="flex items-center gap-2 font-bold text-emerald-800">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>No Password Needed</span>
            </div>
            <p className="text-stone-600 leading-relaxed">
              Your maker account is securely authenticated through your Google account. You don't need to create, remember, or reset a password.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/login')}
            className="w-full py-3.5 px-4 bg-[#111111] hover:bg-[#262626] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-xs flex items-center justify-center gap-2"
          >
            <span>Proceed to Sign In</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-stone-500 hover:text-stone-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </button>
        </div>
      </div>
    </div>
  );
};
