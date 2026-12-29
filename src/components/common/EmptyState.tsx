import React from 'react';
import { LucideIcon, PackageOpen } from 'lucide-react';

interface EmptyStateProps {
  id?: string;
  icon?: LucideIcon;
  title: string;
  description: string;
  actionText?: string;
  onAction?: () => void;
  secondaryActionText?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  id = 'empty-state',
  icon: Icon = PackageOpen,
  title,
  description,
  actionText,
  onAction,
  secondaryActionText,
  onSecondaryAction,
  className = '',
}) => {
  return (
    <div
      id={id}
      className={`flex flex-col items-center justify-center p-8 sm:p-10 text-center rounded-xl border border-[#E5E7EB] bg-white max-w-xl mx-auto my-6 ${className}`}
    >
      <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] border border-[#DCE9E1] flex items-center justify-center text-[#2563EB] mb-3.5">
        <Icon className="w-6 h-6" strokeWidth={1.8} />
      </div>
      <h3 className="text-base sm:text-lg font-bold text-[#0F172A] mb-1 tracking-[-0.02em]">
        {title}
      </h3>
      <p className="text-xs sm:text-sm text-[#334155] max-w-md leading-relaxed mb-5">
        {description}
      </p>
      {(actionText || secondaryActionText) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {actionText && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-xs font-bold text-white bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.97] transition-all duration-150 cursor-pointer"
            >
              {actionText}
            </button>
          )}
          {secondaryActionText && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-xs font-bold text-[#0F172A] bg-[#F7F8FA] border border-[#E5E7EB] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF]/50 active:scale-[0.97] transition-all duration-150 cursor-pointer"
            >
              {secondaryActionText}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
