import React, { useState } from 'react';
import { Logo } from './Logo';
import { MessageCircle, Send } from 'lucide-react';
import { feedbackService } from '../../services/feedbackService';
import { BRAND, getWhatsAppHref } from '../../config/brand';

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

  const whatsappHref = getWhatsAppHref('Hi CraftoLearn! I need help with a STEM kit.');

  return (
    <footer className="bg-[#062811] text-[#C9DFCB] border-t border-[#0D4B20] pb-20 md:pb-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 space-y-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Brand + 1-line tagline + WhatsApp/Contact */}
          <div className="lg:col-span-4 space-y-3.5">
            <Logo
              variant="horizontal"
              size="md"
              inverted
              subtitle="by Origlena"
              onClick={() => navigate('/')}
            />
            <p className="text-xs text-[#C9DFCB]/85 leading-relaxed max-w-xs">
              Pre-tested STEM kits, genuine components &amp; interactive labs by Origlena.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 bg-[#A8F04B] hover:bg-[#98E43C] text-[#0D3B18] font-bold text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
              )}
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="px-3.5 py-2 bg-white/10 hover:bg-white/15 text-white border border-white/15 font-semibold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Contact
              </button>
            </div>
          </div>

          {/* 3 Compact Columns */}
          <div className="lg:col-span-5 grid grid-cols-3 gap-4 text-xs">
            <div>
              <h4 className="font-bold text-white uppercase tracking-wider mb-2.5 text-[10px]">
                Store
              </h4>
              <ul className="space-y-2">
                <li>
                  <button type="button" onClick={() => navigate('/kits')} className="text-[#C9DFCB] hover:text-[#A8F04B] transition-colors cursor-pointer">
                    Project Kits
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/parts')} className="text-[#C9DFCB] hover:text-[#A8F04B] transition-colors cursor-pointer">
                    Spare Parts
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/learn')} className="text-[#C9DFCB] hover:text-[#A8F04B] transition-colors cursor-pointer">
                    Learn Lab
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-white uppercase tracking-wider mb-2.5 text-[10px]">
                Support
              </h4>
              <ul className="space-y-2">
                <li>
                  <button type="button" onClick={() => navigate('/track-order')} className="text-[#C9DFCB] hover:text-[#A8F04B] transition-colors cursor-pointer">
                    Track Order
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/verify-certificate')} className="text-[#C9DFCB] hover:text-[#A8F04B] transition-colors cursor-pointer">
                    Certificates
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/faq')} className="text-[#C9DFCB] hover:text-[#A8F04B] transition-colors cursor-pointer">
                    FAQ &amp; Shipping
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-bold text-white uppercase tracking-wider mb-2.5 text-[10px]">
                Account
              </h4>
              <ul className="space-y-2">
                <li>
                  <button type="button" onClick={() => navigate('/login')} className="text-[#C9DFCB] hover:text-[#A8F04B] transition-colors cursor-pointer">
                    Login
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/account')} className="text-[#C9DFCB] hover:text-[#A8F04B] transition-colors cursor-pointer">
                    My Account
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/account?tab=orders')} className="text-[#C9DFCB] hover:text-[#A8F04B] transition-colors cursor-pointer">
                    Orders
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* Slim 1-line Request a Kit or Part */}
          <div className="lg:col-span-3 space-y-2">
            <label htmlFor="footer-kit-request" className="block text-[11px] font-bold text-white">
              Request a Kit or Part
            </label>
            <form onSubmit={handleSendFeedback} className="flex items-center gap-1.5">
              <input
                id="footer-kit-request"
                type="text"
                placeholder="ESP32-S3, motor driver..."
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                className="flex-1 min-w-0 h-9 px-3 bg-[#0B3B1A] border border-white/15 rounded-xl text-xs text-white placeholder:text-[#C9DFCB]/55 focus:outline-hidden focus:border-[#A8F04B]"
              />
              <button
                type="submit"
                className="h-9 px-3 bg-[#A8F04B] hover:bg-[#98E43C] text-[#0D3B18] rounded-xl cursor-pointer transition-colors shrink-0 inline-flex items-center justify-center font-bold"
                aria-label="Send Request"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
            {feedbackSent && (
              <p className="text-[11px] font-medium text-[#A8F04B]">Request noted. Thank you.</p>
            )}
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#C9DFCB]/80">
          <p>© {new Date().getFullYear()} {BRAND.name} · Origlena</p>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => navigate('/returns')} className="hover:text-[#A8F04B] transition-colors cursor-pointer">Returns</button>
            <span className="text-white/25">·</span>
            <button type="button" onClick={() => navigate('/privacy')} className="hover:text-[#A8F04B] transition-colors cursor-pointer">Privacy</button>
            <span className="text-white/25">·</span>
            <button type="button" onClick={() => navigate('/terms')} className="hover:text-[#A8F04B] transition-colors cursor-pointer">Terms</button>
          </div>
        </div>
      </div>
    </footer>
  );
};
