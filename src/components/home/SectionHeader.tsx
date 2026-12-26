import React from 'react';
import { ArrowRight, type LucideIcon } from 'lucide-react';

interface SectionHeaderProps {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  icon: Icon,
  eyebrow,
  title,
  subtitle,
  actionLabel,
  onAction,
}) => {
  return (
    <div className="flex items-start sm:items-end justify-between gap-4">
      <div className="space-y-1.5 min-w-0">
        <div className="inline-flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" />
          </span>
          <span className="text-[11px] font-mono font-bold uppercase tracking-[0.12em] text-[#1D4ED8]">
            {eyebrow}
          </span>
        </div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight leading-snug text-balance">
          {title}
        </h2>
        <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed max-w-2xl">
          {subtitle}
        </p>
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#1D4ED8] hover:text-[#1E40AF] transition-colors cursor-pointer whitespace-nowrap shrink-0 mt-1 sm:mt-0"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
