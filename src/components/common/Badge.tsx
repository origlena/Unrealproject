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
    emerald: 'bg-[#E2F7D6] text-[#15803D] border-[#C6EBB2]',
    orange: 'bg-[#8EE23E] text-[#0D3B18] border-[#78CD2B]',
    amber: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
    blue: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
    indigo: 'bg-[#EEF6EC] text-[#0D5C23] border-[#CBE3C7]',
    rose: 'bg-[#FDE6E6] text-[#C81E1E] border-[#F8C9C9]',
    stone: 'bg-[#EEF6EC] text-[#5B6B60] border-[#E1EAE1]',
  };

  const dotColors = {
    orange: 'bg-[#0D3B18]',
    emerald: 'bg-[#15803D]',
    amber: 'bg-[#B45309]',
    blue: 'bg-[#1D4ED8]',
    indigo: 'bg-[#0D5C23]',
    rose: 'bg-[#C81E1E]',
    stone: 'bg-[#5B6B60]',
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
