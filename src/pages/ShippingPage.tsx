import React from 'react';
import { Truck, Clock, ShieldCheck, MapPin, PackageCheck, AlertCircle } from 'lucide-react';
import { BRAND, getSupportEmailHref, getSupportPhoneHref } from '../config/brand';

interface ShippingPageProps {
  navigate: (path: string) => void;
}

export const ShippingPage: React.FC<ShippingPageProps> = ({ navigate }) => {
  const emailHref = getSupportEmailHref('Damaged or Missing Kit Part');
  const phoneHref = getSupportPhoneHref();
  const isWbOnly = BRAND.shippingScope === 'WB_ONLY';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-10">
      {/* Page Header */}
      <div className="space-y-4 text-center sm:text-left border-b border-ori-border pb-8">
        <span className="text-xs font-bold uppercase tracking-wider text-ori-accent">
          Logistics &amp; Fulfilment
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-stone-900 tracking-tight">
          Shipping &amp; Delivery Policy
        </h1>
        <p className="text-stone-600 text-sm sm:text-base leading-relaxed max-w-2xl">
          Everything you need to know about STEM kit packaging, dispatch timelines, order tracking, and delivery coverage.
        </p>
      </div>

      {/* Key Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl border border-ori-border space-y-3">
          <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center">
            <Truck className="w-5 h-5" />
          </div>
          <h2 className="font-bold text-stone-900 text-base">Free Shipping at ₹{BRAND.freeShippingThreshold} and Above</h2>
          <p className="text-stone-600 text-xs leading-relaxed">
            {isWbOnly
              ? `Free shipping across West Bengal on orders of ₹${BRAND.freeShippingThreshold} and above (₹${BRAND.flatShippingFee} flat fee below ₹${BRAND.freeShippingThreshold}).`
              : `Free shipping across India on orders of ₹${BRAND.freeShippingThreshold} and above (₹${BRAND.flatShippingFee} flat fee below ₹${BRAND.freeShippingThreshold}).`}
          </p>
        </div>

        <div className="bg-white p-6 rounded-xl border border-ori-border space-y-3">
          <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <h2 className="font-bold text-stone-900 text-base">Fast Dispatch</h2>
          <p className="text-stone-600 text-xs leading-relaxed">
            Confirmed orders are tested, packed, and dispatched within {BRAND.dispatchTimeLabel}.
          </p>
        </div>

        <div className="bg-white p-6 rounded-xl border border-ori-border space-y-3">
          <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h2 className="font-bold text-stone-900 text-base">ESD Safe Packaging</h2>
          <p className="text-stone-600 text-xs leading-relaxed">
            Sensitive microcontrollers and sensors are packed in anti-static bags and cushioned boxes.
          </p>
        </div>
      </div>

      {/* Detailed Content */}
      <div className="bg-white p-8 rounded-xl border border-ori-border space-y-8 text-stone-800 text-sm leading-relaxed">
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-ori-accent" />
            1. Serviceable Area &amp; Delivery Timelines
          </h2>
          <p className="text-stone-600">
            All physical hardware components and STEM kits are dispatched from our {BRAND.city} facility after quality inspection.
            {isWbOnly
              ? ' Currently, physical kit orders ship exclusively to West Bengal PIN codes (700xxx–736xxx and 738xxx–743xxx).'
              : ' Currently, physical kit orders ship to serviceable PIN codes across India.'}
          </p>
          <ul className="list-disc pl-5 space-y-1 text-stone-600 text-xs">
            <li><strong>Order Dispatch:</strong> {BRAND.dispatchTimeLabel} after payment confirmation.</li>
            <li><strong>Standard Delivery ({isWbOnly ? 'West Bengal' : 'Pan-India'}):</strong> {BRAND.deliveryTimeLabel} after dispatch.</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <MapPin className="w-5 h-5 text-ori-accent" />
            2. Order Tracking
          </h2>
          <p className="text-stone-600">
            Once your parcel is handed over to the courier partner, a tracking number is added to your order. Use the <strong>Track Order</strong> page with your Order ID and checkout email or phone number to check delivery status anytime.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-ori-accent" />
            3. Damaged or Missing Parts
          </h2>
          <p className="text-stone-600">
            We inspect component counts prior to shipping. If a component arrives damaged in transit or missing from your kit:
          </p>
          <p className="text-stone-600 text-xs bg-amber-50 border border-amber-200 p-3.5 rounded-xl">
            Please notify us within <strong>{BRAND.returnWindowDays} days</strong> of delivery at{' '}
            {emailHref ? (
              <a href={emailHref} className="font-semibold text-amber-900 underline">
                {BRAND.supportEmail}
              </a>
            ) : (
              <span className="font-semibold text-amber-900">{BRAND.supportEmail}</span>
            )}
            {phoneHref ? (
              <>
                {' '}or call{' '}
                <a href={phoneHref} className="font-semibold text-amber-900 underline">
                  {BRAND.supportPhone}
                </a>
              </>
            ) : null}{' '}
            with your Order ID and a clear photo. Verified transit damage or missing parts are replaced at no extra charge.
          </p>
        </section>
      </div>

      <div className="flex justify-between items-center pt-4">
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="px-6 py-2.5 bg-[#2563EB] text-white font-bold text-xs rounded-xl hover:bg-[#1D4ED8] transition-colors cursor-pointer"
        >
          Explore STEM Kits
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
