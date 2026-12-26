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
  icon: Icon,
  eyebrow,
  title,
  subtitle,
  actionLabel,
  onAction,
  accentBar = false,
}) => {
  return (
    <div className="flex items-end justify-between gap-4">
      <div className="space-y-1 min-w-0">
        {!accentBar && eyebrow && (
          <div className="inline-flex items-center gap-2">
            {Icon && (
              <span className="w-6 h-6 rounded-lg bg-[#E8F5EC] text-[#0B5D2A] flex items-center justify-center shrink-0">
                <Icon className="w-3.5 h-3.5" />
              </span>
            )}
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#0B5D2A]">
              {eyebrow}
            </span>
          </div>
        )}
        <div className="flex items-center gap-2.5">
          {accentBar && (
            <span
              aria-hidden="true"
              className="w-1 h-6 sm:h-7 rounded-full bg-[#0B5D2A] shrink-0"
            />
          )}
          <h2 className="text-lg sm:text-2xl font-extrabold text-[#111814] tracking-tight leading-snug text-balance">
            {title}
          </h2>
        </div>
        {subtitle && (
          <p className={`text-xs sm:text-sm text-[#5A655E] leading-relaxed max-w-2xl ${accentBar ? 'pl-3.5' : ''}`}>
            {subtitle}
          </p>
        )}
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#0B5D2A] hover:text-[#07421D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
