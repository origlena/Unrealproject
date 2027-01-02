import React, { useEffect, useState } from 'react';
import { FaqItem } from '../types';
import { contentService } from '../services/contentService';
import { BRAND, getShippingPolicyConfig, getSupportPhoneHref } from '../config/brand';
import { applyFaqStructuredData } from '../utils/seoManager';
import { ChevronDown } from 'lucide-react';

interface FaqPageProps {
  navigate: (path: string) => void;
}

export const FaqPage: React.FC<FaqPageProps> = ({ navigate }) => {
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const shippingPolicy = getShippingPolicyConfig(BRAND.shippingScope);
  const phoneHref = getSupportPhoneHref();

  const loadFaqs = async () => {
    try {
      setLoading(true);
      const data = await contentService.getFaqs();
      setFaqs(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error loading FAQs:', err);
      setFaqs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFaqs();
  }, []);

  const defaultPolicyFaqs: Array<Pick<FaqItem, 'id' | 'question' | 'answer'>> = [
    {
      id: 'default-age-groups',
      question: 'What age groups are CraftoLearn kits designed for?',
      answer:
        'Our beginner kits are crafted for students in Grades 6–8 (ages 10+), while intermediate and advanced IoT kits are tailored for high school (Grades 9–12) and introductory engineering college students.',
    },
    {
      id: 'default-qr-guide',
      question: 'How does the QR Code digital guide work?',
      answer:
        'Every physical kit box has a unique QR code printed on the inside lid. Scanning it on any smartphone or tablet directly opens the interactive 5-Step Learn guide with step-by-step assembly, circuit diagrams, and sample code.',
    },
    {
      id: 'default-shipping-free',
      question: 'Is shipping free?',
      answer: `Yes, CraftoLearn offers ${shippingPolicy.summaryText}`,
    },
    {
      id: 'default-payment-methods',
      question: 'What payment methods are accepted?',
      answer: 'CraftoLearn accepts Instant UPI only. Cash on Delivery (COD) is not available.',
    },
    {
      id: 'default-delivery-time',
      question: 'How long do dispatch and delivery take?',
      answer:
        'Orders are dispatched in 1–2 business days and delivered in 3–7 business days across serviceable PIN codes in India.',
    },
    {
      id: 'default-plant-kit-esp32',
      question: 'Is the ESP32 included in the Smart Auto Plant Watering System Kit?',
      answer:
        'Yes. The ESP32 development board (3.3V logic with Wi-Fi and Bluetooth) is included in the Smart Auto Plant Watering System Kit alongside the soil moisture sensor, mini DC pump, tubing, relay/switching stage, jumper wires, and 5-Step Learn guide.',
    },
    {
      id: 'default-hc-sr04-uno',
      question: 'Do I need level shifting for HC-SR04 Echo with Arduino Uno?',
      answer:
        'No. Arduino Uno R3 uses 5V logic, so the HC-SR04 Echo pin connects directly without level shifting. A 1kΩ + 2kΩ voltage divider is only needed for 3.3V boards like ESP32.',
    },
    {
      id: 'default-doa',
      question: 'What if a component is defective on arrival?',
      answer: `CraftoLearn provides an eligible ${BRAND.returnWindowDays}-day defective/DOA replacement policy. Reach out to ${BRAND.supportEmail} or call ${BRAND.supportPhone} with your order ID for troubleshooting or replacement support.`,
    },
    {
      id: 'default-contact-support',
      question: 'How can I contact CraftoLearn support?',
      answer: `You can reach CraftoLearn support by email at ${BRAND.supportEmail} or by phone at ${BRAND.supportPhone}.`,
    },
  ];
  const visibleFaqs: Array<Pick<FaqItem, 'id' | 'question' | 'answer'>> =
    faqs.length > 0 ? faqs : defaultPolicyFaqs;

  useEffect(() => {
    if (loading) return;
    if (visibleFaqs.length > 0) {
      applyFaqStructuredData(visibleFaqs);
    }
  }, [faqs, loading]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-8">
      <div className="text-center space-y-3">
        <span className="text-xs font-bold uppercase tracking-wider text-ori-accent">
          Support &amp; Guidance
        </span>
        <h1 className="text-3xl font-extrabold text-ori-primary tracking-tight">
          Frequently Asked Questions
        </h1>
        <p className="text-sm text-ori-muted max-w-xl mx-auto">
          Answers about {BRAND.displayBrand} DIY electronics kits, 5-Step Learn guides, shipping ({shippingPolicy.shortRegionLabel}, free on orders of ₹{BRAND.freeShippingThreshold} and above), and {BRAND.returnWindowDays}-day DOA replacements.
        </p>
      </div>

      {loading ? (
        <div className="space-y-3 skeleton-shimmer">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 border border-ori-border bg-ori-bg" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="space-y-3">
            {visibleFaqs.map((faq, idx) => {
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

          {faqs.length === 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <button
                type="button"
                onClick={() => navigate('/shipping')}
                className="p-4 bg-white border border-ori-border hover:border-[#2563EB]/40 text-left space-y-1 transition-colors cursor-pointer"
              >
                <p className="font-bold text-ori-primary">Shipping Policy</p>
                <p className="text-ori-muted">
                  {shippingPolicy.shortRegionLabel} · ₹{BRAND.flatShippingFee} flat (free on orders of ₹{BRAND.freeShippingThreshold} and above)
                </p>
              </button>
              <button
                type="button"
                onClick={() => navigate('/returns')}
                className="p-4 bg-white border border-ori-border hover:border-[#2563EB]/40 text-left space-y-1 transition-colors cursor-pointer"
              >
                <p className="font-bold text-ori-primary">Returns &amp; DOA</p>
                <p className="text-ori-muted">
                  {BRAND.returnWindowDays}-day DOA component replacement window
                </p>
              </button>
              <button
                type="button"
                onClick={() => navigate('/terms')}
                className="p-4 bg-white border border-ori-border hover:border-[#2563EB]/40 text-left space-y-1 transition-colors cursor-pointer"
              >
                <p className="font-bold text-ori-primary">Terms &amp; Payments</p>
                <p className="text-ori-muted">{BRAND.paymentMethodsLabel}</p>
              </button>
            </div>
          )}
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
        {phoneHref && (
          <>
            <span className="text-ori-muted">·</span>
            <a href={phoneHref} className="text-ori-accent hover:underline font-mono">
              {BRAND.supportPhone}
            </a>
          </>
        )}
      </nav>
    </div>
  );
};
