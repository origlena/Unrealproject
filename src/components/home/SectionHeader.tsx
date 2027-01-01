import React from 'react';
import { ArrowRight, type LucideIcon } from 'lucide-react';

interface SectionHeaderProps {
  icon?: LucideIcon;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  accentBar?: boolean;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  actionLabel,
  onAction,
  accentBar = true,
}) => {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-start gap-2.5 min-w-0">
        {accentBar && (
          <span
            aria-hidden="true"
            className="mt-1 w-1.5 h-5 rounded-full bg-[#2563EB] shrink-0"
          />
        )}
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-base sm:text-xl font-extrabold text-[#0F172A] tracking-[-0.025em] leading-snug text-balance">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-[#475569] leading-relaxed max-w-2xl">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center min-h-[44px] px-2 -mr-2 gap-1 text-xs font-bold text-[#2563EB] hover:text-[#1D4ED8] transition-colors cursor-pointer whitespace-nowrap shrink-0 rounded-lg"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.5} />
        </button>
      )}
    </div>
  );
};
