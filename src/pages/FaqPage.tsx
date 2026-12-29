import React, { useEffect, useState } from 'react';
import { FaqItem } from '../types';
import { contentService } from '../services/contentService';
import { BRAND } from '../config/brand';
import { EmptyState } from '../components/common/EmptyState';
import { applyFaqStructuredData } from '../utils/seoManager';
import { HelpCircle, ChevronDown, RefreshCw } from 'lucide-react';

interface FaqPageProps {
  navigate: (path: string) => void;
}

export const FaqPage: React.FC<FaqPageProps> = ({ navigate }) => {
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const loadFaqs = async () => {
    try {
      setLoading(true);
      const data = await contentService.getFaqs();
      setFaqs(data);
    } catch (err) {
      console.error('Error loading FAQs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFaqs();
  }, []);

  useEffect(() => {
    if (loading) return;
    if (faqs.length > 0) {
      applyFaqStructuredData(faqs);
      return;
    }
    applyFaqStructuredData([
      {
        question: 'What age groups are CraftoLearn kits designed for?',
        answer:
          'Our beginner kits are crafted for students in Grades 6–8 (ages 10+), while intermediate and advanced IoT kits are tailored for high school (Grades 9–12) and introductory engineering college students.',
      },
      {
        question: 'How does the QR Code digital guide work?',
        answer:
          'Every physical kit box has a unique QR code printed on the inside lid. Scanning it on any smartphone or tablet directly opens the interactive lab with step-by-step assembly, circuit diagrams, and sample code.',
      },
      {
        question: 'Are these kits reusable for science exhibitions and class projects?',
        answer:
          'Yes, all components (sensors, microcontrollers, breadboards, jumper wires) are fully modular and standard-compliant. Students can disassemble and repurpose them for new inventions.',
      },
      {
        question: 'What if a component gets damaged during assembly?',
        answer:
          'Reach out to our Maker Support team via our support email or WhatsApp and we will assist with troubleshooting or eligible 10-day DOA replacements.',
      },
    ]);
  }, [faqs, loading]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-8">
      <div className="text-center space-y-3">
        <span className="text-xs font-bold uppercase tracking-wider text-ori-accent">
          Support & Guidance
        </span>
        <h1 className="text-3xl font-extrabold text-ori-primary tracking-tight">
          Frequently Asked Questions
        </h1>
        <p className="text-sm text-ori-muted max-w-xl mx-auto">
          Everything you need to know about CraftoLearn (Crafto Learn / Crafto) by Origlena — DIY electronics kits, digital project guides, West Bengal &amp; Pan-India shipping (free above ₹999), and 10-day DOA replacements.
        </p>
      </div>

      {loading ? (
        <div className="space-y-3 skeleton-shimmer">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 border border-ori-border bg-ori-bg" />
          ))}
        </div>
      ) : faqs.length > 0 ? (
        <div className="space-y-3">
          {faqs.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={faq.id || idx}
                className="border border-ori-border bg-white overflow-hidden transition-colors"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between p-5 text-left text-sm font-bold text-ori-primary hover:text-ori-accent cursor-pointer"
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-ori-muted transition-transform ${
                      isOpen ? 'rotate-180 text-ori-accent' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 text-xs text-ori-muted leading-relaxed border-t border-ori-border pt-3">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="p-6 border border-ori-border bg-white space-y-2">
            <h2 className="text-sm font-bold text-ori-primary">
              What age groups are CraftoLearn kits designed for?
            </h2>
            <p className="text-xs text-ori-muted leading-relaxed">
              Our beginner kits are crafted for students in Grades 6–8 (ages 10+), while intermediate and advanced IoT kits are tailored for high school (Grades 9–12) and introductory engineering college students.
            </p>
          </div>

          <div className="p-6 border border-ori-border bg-white space-y-2">
            <h2 className="text-sm font-bold text-ori-primary">
              How does the QR Code digital guide work?
            </h2>
            <p className="text-xs text-ori-muted leading-relaxed">
              Every physical kit box has a unique QR code printed on the inside lid. Scanning it on any smartphone or tablet directly opens the interactive lab with step-by-step assembly, circuit diagrams, and sample code.
            </p>
          </div>

          <div className="p-6 border border-ori-border bg-white space-y-2">
            <h2 className="text-sm font-bold text-ori-primary">
              Are these kits reusable for science exhibitions and class projects?
            </h2>
            <p className="text-xs text-ori-muted leading-relaxed">
              Yes, all components (sensors, microcontrollers, breadboards, jumper wires) are fully modular and standard-compliant. Students can disassemble and repurpose them for new inventions.
            </p>
          </div>

          <div className="p-6 border border-ori-border bg-white space-y-2">
            <h2 className="text-sm font-bold text-ori-primary">
              What if a component gets damaged during assembly?
            </h2>
            <p className="text-xs text-ori-muted leading-relaxed">
              Reach out to our Maker Support team via {BRAND.supportEmail} or phone/WhatsApp ({BRAND.supportPhone}) and we will assist with troubleshooting or eligible DOA replacements.
            </p>
          </div>
        </div>
      )}

      <nav aria-label="Related Storefront Pages" className="pt-4 border-t border-ori-border flex flex-wrap items-center justify-center gap-3 text-xs font-semibold">
        <button type="button" onClick={() => navigate('/kits')} className="text-ori-accent hover:underline cursor-pointer">
          Explore Project Kits
        </button>
        <span className="text-ori-muted">·</span>
        <button type="button" onClick={() => navigate('/parts')} className="text-ori-accent hover:underline cursor-pointer">
          Browse Spare Parts
        </button>
        <span className="text-ori-muted">·</span>
        <button type="button" onClick={() => navigate('/guides')} className="text-ori-accent hover:underline cursor-pointer">
          Public Build Guides
        </button>
        <span className="text-ori-muted">·</span>
        <button type="button" onClick={() => navigate('/learn')} className="text-ori-accent hover:underline cursor-pointer">
          Open Project Guide
        </button>
        <span className="text-ori-muted">·</span>
        <button type="button" onClick={() => navigate('/contact')} className="text-ori-accent hover:underline cursor-pointer">
          Contact Support
        </button>
      </nav>
    </div>
  );
};
