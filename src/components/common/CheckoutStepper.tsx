import React from 'react';
import { Check } from 'lucide-react';

interface CheckoutStepperProps {
  currentStep: 1 | 2 | 3;
  className?: string;
}

const STEPS: Array<{ id: 1 | 2 | 3; label: string }> = [
  { id: 1, label: 'Address' },
  { id: 2, label: 'UPI Pay' },
  { id: 3, label: 'Confirmed' },
];

export const CheckoutStepper: React.FC<CheckoutStepperProps> = ({
  currentStep,
  className = '',
}) => {
  return (
    <nav
      aria-label="Checkout progress"
      className={`w-full max-w-md mx-auto ${className}`}
    >
      <ol className="flex items-center justify-between gap-2">
        {STEPS.map((step, index) => {
          const isCompleted = currentStep > step.id;
          const isActive = currentStep === step.id;
          const isLast = index === STEPS.length - 1;

          return (
            <li
              key={step.id}
              className={`flex items-center ${isLast ? 'shrink-0' : 'flex-1'}`}
              aria-current={isActive ? 'step' : undefined}
            >
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`w-6.5 h-6.5 rounded-full flex items-center justify-center text-[11px] font-bold transition-colors ${
                    isCompleted
                      ? 'bg-[#0D5C23] text-white'
                      : isActive
                      ? 'bg-[#0D5C23] text-white ring-4 ring-[#E3F4E0]'
                      : 'bg-white text-[#8A998E] border border-[#CBD8CC]'
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" strokeWidth={3} /> : step.id}
                </span>
                <span
                  className={`text-xs whitespace-nowrap ${
                    isCompleted || isActive
                      ? 'font-bold text-[#0D5C23]'
                      : 'font-medium text-[#8A998E]'
                  }`}
                >
                  {step.label}
                </span>
              </div>

              {!isLast && (
                <div
                  aria-hidden="true"
                  className={`h-[2px] flex-1 mx-2.5 rounded-full transition-colors ${
                    currentStep > step.id ? 'bg-[#0D5C23]' : 'bg-[#E1EAE1]'
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
