import React from 'react';
import { RotateCcw, ShieldAlert, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import { BRAND, getSupportEmailHref, getSupportPhoneHref } from '../config/brand';

interface ReturnsPageProps {
  navigate: (path: string) => void;
}

export const ReturnsPage: React.FC<ReturnsPageProps> = ({ navigate }) => {
  const emailHref = getSupportEmailHref('Replacement / Refund Request');
  const phoneHref = getSupportPhoneHref();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      {/* Header */}
      <div className="space-y-4 text-center sm:text-left border-b border-ori-border pb-8">
        <span className="text-xs font-bold uppercase tracking-wider text-ori-accent">
          Fair Replacement Policy
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-stone-900 tracking-tight">
          Returns, Replacements &amp; Refunds
        </h1>
        <p className="text-stone-600 text-sm sm:text-base leading-relaxed max-w-2xl">
          Clear, honest coverage for defective-on-arrival (DOA) electronics and {BRAND.paymentMethodsLabel.toLowerCase()} (no COD) orders.
        </p>
      </div>

      <div className="bg-white p-8 rounded-xl border border-ori-border space-y-8 text-stone-800 text-sm leading-relaxed">
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-ori-accent" />
            1. {BRAND.returnWindowDays}-Day DOA Component Replacement
          </h2>
          <p className="text-stone-600">
            We offer a <strong>{BRAND.returnWindowDays}-Day Dead-on-Arrival (DOA) Replacement</strong> for items that arrive defective, damaged in transit, or missing from your kit.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl space-y-2 text-emerald-900">
              <p className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Covered (Free Replacement)
              </p>
              <ul className="list-disc pl-5 space-y-1 text-emerald-800">
                <li>Microcontrollers failing out of the box before custom wiring.</li>
                <li>Sensors, displays, or motors damaged during courier transit.</li>
                <li>Missing jumper wires, fasteners, or chassis parts from the BOM.</li>
              </ul>
            </div>

            <div className="bg-rose-50 border border-rose-200 p-4 rounded-xl space-y-2 text-rose-900">
              <p className="font-bold flex items-center gap-1.5">
                <XCircle className="w-4 h-4 text-rose-600" />
                Not Covered (User-Wiring Damage)
              </p>
              <ul className="list-disc pl-5 space-y-1 text-rose-800">
                <li>Boards or modules burnt by reverse polarity or short circuits.</li>
                <li>Over-voltage damage (e.g., applying 5V+ to 3.3V-only pins).</li>
                <li>Physical damage from improper soldering or modification.</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-600" />
            2. How to Request a Replacement or Return
          </h2>
          <ol className="list-decimal pl-5 space-y-2 text-stone-600 text-xs">
            <li>Capture a clear photo or short video showing the defect or missing item alongside the kit packaging.</li>
            <li>
              Email our team at{' '}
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
              ) : null}{' '}
              with your Order ID within {BRAND.returnWindowDays} days of delivery.
            </li>
            <li>Once approved, we dispatch the replacement component or share return instructions.</li>
          </ol>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-ori-accent" />
            3. Need Support With an Order?
          </h2>
          <p className="text-stone-600">
            For any defective-on-arrival, damaged, or missing component inquiry — or questions about an order paid via <strong>{BRAND.paymentMethodsLabel} (no COD)</strong> — contact{' '}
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
            ) : null}{' '}
            with your Order ID and we will help review eligibility.
          </p>
        </section>
      </div>

      <div className="flex justify-between items-center pt-4">
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-2.5 bg-[#2563EB] text-white font-bold text-xs rounded-xl hover:bg-[#1D4ED8] transition-colors cursor-pointer"
        >
          Return to Shop
        </button>
        <button
          type="button"
          onClick={() => navigate('/contact')}
          className="text-xs font-semibold text-ori-accent hover:underline"
        >
          Contact Support →
        </button>
      </div>
    </div>
  );
};
