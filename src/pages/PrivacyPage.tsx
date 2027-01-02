import React from 'react';
import { ShieldCheck, Lock, Eye, FileText } from 'lucide-react';
import { BRAND, getPublicAddressLabel, getSupportEmailHref, getSupportPhoneHref, hasPublicAddress } from '../config/brand';

interface PrivacyPageProps {
  navigate: (path: string) => void;
}

export const PrivacyPage: React.FC<PrivacyPageProps> = ({ navigate }) => {
  const emailHref = getSupportEmailHref('Privacy / Data Request');
  const phoneHref = getSupportPhoneHref();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      {/* Header */}
      <div className="space-y-4 text-center sm:text-left border-b border-ori-border pb-8">
        <span className="text-xs font-bold uppercase tracking-wider text-ori-accent">
          Data Governance
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-stone-900 tracking-tight">
          Privacy Policy
        </h1>
        <p className="text-stone-600 text-sm sm:text-base leading-relaxed max-w-2xl">
          At {BRAND.displayBrand}, we protect your personal information and student privacy with strict access controls and encrypted transport.
        </p>
      </div>

      <div className="bg-white p-8 rounded-xl border border-ori-border space-y-8 text-stone-800 text-sm leading-relaxed">
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Lock className="w-5 h-5 text-ori-accent" />
            1. Information We Collect
          </h2>
          <p className="text-stone-600">
            We collect only the information required to authenticate your account, process hardware kit orders, and provide access to digital learning lab guides:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-stone-600 text-xs">
            <li>
              <strong>Account Information (Email &amp; Password / WhatsApp OTP):</strong> Your full name, email address, and optional mobile phone number used to create your account. Authentication is handled through securely managed sessions with industry-standard salted password hashing—{BRAND.name} never stores plaintext passwords.
            </li>
            <li>
              <strong>Order &amp; Fulfillment Data:</strong> Shipping address, phone number for courier delivery updates, and order history.
            </li>
            <li>
              <strong>Learning Progress:</strong> Saved project bookmarks, completed build guide steps, digital lab sessions, and hardware lab preferences.
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-ori-accent" />
            2. Payment Security
          </h2>
          <p className="text-stone-600">
            All online orders are paid via <strong>{BRAND.paymentMethodsLabel}</strong> directly inside your own UPI app. {BRAND.name} <strong>never stores, logs, or accesses your UPI PIN, card numbers, CVV, or banking passwords</strong>. We store only order verification references (such as the UTR number) needed to confirm payment and unlock your order.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Eye className="w-5 h-5 text-ori-accent" />
            3. No Data Selling
          </h2>
          <p className="text-stone-600">
            We respect maker and student privacy. We <strong>never sell, rent, or trade your personal data</strong> to third-party advertisers. Information is shared strictly with essential service providers (our authentication and database hosting providers, payment confirmation workflows, and courier partners for physical delivery).
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <FileText className="w-5 h-5 text-ori-accent" />
            4. Your Data Rights &amp; Contact
          </h2>
          <p className="text-stone-600">
            You may request an export of your account and learning progress data, or request account deletion at any time, by emailing{' '}
            {emailHref ? (
              <a href={emailHref} className="font-semibold text-stone-900 underline">
                {BRAND.supportEmail}
              </a>
            ) : (
              <span className="font-semibold text-stone-900">{BRAND.supportEmail}</span>
            )}
            {phoneHref ? (
              <>
                {' '}or calling{' '}
                <a href={phoneHref} className="font-semibold text-stone-900 underline">
                  {BRAND.supportPhone}
                </a>
              </>
            ) : null}
            .
          </p>
          {hasPublicAddress() ? (
            <p className="text-xs text-stone-500">
              Business Location: {BRAND.displayBrand}, {getPublicAddressLabel()}.
            </p>
          ) : (
            <p className="text-xs text-stone-500">
              Dispatch Region: {BRAND.dispatchRegion}.
            </p>
          )}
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
          onClick={() => navigate('/terms')}
          className="text-xs font-semibold text-ori-accent hover:underline"
        >
          View Terms of Service →
        </button>
      </div>
    </div>
  );
};
