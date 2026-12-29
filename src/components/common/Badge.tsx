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
  const variantStyles = {
    emerald: 'bg-[#ECFDF5] text-[#065F46] border-[#C6EBB2]',
    orange: 'bg-[#C4F82A] text-[#0F172A] border-[#78CD2B]',
    amber: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
    blue: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
    indigo: 'bg-[#EFF6FF] text-[#2563EB] border-[#CBE3C7]',
    rose: 'bg-[#FEF2F2] text-[#DC2626] border-[#F8C9C9]',
    stone: 'bg-[#EFF6FF] text-[#334155] border-[#E5E7EB]',
  };

  const dotColors = {
    orange: 'bg-[#0F172A]',
    emerald: 'bg-[#065F46]',
    amber: 'bg-[#92400E]',
    blue: 'bg-[#1D4ED8]',
    indigo: 'bg-[#2563EB]',
    rose: 'bg-[#DC2626]',
    stone: 'bg-[#334155]',
  };

  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 font-semibold tracking-tight',
    md: 'text-xs px-2.5 py-1 font-semibold tracking-tight',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border whitespace-nowrap ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[variant]}`} />}
      {children}
    </span>
  );
};
