import React, { useState } from 'react';
import { Logo } from './Logo';
import { MessageCircle, Phone, Send, ShieldCheck, Truck, Cpu, CheckCircle2 } from 'lucide-react';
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
    <footer className="bg-gradient-to-br from-[#062C15] via-[#093A1C] to-[#0E4D24] text-[#D7E8DD] border-t border-[#145C2E] pb-20 md:pb-0">
      {/* Compact Trust Strip */}
      <div className="border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center shrink-0">
                <Truck className="w-4 h-4 text-[#86EFAC]" />
              </div>
              <div>
                <p className="font-semibold text-white">Fast Delivery</p>
                <p className="text-[#B8D4C2] text-[11px]">
                  {BRAND.shippingScope === 'WB_ONLY' ? 'West Bengal delivery' : 'Pan-India shipping'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#86EFAC]" />
              </div>
              <div>
                <p className="font-semibold text-white">Quality Assured</p>
                <p className="text-[#B8D4C2] text-[11px]">Lab-tested before dispatch</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center shrink-0">
                <Cpu className="w-4 h-4 text-[#86EFAC]" />
              </div>
              <div>
                <p className="font-semibold text-white">Digital Lab Guides</p>
                <p className="text-[#B8D4C2] text-[11px]">Pinouts, firmware &amp; steps</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4 text-[#86EFAC]" />
              </div>
              <div>
                <p className="font-semibold text-white">QR-Verified Certificates</p>
                <p className="text-[#B8D4C2] text-[11px]">Instant public lookup</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Brand & Actions */}
          <div className="lg:col-span-5 space-y-4">
            <Logo variant="full" size="sm" inverted onClick={() => navigate('/')} />
            <p className="text-xs text-[#C4DACB] leading-relaxed max-w-sm">
              Pre-tested STEM project kits, genuine electronics components, and interactive digital labs engineered for students and makers across India.
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 bg-[#0B5D2A] hover:bg-[#4D9A1D] border border-white/15 text-white font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp Support
                </a>
              )}
              {!BRAND.isPlaceholderContact(BRAND.supportPhone) && (
                <a
                  href={`tel:${BRAND.supportPhone.replace(/[^+\d]/g, '')}`}
                  className="px-3.5 py-2 bg-white/10 hover:bg-white/15 text-white border border-white/15 font-mono text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5 text-[#86EFAC]" />
                  {BRAND.supportPhone}
                </a>
              )}
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="px-3.5 py-2 bg-white hover:bg-[#E8F5EC] text-[#062C15] font-semibold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Contact Us
              </button>
            </div>
          </div>

          {/* Links */}
          <div className="lg:col-span-4 grid grid-cols-3 gap-6 text-xs">
            <div>
              <h4 className="font-semibold text-white uppercase tracking-wider mb-3 text-[11px]">
                Catalog
              </h4>
              <ul className="space-y-2 text-[#B8D4C2]">
                <li>
                  <button type="button" onClick={() => navigate('/kits')} className="hover:text-white transition-colors cursor-pointer">
                    Project Kits
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/parts')} className="hover:text-white transition-colors cursor-pointer">
                    Spare Parts
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/shop')} className="hover:text-white transition-colors cursor-pointer">
                    All Store
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/learn')} className="hover:text-white transition-colors cursor-pointer">
                    Learn Lab
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold text-white uppercase tracking-wider mb-3 text-[11px]">
                Support
              </h4>
              <ul className="space-y-2 text-[#B8D4C2]">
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
              <h4 className="font-semibold text-white uppercase tracking-wider mb-3 text-[11px]">
                Account
              </h4>
              <ul className="space-y-2 text-[#B8D4C2]">
                <li>
                  <button type="button" onClick={() => navigate('/login')} className="hover:text-white transition-colors cursor-pointer">
                    Login
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/account')} className="hover:text-white transition-colors cursor-pointer">
                    My Account
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/account?tab=orders')} className="hover:text-white transition-colors cursor-pointer">
                    Orders
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* Feedback */}
          <div className="lg:col-span-3 bg-black/20 rounded-2xl p-4 border border-white/10 space-y-2.5">
            <h4 className="text-[11px] font-semibold text-white uppercase tracking-wider">
              Direct Feedback
            </h4>
            <p className="text-[11px] text-[#B8D4C2] leading-relaxed">
              Request a kit, component, or lab improvement directly.
            </p>
            <form onSubmit={handleSendFeedback} className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Write a note..."
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 bg-white/10 border border-white/15 rounded-xl text-xs text-white placeholder-[#9FBBA9] focus:outline-hidden focus:border-[#4D9A1D]"
              />
              <button
                type="submit"
                className="p-2 bg-[#4D9A1D] hover:bg-[#5BB026] text-white rounded-xl cursor-pointer transition-colors shrink-0"
                aria-label="Send Feedback"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
            {feedbackSent && (
              <p className="text-[11px] font-medium text-[#86EFAC]">Saved. Thank you.</p>
            )}
          </div>
        </div>

        <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#B8D4C2]">
          <p>© {new Date().getFullYear()} {BRAND.name} · By Origlena Labs. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => navigate('/returns')} className="hover:text-white transition-colors cursor-pointer">Returns</button>
            <button type="button" onClick={() => navigate('/privacy')} className="hover:text-white transition-colors cursor-pointer">Privacy</button>
            <button type="button" onClick={() => navigate('/terms')} className="hover:text-white transition-colors cursor-pointer">Terms</button>
          </div>
        </div>
      </div>
    </footer>
  );
};
