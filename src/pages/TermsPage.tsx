import React from 'react';
import { BookOpen, Scale, Cpu, UserCheck } from 'lucide-react';
import { BRAND, getPublicAddressLabel, getShippingPolicyConfig, getSupportEmailHref, getSupportPhoneHref, hasPublicAddress } from '../config/brand';

interface TermsPageProps {
  navigate: (path: string) => void;
}

export const TermsPage: React.FC<TermsPageProps> = ({ navigate }) => {
  const shippingPolicy = getShippingPolicyConfig(BRAND.shippingScope);
  const emailHref = getSupportEmailHref('Terms of Service Inquiry');
  const phoneHref = getSupportPhoneHref();
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      {/* Header */}
      <div className="space-y-4 text-center sm:text-left border-b border-ori-border pb-8">
        <span className="text-xs font-bold uppercase tracking-wider text-ori-accent">
          Legal Agreement
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-stone-900 tracking-tight">
          Terms of Service
        </h1>
        <p className="text-stone-600 text-sm sm:text-base leading-relaxed max-w-2xl">
          Please read these terms governing your use of {BRAND.displayBrand} hardware kits, digital lab guides, software code snippets, and platform services.
        </p>
      </div>

      <div className="bg-white p-8 rounded-xl border border-ori-border space-y-8 text-stone-800 text-sm leading-relaxed">
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Cpu className="w-5 h-5 text-ori-accent" />
            1. Hardware Kit Safety &amp; Usage
          </h2>
          <p className="text-stone-600">
            {BRAND.name} STEM kits contain low-voltage microcontrollers, electronic sensors, battery holders, and mechanical components intended for educational experimentation.
          </p>
          <ul className="list-disc pl-5 space-y-1 text-stone-600 text-xs">
            <li>Users must follow recommended pinouts and voltage limits (e.g. 3.3V / 5V logic) specified in the official interactive project guides.</li>
            <li>Adult or educator supervision is recommended for children under 12 years when handling wiring or tools.</li>
            <li>Component damage caused by short circuits, reverse polarity, or over-voltage wiring is not covered under free DOA replacement.</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-ori-accent" />
            2. Educational License &amp; 5-Step Learn Access
          </h2>
          <p className="text-stone-600">
            Code snippets and pinout references included in purchased project guides may be modified for personal and educational projects. Commercial redistribution or unauthorized republication of paid curriculum content without written consent is prohibited. 5-Step Learn guides are educational references and should be followed carefully on physical hardware.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Scale className="w-5 h-5 text-ori-accent" />
            3. Pricing, Orders &amp; Delivery Scope
          </h2>
          <p className="text-stone-600">
            All order totals, coupon discounts, and shipping fees are calculated and verified on our server before Instant UPI payment verification (no COD).{' '}
            {shippingPolicy.summaryText}
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-ori-accent" />
            4. User Accounts &amp; Support
          </h2>
          <p className="text-stone-600">
            Accounts use Email &amp; Password or WhatsApp OTP sign-in. You are responsible for keeping your account credentials secure. For questions regarding these terms, contact{' '}
            {emailHref ? (
              <a href={emailHref} className="font-semibold text-stone-900 underline">
                {BRAND.supportEmail}
              </a>
            ) : (
              <span className="font-semibold text-stone-900">{BRAND.supportEmail}</span>
            )}
            {phoneHref ? (
              <>
                {' '}or call{' '}
                <a href={phoneHref} className="font-semibold text-stone-900 underline">
                  {BRAND.supportPhone}
                </a>
              </>
            ) : null}
            {hasPublicAddress() ? ` (${getPublicAddressLabel()})` : ''}.
          </p>
        </section>
      </div>

      <div className="flex justify-between items-center pt-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-6 py-2.5 bg-[#2563EB] text-white font-bold text-xs rounded-xl hover:bg-[#1D4ED8] transition-colors cursor-pointer"
        >
          Return Home
        </button>
        <button
          type="button"
          onClick={() => navigate('/privacy')}
          className="text-xs font-semibold text-ori-accent hover:underline"
        >
          View Privacy Policy →
        </button>
      </div>
    </div>
  );
};
