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
    orange: 'bg-[#4D9A1D]',
    emerald: 'bg-[#0B5D2A]',
    amber: 'bg-amber-500',
    blue: 'bg-[#1D4ED8]',
    indigo: 'bg-[#062C15]',
    rose: 'bg-[#DC2626]',
    stone: 'bg-[#8A948E]',
  };

  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 font-mono font-semibold tracking-tight',
    md: 'text-xs px-2.5 py-1 font-mono font-semibold tracking-tight',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg bg-[#E8F5EC] text-[#111814] border border-[#D4E8DA] whitespace-nowrap ${sizeStyles[size]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[variant]}`} />}
      {children}
    </span>
  );
};
