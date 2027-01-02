import React, { useMemo, useState } from 'react';
import { Logo } from './Logo';
import { Mail, MessageCircle, Phone, Send } from 'lucide-react';
import { feedbackService } from '../../services/feedbackService';
import { BRAND, getPublicSocialLinks, getShippingPolicyConfig, getSupportPhoneHref, getWhatsAppHref } from '../../config/brand';
import { useCatalog } from '../../context/CatalogContext';
import { ALL_SEO_CATEGORIES } from '../../config/seoCategories';
import { matchesPrimarySeoCategory } from '../../config/productDepth';
import { SEO_GUIDE_LINKS } from '../../config/seoGuideLinks';

interface FooterProps {
  navigate: (path: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ navigate }) => {
  const [feedback, setFeedback] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const { kits, parts } = useCatalog();

  const shippingPolicy = useMemo(
    () => getShippingPolicyConfig(BRAND.shippingScope),
    []
  );

  // Live non-empty SEO categories only (never link empty categories in crawlable nav)
  const activeCategories = useMemo(() => {
    const allItems = [
      ...(Array.isArray(kits) ? kits : []).map((k) => ({
        type: 'kit' as const,
        item: { slug: k.slug, id: k.id, title: k.title, category: k.category, productType: 'kit' },
      })),
      ...(Array.isArray(parts) ? parts : []).map((p) => ({
        type: 'part' as const,
        item: p,
      })),
    ];
    if (allItems.length === 0) {
      return [];
    }
    return ALL_SEO_CATEGORIES.filter((cat) =>
      allItems.some(
        (entry) => entry.type === cat.type && matchesPrimarySeoCategory(entry.item, cat, entry.type)
      )
    );
  }, [kits, parts]);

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
  const phoneHref = getSupportPhoneHref();

  return (
    <footer className="bg-[#0F172A] text-[#CBD5E1] border-t border-[#1E293B] pb-20 md:pb-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Brand + tagline + actions */}
          <div className="lg:col-span-4 space-y-3.5">
            <Logo
              variant="horizontal"
              size="md"
              inverted
              subtitle="by Origlena"
              onClick={() => navigate('/')}
            />
            <p className="text-xs text-[#CBD5E1] leading-relaxed max-w-xs">
              Pre-tested STEM hardware kits, genuine components, 5-Step Learn guides, and QR-verified certificates by Origlena.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {whatsappHref && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 py-2 bg-[#C4F82A] hover:bg-[#B5E81E] text-[#0F172A] border border-[#9BCC14] font-extrabold text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" strokeWidth={2.25} />
                  WhatsApp
                </a>
              )}
              {phoneHref && (
                <a
                  href={phoneHref}
                  className="min-h-[44px] px-4 py-2 bg-white/10 hover:bg-white/15 text-white border border-white/20 font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" strokeWidth={2} />
                  {BRAND.supportPhone}
                </a>
              )}
              <a
                href={`mailto:${BRAND.supportEmail}`}
                className="min-h-[44px] px-4 py-2 bg-white/10 hover:bg-white/15 text-white border border-white/20 font-semibold text-xs rounded-xl inline-flex items-center gap-1.5 transition-colors"
              >
                <Mail className="w-3.5 h-3.5" strokeWidth={2} />
                {BRAND.supportEmail}
              </a>
            </div>
          </div>

          {/* 3 Compact Columns */}
          <div className="lg:col-span-5 grid grid-cols-3 gap-4 text-xs">
            <nav aria-label="Store links">
              <h2 className="font-mono font-bold text-white uppercase tracking-wider mb-3 text-[10px]">
                Store
              </h2>
              <ul className="space-y-0.5 sm:space-y-1.5">
                <li>
                  <a href="/kits" onClick={(e) => { e.preventDefault(); navigate('/kits'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] text-[#E2E8F0] hover:text-[#C4F82A] transition-colors">
                    Project Kits
                  </a>
                </li>
                <li>
                  <a href="/parts" onClick={(e) => { e.preventDefault(); navigate('/parts'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] text-[#E2E8F0] hover:text-[#C4F82A] transition-colors">
                    Spare Parts
                  </a>
                </li>
                <li>
                  <a href="/learn" onClick={(e) => { e.preventDefault(); navigate('/learn'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] text-[#E2E8F0] hover:text-[#C4F82A] transition-colors">
                    5-Step Learn
                  </a>
                </li>
              </ul>
            </nav>

            <nav aria-label="Support links">
              <h2 className="font-mono font-bold text-white uppercase tracking-wider mb-2 text-[10px]">
                Support
              </h2>
              <ul className="space-y-0.5 sm:space-y-1.5">
                <li>
                  <a href="/track-order" onClick={(e) => { e.preventDefault(); navigate('/track-order'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] text-[#E2E8F0] hover:text-[#C4F82A] transition-colors">
                    Track Order
                  </a>
                </li>
                <li>
                  <a href="/verify-certificate" onClick={(e) => { e.preventDefault(); navigate('/verify-certificate'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] text-[#E2E8F0] hover:text-[#C4F82A] transition-colors">
                    Certificates
                  </a>
                </li>
                <li>
                  <a href="/faq" onClick={(e) => { e.preventDefault(); navigate('/faq'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] text-[#E2E8F0] hover:text-[#C4F82A] transition-colors">
                    FAQ &amp; Shipping
                  </a>
                </li>
                <li>
                  <a href="/contact" onClick={(e) => { e.preventDefault(); navigate('/contact'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] text-[#E2E8F0] hover:text-[#C4F82A] transition-colors">
                    Contact
                  </a>
                </li>
              </ul>
            </nav>

            <nav aria-label="Account links">
              <h2 className="font-mono font-bold text-white uppercase tracking-wider mb-2 text-[10px]">
                Account
              </h2>
              <ul className="space-y-0.5 sm:space-y-1.5">
                <li>
                  <a href="/login" onClick={(e) => { e.preventDefault(); navigate('/login'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] text-[#E2E8F0] hover:text-[#C4F82A] transition-colors">
                    Login
                  </a>
                </li>
                <li>
                  <a href="/account" onClick={(e) => { e.preventDefault(); navigate('/account'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] text-[#E2E8F0] hover:text-[#C4F82A] transition-colors">
                    My Account
                  </a>
                </li>
                <li>
                  <a href="/account?tab=orders" onClick={(e) => { e.preventDefault(); navigate('/account?tab=orders'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] text-[#E2E8F0] hover:text-[#C4F82A] transition-colors">
                    Orders
                  </a>
                </li>
              </ul>
            </nav>
          </div>

          {/* Slim Request a Kit or Part */}
          <div className="lg:col-span-3 space-y-2">
            <label htmlFor="footer-kit-request" className="block text-[11px] font-bold text-white">
              Request a Kit or Part
            </label>
            <form onSubmit={handleSendFeedback} aria-label="Request a kit or electronic part" className="flex items-center gap-1.5">
              <input
                id="footer-kit-request"
                type="text"
                placeholder="Arduino, ESP32, sensor, or kit..."
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                className="flex-1 min-w-0 min-h-[44px] px-3 bg-[#1E293B] border border-white/20 rounded-xl text-xs text-white placeholder:text-[#CBD5E1] focus:outline-hidden focus:border-[#C4F82A]"
              />
              <button
                type="submit"
                className="min-h-[44px] min-w-[44px] px-3 bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-[#1E40AF] rounded-xl cursor-pointer transition-colors shrink-0 inline-flex items-center justify-center font-bold"
                aria-label="Send Request"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={2.25} />
              </button>
            </form>
            {feedbackSent && (
              <p className="text-[11px] font-semibold text-[#C4F82A]">Request noted. Thank you.</p>
            )}
          </div>
        </div>

        {/* Dynamic crawlable Shop Categories & Buying Guides */}
        <div className="pt-5 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-6 text-[11px]">
          {activeCategories.length > 0 && (
            <nav aria-label="Shop Categories">
              <h2 className="font-mono font-bold text-white uppercase tracking-wider mb-2.5 text-[10px]">
                Shop Categories
              </h2>
              <ul className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[#CBD5E1]">
                {activeCategories.map((cat) => (
                  <li key={cat.path}>
                    <a
                      href={cat.path}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(cat.path);
                      }}
                      className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors"
                    >
                      {cat.label}
                    </a>
                  </li>
                ))}
                <li>
                  <a
                    href="/shop"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/shop');
                    }}
                    className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors font-semibold text-white"
                  >
                    All Catalog
                  </a>
                </li>
              </ul>
            </nav>
          )}

          <nav aria-label="Buying Guides and Resources">
            <h2 className="font-mono font-bold text-white uppercase tracking-wider mb-2 text-[10px]">
              Buying Guides &amp; Info
            </h2>
            <ul className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[#CBD5E1]">
              {SEO_GUIDE_LINKS.map((guide) => (
                <li key={guide.path}>
                  <a
                    href={guide.path}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(guide.path);
                    }}
                    className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors"
                  >
                    {guide.categoryLabel}
                  </a>
                </li>
              ))}
              <li>
                <a href="/guides" onClick={(e) => { e.preventDefault(); navigate('/guides'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors font-semibold text-white">
                  All Guides
                </a>
              </li>
              <li>
                <a href="/about" onClick={(e) => { e.preventDefault(); navigate('/about'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors">
                  About
                </a>
              </li>
              <li>
                <a href="/feedback" onClick={(e) => { e.preventDefault(); navigate('/feedback'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors">
                  Feedback
                </a>
              </li>
              <li>
                <a href="/shipping" onClick={(e) => { e.preventDefault(); navigate('/shipping'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors">
                  Shipping
                </a>
              </li>
              <li>
                <a href="/returns" onClick={(e) => { e.preventDefault(); navigate('/returns'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors">
                  Returns
                </a>
              </li>
            </ul>
          </nav>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-2.5">
          {getPublicSocialLinks().length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#E2E8F0]">
              {getPublicSocialLinks().map((social) => (
                <a
                  key={social.id}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors font-semibold"
                >
                  {social.label}
                </a>
              ))}
            </div>
          )}

          <p className="text-[11px] text-[#CBD5E1]">
            {BRAND.displayBrand} — {shippingPolicy.dispatchNote} · Free Delivery on orders of ₹{BRAND.freeShippingThreshold} and above.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#CBD5E1]">
            <p>&copy; {new Date().getFullYear()} {BRAND.name} · by Origlena</p>
            <div className="flex items-center gap-4">
              <a href="/returns" onClick={(e) => { e.preventDefault(); navigate('/returns'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors">Returns</a>
              <span className="text-white/25" aria-hidden="true">|</span>
              <a href="/privacy" onClick={(e) => { e.preventDefault(); navigate('/privacy'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors">Privacy</a>
              <span className="text-white/25" aria-hidden="true">|</span>
              <a href="/terms" onClick={(e) => { e.preventDefault(); navigate('/terms'); }} className="inline-flex items-center min-h-[44px] sm:min-h-[28px] hover:text-[#C4F82A] transition-colors">Terms</a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
