import React, { useState } from 'react';
import { CheckCircle2, Loader2, Ticket } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { AppliedCoupon } from '../../types';

interface CouponBoxProps {
  label?: string;
  placeholder?: string;
  /** Optional controlled override (e.g. for /order-kit/:slug where subtotal differs from cart). */
  appliedCoupon?: AppliedCoupon | null;
  loading?: boolean;
  error?: string | null;
  onApply?: (code: string) => Promise<boolean>;
  onRemove?: () => void;
  onClearError?: () => void;
  /** Optional note shown under applied badge (e.g. when some cart items are unchecked). */
  hint?: string | null;
}

/**
 * Reusable single-apply CouponBox styled in PCB Forest & Clean Lab tokens.
 * Uses a div + Enter key handler (never a nested <form>) so it works cleanly
 * both standalone (/cart) and inside checkout forms (/checkout, /order-kit/:slug).
 */
export const CouponBox: React.FC<CouponBoxProps> = ({
  label = 'Promo Code',
  placeholder = 'e.g. WELCOME10',
  appliedCoupon: propAppliedCoupon,
  loading: propLoading,
  error: propError,
  onApply: propOnApply,
  onRemove: propOnRemove,
  onClearError: propOnClearError,
  hint,
}) => {
  const cart = useCart();
  const isControlled = propOnApply !== undefined || propAppliedCoupon !== undefined;

  const appliedCoupon = isControlled ? (propAppliedCoupon ?? null) : cart.appliedCoupon;
  const loading = isControlled ? Boolean(propLoading) : cart.couponLoading;
  const error = isControlled ? (propError ?? null) : cart.couponError;
  const applyFn = isControlled ? propOnApply ?? (async () => false) : cart.applyCoupon;
  const removeFn = isControlled ? propOnRemove ?? (() => {}) : cart.removeCoupon;
  const clearErrorFn = isControlled ? propOnClearError ?? (() => {}) : cart.clearCouponError;

  const [inputCode, setInputCode] = useState('');

  const handleApply = async () => {
    if (loading) return;
    const trimmed = inputCode.trim().toUpperCase();
    const ok = await applyFn(trimmed);
    if (ok) {
      setInputCode('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleApply();
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-bold text-[#111814]">
        <Ticket className="w-4 h-4 text-[#0B5D2A]" />
        <span>{label}</span>
      </div>

      {appliedCoupon ? (
        <div
          role="status"
          aria-live="polite"
          className="px-3 py-2.5 bg-[#E8F5EC] border border-[#C6E6D0] rounded-xl flex items-center justify-between gap-2 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#0B5D2A] shrink-0" />
            <span className="text-[#062C15] font-semibold truncate">
              <span className="font-mono font-extrabold">{appliedCoupon.code}</span>
              {' applied — You save '}
              <span className="font-extrabold text-[#0B5D2A] tabular-nums">
                ₹{appliedCoupon.discountAmount.toLocaleString('en-IN')}
              </span>
            </span>
          </div>
          <button
            type="button"
            onClick={removeFn}
            className="text-[11px] font-bold text-[#0B5D2A] hover:text-[#DC2626] transition-colors shrink-0 cursor-pointer px-1.5 py-0.5 rounded-md hover:bg-white/70"
            aria-label={`Remove coupon ${appliedCoupon.code}`}
          >
            Remove
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            type="text"
            value={inputCode}
            onChange={(e) => {
              setInputCode(e.target.value.toUpperCase());
              if (error) clearErrorFn();
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-label="Coupon code"
            disabled={loading}
            autoCapitalize="characters"
            autoComplete="off"
            className="flex-1 h-9 px-3 bg-[#EDF1EE] border border-[#E2E8E4] rounded-xl text-xs font-mono uppercase font-bold text-[#111814] placeholder:text-[#8A948E] placeholder:font-sans placeholder:normal-case placeholder:font-medium focus:outline-hidden focus:border-[#0B5D2A] focus:bg-white disabled:opacity-60 transition-colors"
          />
          <button
            type="button"
            onClick={() => void handleApply()}
            disabled={loading}
            className="h-9 px-4 bg-[#0B5D2A] hover:bg-[#07421D] active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl cursor-pointer transition-[background-color,transform] duration-150 inline-flex items-center justify-center gap-1.5 shrink-0 min-w-[72px]"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>...</span>
              </>
            ) : (
              <span>Apply</span>
            )}
          </button>
        </div>
      )}

      {appliedCoupon && hint && (
        <p className="text-[11px] font-medium text-[#5A655E]">{hint}</p>
      )}

      {!appliedCoupon && error && (
        <p role="alert" className="text-[11px] font-semibold text-[#DC2626]">
          {error}
        </p>
      )}
    </div>
  );
};
