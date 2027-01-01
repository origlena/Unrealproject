import React, { useState } from 'react';
import { ArrowRight, ChevronDown, HelpCircle } from 'lucide-react';
import { BRAND } from '../../config/brand';

interface HomeFaqPreviewProps {
  navigate: (path: string) => void;
}

const HOME_FAQS = [
  {
    id: 'shipping',
    question: `How much is shipping and how fast do you deliver?`,
    answer: `Shipping is ₹${BRAND.flatShippingFee} flat pan-India and FREE on orders of ₹${BRAND.freeShippingThreshold} and above. We dispatch within ${BRAND.dispatchTimeLabel}, and typical delivery takes ${BRAND.deliveryTimeLabel} to serviceable PIN codes across India.`,
  },
  {
    id: 'payment',
    question: 'Do you offer Cash on Delivery (COD)?',
    answer: `No — we accept ${BRAND.paymentMethodsLabel} only (no COD). Every order shows the exact locked total including shipping before you pay, with zero hidden charges.`,
  },
  {
    id: 'doa',
    question: `What if a board or sensor arrives damaged?`,
    answer: `All orders are covered by our ${BRAND.returnWindowDays}-day DOA (Dead on Arrival) replacement policy. Share a quick photo or short video within ${BRAND.returnWindowDays} days of delivery and we will replace the defective item.`,
  },
  {
    id: 'concept-images',
    question: 'Why do some spare parts show a concept image label?',
    answer: `We are a newly launched store adding real studio photos batch by batch. Items labelled "Concept image — actual product photo coming soon" use honest branded illustrations until real product photography is uploaded.`,
  },
  {
    id: 'kits-vs-parts',
    question: 'What is the difference between Project Kits and Spare Parts?',
    answer: `Project Kits bundle the matching hardware parts with our 5-Step Learn guide, tested code, wiring diagram, and QR-verified certificate. Spare Parts are standalone bench-tested boards, sensors, and modules for repairs or custom builds.`,
  },
];

export const HomeFaqPreview: React.FC<HomeFaqPreviewProps> = ({ navigate }) => {
  const [openId, setOpenId] = useState<string | null>(HOME_FAQS[0].id);

  return (
    <section
      id="home-faq-section"
      aria-labelledby="home-faq-heading"
      className="bg-white rounded-2xl border border-[#E5E7EB] p-5 sm:p-7 space-y-4 shadow-studio"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
        <div className="space-y-1">
          <h2
            id="home-faq-heading"
            className="text-base sm:text-xl font-extrabold text-[#0F172A] tracking-[-0.025em] flex items-center gap-2"
          >
            <HelpCircle className="w-5 h-5 text-[#2563EB] shrink-0" strokeWidth={2.25} aria-hidden="true" />
            <span>Quick Answers Before You Order</span>
          </h2>
          <p className="text-xs sm:text-sm text-[#475569]">
            Shipping, Instant UPI payment, {BRAND.returnWindowDays}-day DOA policy, and concept image transparency.
          </p>
        </div>

        <a
          href="/faq"
          onClick={(e) => {
            e.preventDefault();
            navigate('/faq');
          }}
          className="inline-flex items-center min-h-[44px] sm:min-h-0 gap-1 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
        >
          <span>View all FAQs</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
        </a>
      </div>

      <div className="divide-y divide-[#E5E7EB]">
        {HOME_FAQS.map((faq) => {
          const isOpen = openId === faq.id;
          const panelId = `home-faq-panel-${faq.id}`;
          return (
            <div key={faq.id} className="py-3 first:pt-1 last:pb-1">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenId(isOpen ? null : faq.id)}
                className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left text-sm font-bold text-[#0F172A] hover:text-[#2563EB] transition-colors cursor-pointer rounded-lg"
              >
                <span>{faq.question}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={`w-4 h-4 text-[#2563EB] shrink-0 transition-transform duration-200 ${
                    isOpen ? 'rotate-180' : ''
                  }`}
                  strokeWidth={2.25}
                />
              </button>
              {isOpen && (
                <div
                  id={panelId}
                  role="region"
                  className="pt-1.5 pb-1 pr-6 text-xs sm:text-sm text-[#334155] leading-relaxed"
                >
                  {faq.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="pt-2 border-t border-[#E5E7EB] flex flex-wrap items-center gap-x-5 gap-y-0.5 text-xs font-semibold text-[#475569]">
        <a
          href="/shipping"
          onClick={(e) => {
            e.preventDefault();
            navigate('/shipping');
          }}
          className="inline-flex items-center min-h-[44px] sm:min-h-[32px] text-[#2563EB] hover:underline"
        >
          Shipping Policy
        </a>
        <a
          href="/returns"
          onClick={(e) => {
            e.preventDefault();
            navigate('/returns');
          }}
          className="inline-flex items-center min-h-[44px] sm:min-h-[32px] text-[#2563EB] hover:underline"
        >
          {BRAND.returnWindowDays}-Day DOA Returns
        </a>
        <a
          href="/contact"
          onClick={(e) => {
            e.preventDefault();
            navigate('/contact');
          }}
          className="inline-flex items-center min-h-[44px] sm:min-h-[32px] text-[#2563EB] hover:underline"
        >
          Contact Support
        </a>
      </div>
    </section>
  );
};
