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
            className="mt-1 w-1 h-5 rounded-full bg-[#0D5C23] shrink-0"
          />
        )}
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-base sm:text-xl font-bold text-[#111C15] tracking-[-0.02em] leading-snug text-balance">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-[#5B6B60] leading-relaxed max-w-2xl">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#0D5C23] hover:text-[#084218] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
