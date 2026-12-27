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
}) => {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <div className="space-y-0.5 min-w-0">
        <h2 className="text-base sm:text-xl font-bold text-[#111613] tracking-[-0.02em] leading-snug text-balance">
          {title}
        </h2>
        {subtitle && (
          <p className="text-xs text-[#647068] leading-relaxed max-w-2xl">
            {subtitle}
          </p>
        )}
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5D2A] hover:text-[#07421D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
