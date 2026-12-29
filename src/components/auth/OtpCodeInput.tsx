import React, { useEffect, useRef } from 'react';

interface OtpCodeInputProps {
  digits: string[];
  onChange: (nextDigits: string[]) => void;
  disabled?: boolean;
  hasError?: boolean;
  shakeKey?: number;
  autoFocus?: boolean;
  ariaLabel?: string;
  onComplete?: (code: string) => void;
}

export const OtpCodeInput: React.FC<OtpCodeInputProps> = ({
  digits,
  onChange,
  disabled = false,
  hasError = false,
  shakeKey = 0,
  autoFocus = true,
  ariaLabel = '6-digit verification code',
  onComplete,
}) => {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const lastCompletedRef = useRef<string>('');

  useEffect(() => {
    if (autoFocus) {
      const t = window.setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 60);
      return () => window.clearTimeout(t);
    }
  }, [autoFocus]);

  // Reset completion guard whenever the user clears or modifies digits away from 6
  useEffect(() => {
    const joined = digits.join('');
    if (joined.length < 6) {
      lastCompletedRef.current = '';
    }
  }, [digits]);

  const emitChange = (next: string[], focusIndex?: number) => {
    onChange(next);
    if (focusIndex !== undefined && focusIndex >= 0 && focusIndex < 6) {
      inputRefs.current[focusIndex]?.focus();
    }
    const joined = next.join('');
    if (onComplete && /^\d{6}$/.test(joined) && lastCompletedRef.current !== joined) {
      lastCompletedRef.current = joined;
      onComplete(joined);
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D+/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      emitChange(next);
      return;
    }

    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6 && index + i < 6; i += 1) {
        next[index + i] = cleaned[i] || '';
      }
      const nextFocus = Math.min(5, index + cleaned.length);
      emitChange(next, nextFocus);
      return;
    }

    const next = [...digits];
    next[index] = cleaned[0];
    emitChange(next, index < 5 ? index + 1 : index);
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        emitChange(next);
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        emitChange(next, index - 1);
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D+/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < 6; i += 1) {
      next[i] = pasted[i] || '';
    }
    const focusIdx = Math.min(5, Math.max(0, pasted.length - 1));
    emitChange(next, focusIdx);
  };

  return (
    <div
      key={shakeKey}
      role="group"
      aria-label={ariaLabel}
      className={`flex items-center justify-center gap-2 sm:gap-2.5 ${
        shakeKey > 0 ? 'animate-otp-shake' : ''
      }`}
    >
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputRefs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          value={digit}
          disabled={disabled}
          aria-label={`Digit ${idx + 1}`}
          onChange={(e) => handleDigitChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.currentTarget.select()}
          className={`w-11 h-12 sm:w-[50px] sm:h-[52px] rounded-xl border text-center font-mono text-xl font-extrabold transition-all duration-150 focus:outline-hidden focus:scale-[1.05] disabled:opacity-60 ${
            digit ? 'animate-otp-pop' : ''
          } ${
            hasError
              ? 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B] focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20'
              : digit
              ? 'border-[#0D5C23] bg-[#E9F4EA]/65 text-[#111C15] focus:bg-[#E9F4EA] focus:ring-2 focus:ring-[#0D5C23]/20'
              : 'border-[#DCE6DC] bg-[#F5F8F4] text-[#111C15] focus:border-[#0D5C23] focus:bg-[#E9F4EA]/55 focus:ring-2 focus:ring-[#0D5C23]/20'
          }`}
        />
      ))}
    </div>
  );
};
