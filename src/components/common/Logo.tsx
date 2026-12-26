import React from 'react';

interface LogoProps {
  variant?: 'full' | 'horizontal' | 'icon';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  inverted?: boolean;
  className?: string;
  onClick?: () => void;
}

export const Logo: React.FC<LogoProps> = ({
  variant = 'horizontal',
  size = 'md',
  inverted = false,
  className = '',
  onClick,
}) => {
  const sizeClasses = {
    sm: 'scale-90 origin-left',
    md: 'scale-100',
    lg: 'scale-115 origin-left',
    xl: 'scale-135 origin-left',
  };

  const iconSizes = {
    sm: 28,
    md: 34,
    lg: 42,
    xl: 52,
  };

  const currentIconSize = iconSizes[size];

  return (
    <div
      onClick={onClick}
      className={`inline-flex items-center gap-2.5 group select-none whitespace-nowrap shrink-0 ${
        onClick ? 'cursor-pointer' : ''
      } ${sizeClasses[size]} ${className}`}
    >
      {/* CL Precision Monogram */}
      <svg
        width={currentIconSize}
        height={currentIconSize}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 transition-transform duration-200 group-hover:scale-105"
        aria-hidden="true"
      >
        <rect width="100" height="100" rx="20" fill="#EA580C" />
        <text
          x="50"
          y="67"
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
          fontSize="48"
          fontWeight="800"
          textAnchor="middle"
          fill="#FFFFFF"
        >
          CL
        </text>
      </svg>

      {(variant === 'full' || variant === 'horizontal') && (
        <div className="flex flex-col text-left leading-none">
          <div className="flex items-center">
            <span
              className={`text-lg sm:text-[19px] font-display font-extrabold tracking-tight leading-none ${
                inverted ? 'text-white' : 'text-[#0F172A]'
              }`}
            >
              Crafto
            </span>
            <span className="text-lg sm:text-[19px] font-display font-extrabold tracking-tight text-[#EA580C] leading-none">
              Learn
            </span>
          </div>

          {variant === 'full' && (
            <span
              className={`hidden sm:block text-[9px] font-mono font-semibold uppercase tracking-[0.16em] whitespace-nowrap mt-0.5 ${
                inverted ? 'text-slate-400' : 'text-[#64748B]'
              }`}
            >
              Precision STEM Labs
            </span>
          )}
        </div>
      )}
    </div>
  );
};
