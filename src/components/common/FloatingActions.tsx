import React, { useState } from 'react';
import { MessageCircle, Phone, ShieldCheck, X } from 'lucide-react';

interface FloatingActionsProps {
  navigate: (path: string) => void;
}

export const FloatingActions: React.FC<FloatingActionsProps> = ({ navigate }) => {
  const [badgeDismissed, setBadgeDismissed] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  return (
    <>
      {/* Floating Bottom-Left Trust Badge (Miniverse Studio Style) */}
      {!badgeDismissed && (
        <div className="fixed bottom-5 left-5 z-40 hidden sm:flex items-center gap-2 bg-white/95 backdrop-blur-md text-stone-800 px-4 py-2.5 rounded-full border border-stone-200/90 shadow-lg text-xs font-semibold animate-in fade-in slide-in-from-bottom-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>100% Quality Checked STEM Hardware</span>
          <button
            type="button"
            onClick={() => setBadgeDismissed(true)}
            className="text-stone-400 hover:text-stone-700 ml-1 p-0.5"
            aria-label="Close badge"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Floating Bottom-Right Quick Support Button (Miniverse Studio Style) */}
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
        {chatOpen && (
          <div className="bg-white rounded-xl shadow-2xl border border-stone-200 p-4 w-72 space-y-3 text-stone-900 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-2 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center text-xs font-bold">
                  ORI
                </div>
                <div>
                  <h4 className="text-xs font-bold">CraftoLearn Support</h4>
                  <p className="text-[10px] text-emerald-600 font-medium">● Online to help</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="text-stone-400 hover:text-stone-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-stone-600 leading-relaxed">
              Have questions about microcontroller pinouts, STEM kits, or order status?
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setChatOpen(false);
                  navigate('/contact');
                }}
                className="w-full py-2 bg-[#111111] hover:bg-[#111111] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 shadow-xs cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                Ask Tech Support
              </button>
              <button
                type="button"
                onClick={() => {
                  setChatOpen(false);
                  navigate('/faq');
                }}
                className="w-full py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <Phone className="w-4 h-4 text-stone-500" />
                View STEM FAQ
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setChatOpen(!chatOpen)}
          className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-emerald-500 hover:bg-[#111111] text-white shadow-xl flex items-center justify-center transition-transform hover:scale-105 cursor-pointer ring-4 ring-[#111111]/15"
          aria-label="Quick Support Chat"
        >
          <MessageCircle className="w-6 h-6 sm:w-7 sm:h-7" />
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-orange-500 rounded-full border-2 border-white flex items-center justify-center text-[9px] font-black text-white">
            1
          </span>
        </button>
      </div>
    </>
  );
};
