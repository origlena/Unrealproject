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
      className={`flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-2xl border border-[#E2E8E4] bg-white max-w-xl mx-auto my-6 shadow-[0_6px_22px_rgba(6,44,21,0.04)] ${className}`}
    >
      <div className="w-14 h-14 rounded-2xl bg-[#E8F5EC] border border-[#D4E8DA] flex items-center justify-center text-[#0B5D2A] mb-4">
        <Icon className="w-7 h-7" strokeWidth={1.8} />
      </div>
      <h3 className="text-lg sm:text-xl font-extrabold text-[#111814] mb-1.5 tracking-tight">
        {title}
      </h3>
      <p className="text-xs sm:text-sm text-[#5A655E] max-w-md leading-relaxed mb-6">
        {description}
      </p>
      {(actionText || secondaryActionText) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {actionText && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-[#0B5D2A] hover:bg-[#07421D] active:scale-[0.97] transition-all duration-150 shadow-xs cursor-pointer"
            >
              {actionText}
            </button>
          )}
          {secondaryActionText && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-[#111814] bg-[#F5F7F6] border border-[#E2E8E4] hover:border-[#0B5D2A]/40 hover:bg-[#E8F5EC]/50 active:scale-[0.97] transition-all duration-150 cursor-pointer"
            >
              {secondaryActionText}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
