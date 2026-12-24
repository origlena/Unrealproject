import React, { useState } from 'react';
import { Logo } from './Logo';
import { MessageCircle, Phone, Send, ShieldCheck, Truck, Cpu, CheckCircle2 } from 'lucide-react';
import { feedbackService } from '../../services/feedbackService';
import { BRAND, getWhatsAppHref } from '../../config/brand';
import { FEATURES } from '../../config/features';

interface FooterProps {
  navigate: (path: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ navigate }) => {
  const [feedback, setFeedback] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback.trim()) {
      await feedbackService.submitFeedback({
        message: feedback.trim(),
        inquiryType: 'feedback',
      });
      setFeedbackSent(true);
      setFeedback('');
      setTimeout(() => setFeedbackSent(false), 4000);
    }
  };

  return (
    <footer className="bg-[#111111] text-zinc-300 border-t border-zinc-800 pb-16 md:pb-0">
      {/* Compact Value Strip */}
      <div className="border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div className="flex items-center gap-2.5">
              <Truck className="w-4 h-4 text-[#FF4D00] shrink-0" />
              <div>
                <p className="font-semibold text-white">Direct Shipping</p>
                <p className="text-zinc-400 text-[11px]">
                  {BRAND.shippingScope === 'WB_ONLY' ? 'West Bengal delivery' : 'Pan-India delivery'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#FF4D00] shrink-0" />
              <div>
                <p className="font-semibold text-white">Inspected Hardware</p>
                <p className="text-zinc-400 text-[11px]">Bench-tested before dispatch</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Cpu className="w-4 h-4 text-[#FF4D00] shrink-0" />
              <div>
                <p className="font-semibold text-white">Digital Lab Guides</p>
                <p className="text-zinc-400 text-[11px]">Pinouts, firmware &amp; steps</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#FF4D00] shrink-0" />
              <div>
                <p className="font-semibold text-white">Verified Credentials</p>
                <p className="text-zinc-400 text-[11px]">Public certificate lookup</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Brand & Actions */}
          <div className="lg:col-span-5 space-y-4">
            <div className="brightness-0 invert opacity-95">
              <Logo variant="horizontal" size="sm" onClick={() => navigate('/')} />
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed max-w-sm">
              Engineered STEM project kits, verified components, and structured digital labs built for hands-on electronics learning.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {getWhatsAppHref() && (
                <a
                  href={getWhatsAppHref()!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 font-semibold text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#FF4D00]" />
                  WhatsApp
                </a>
              )}
              {!BRAND.isPlaceholderContact(BRAND.supportPhone) && (
                <a
                  href={`tel:${BRAND.supportPhone.replace(/[^+\d]/g, '')}`}
                  className="px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 font-mono text-xs rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-[#FF4D00]" />
                  {BRAND.supportPhone}
                </a>
              )}
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="px-3.5 py-2 bg-white hover:bg-zinc-200 text-[#111111] font-semibold text-xs rounded-lg transition-colors cursor-pointer"
              >
                Contact Support
              </button>
            </div>
          </div>

          {/* Links */}
          <div className="lg:col-span-4 grid grid-cols-3 gap-6 text-xs">
            <div>
              <h4 className="font-mono font-semibold text-white uppercase tracking-wider mb-3 text-[11px]">
                Catalog
              </h4>
              <ul className="space-y-2 text-zinc-400">
                <li>
                  <button type="button" onClick={() => navigate('/projects')} className="hover:text-white transition-colors cursor-pointer">
                    Projects
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/shop')} className="hover:text-white transition-colors cursor-pointer">
                    Shop
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/learn')} className="hover:text-white transition-colors cursor-pointer">
                    Learn Lab
                  </button>
                </li>
                {FEATURES.ENABLE_COMMUNITY && (
                  <li>
                    <button type="button" onClick={() => navigate('/community')} className="hover:text-white transition-colors cursor-pointer">
                      Community
                    </button>
                  </li>
                )}
              </ul>
            </div>

            <div>
              <h4 className="font-mono font-semibold text-white uppercase tracking-wider mb-3 text-[11px]">
                Support
              </h4>
              <ul className="space-y-2 text-zinc-400">
                <li>
                  <button type="button" onClick={() => navigate('/track-order')} className="hover:text-white transition-colors cursor-pointer">
                    Track Order
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/verify-certificate')} className="hover:text-white transition-colors cursor-pointer">
                    Certificates
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/faq')} className="hover:text-white transition-colors cursor-pointer">
                    FAQ
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/shipping')} className="hover:text-white transition-colors cursor-pointer">
                    Shipping
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-mono font-semibold text-white uppercase tracking-wider mb-3 text-[11px]">
                Account
              </h4>
              <ul className="space-y-2 text-zinc-400">
                <li>
                  <button type="button" onClick={() => navigate('/login')} className="hover:text-white transition-colors cursor-pointer">
                    Sign In
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/account')} className="hover:text-white transition-colors cursor-pointer">
                    My Account
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/account/orders')} className="hover:text-white transition-colors cursor-pointer">
                    Orders
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* Feedback */}
          <div className="lg:col-span-3 bg-zinc-900/80 rounded-xl p-4 border border-zinc-800 space-y-2.5">
            <h4 className="text-[11px] font-mono font-semibold text-white uppercase tracking-wider">
              Direct Feedback
            </h4>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              Request a kit, part, or lab improvement directly.
            </p>
            <form onSubmit={handleSendFeedback} className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Write a note..."
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-white placeholder-zinc-500 focus:outline-hidden focus:border-zinc-500"
              />
              <button
                type="submit"
                className="p-2 bg-[#FF4D00] hover:bg-[#E04400] text-white rounded-lg cursor-pointer transition-colors shrink-0"
                aria-label="Send Feedback"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
            {feedbackSent && (
              <p className="text-[11px] font-mono text-emerald-400">Saved. Thank you.</p>
            )}
          </div>
        </div>

        <div className="pt-6 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] font-mono text-zinc-500">
          <p>© {new Date().getFullYear()} {BRAND.name}. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => navigate('/returns')} className="hover:text-zinc-300 transition-colors cursor-pointer">Returns</button>
            <button type="button" onClick={() => navigate('/privacy')} className="hover:text-zinc-300 transition-colors cursor-pointer">Privacy</button>
            <button type="button" onClick={() => navigate('/terms')} className="hover:text-zinc-300 transition-colors cursor-pointer">Terms</button>
          </div>
        </div>
      </div>
    </footer>
  );
};
