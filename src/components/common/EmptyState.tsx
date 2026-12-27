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
      className={`flex flex-col items-center justify-center p-8 sm:p-10 text-center rounded-xl border border-[#E1EAE1] bg-white max-w-xl mx-auto my-6 ${className}`}
    >
      <div className="w-12 h-12 rounded-xl bg-[#EEF6EC] border border-[#DCE9E1] flex items-center justify-center text-[#0D5C23] mb-3.5">
        <Icon className="w-6 h-6" strokeWidth={1.8} />
      </div>
      <h3 className="text-base sm:text-lg font-bold text-[#111C15] mb-1 tracking-[-0.02em]">
        {title}
      </h3>
      <p className="text-xs sm:text-sm text-[#5B6B60] max-w-md leading-relaxed mb-5">
        {description}
      </p>
      {(actionText || secondaryActionText) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {actionText && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-xs font-bold text-white bg-[#0D5C23] hover:bg-[#084218] active:scale-[0.97] transition-all duration-150 cursor-pointer"
            >
              {actionText}
            </button>
          )}
          {secondaryActionText && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-xs font-bold text-[#111C15] bg-[#F7FAF6] border border-[#E1EAE1] hover:border-[#0D5C23]/40 hover:bg-[#EEF6EC]/50 active:scale-[0.97] transition-all duration-150 cursor-pointer"
            >
              {secondaryActionText}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
