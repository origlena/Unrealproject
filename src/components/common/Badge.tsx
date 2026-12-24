import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'emerald' | 'amber' | 'blue' | 'stone' | 'rose' | 'indigo' | 'orange';
  size?: 'sm' | 'md';
  dot?: boolean;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'stone',
  size = 'md',
  dot = true,
  className = '',
}) => {
  const dotColors = {
    orange: 'bg-[#FF4D00]',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    blue: 'bg-sky-500',
    indigo: 'bg-[#111111]',
    rose: 'bg-rose-500',
    stone: 'bg-stone-400',
  };

  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 font-mono font-semibold tracking-tight',
    md: 'text-xs px-2.5 py-1 font-mono font-semibold tracking-tight',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg bg-[#F4F4F1] text-[#111111] border border-[#E4E4DF] whitespace-nowrap ${sizeStyles[size]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[variant]}`} />}
      {children}
    </span>
  );
};
