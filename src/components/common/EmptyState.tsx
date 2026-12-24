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
      className={`flex flex-col items-center justify-center p-12 text-center border border-ori-border border border-dashed border-ori-border bg-ori-bg/60 max-w-xl mx-auto my-8 ${className}`}
    >
      <div className="w-16 h-16 border border-ori-border bg-white shadow-sm border border-ori-border/80 flex items-center justify-center text-ori-muted mb-4">
        <Icon className="w-8 h-8 text-ori-accent" />
      </div>
      <h3 className="text-xl font-display font-bold text-ori-primary mb-2 tracking-tight">
        {title}
      </h3>
      <p className="text-sm text-ori-muted max-w-md leading-relaxed mb-6">
        {description}
      </p>
      {(actionText || secondaryActionText) && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {actionText && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center px-4 py-2.5 rounded-none text-sm font-bold text-white bg-ori-accent hover:bg-ori-accent-dark transition-colors shadow-sm cursor-pointer"
            >
              {actionText}
            </button>
          )}
          {secondaryActionText && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="inline-flex items-center px-4 py-2.5 rounded-none text-sm font-bold text-ori-muted bg-white border border-ori-primary hover:bg-ori-bg transition-colors cursor-pointer"
            >
              {secondaryActionText}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
