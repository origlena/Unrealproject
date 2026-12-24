import React from 'react';
import { CheckCircle2, ArrowRight, Package } from 'lucide-react';
import { BRAND } from '../config/brand';

interface PaymentConfirmationPageProps {
  orderId: string;
  navigate: (path: string) => void;
}

export const PaymentConfirmationPage: React.FC<PaymentConfirmationPageProps> = ({
  orderId,
  navigate,
}) => {
  return (
    <div className="max-w-2xl mx-auto px-4 py-16 sm:py-24">
      <div className="bg-white border border-stone-200 rounded-xl p-8 shadow-xs text-center space-y-6">
        <div className="w-16 h-16 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">
            Payment Status Updated
          </h1>
          <p className="text-sm text-stone-600">
            Your order <strong className="font-mono">{orderId}</strong> is processed automatically
            through Razorpay. View your order receipt and live status below.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <button
            type="button"
            onClick={() => navigate(`/order-confirmation/${orderId}`)}
            className="px-6 py-3 bg-[#111111] hover:bg-[#262626] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Package className="w-4 h-4" />
            View Order Confirmation
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => navigate('/contact')}
            className="px-6 py-3 border border-stone-200 text-stone-700 hover:bg-stone-50 rounded-xl text-xs font-bold cursor-pointer"
          >
            Contact {BRAND.name}
          </button>
        </div>
      </div>
    </div>
  );
};
