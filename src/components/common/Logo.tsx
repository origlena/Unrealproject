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
  const iconSizes = {
    sm: 30,
    md: 36,
    lg: 44,
    xl: 54,
  };

  const wordmarkSizes = {
    sm: 'text-[17px]',
    md: 'text-[19px]',
    lg: 'text-[22px]',
    xl: 'text-[26px]',
  };

  const currentIconSize = iconSizes[size];

  return (
    <div
      onClick={onClick}
      className={`inline-flex items-center gap-2.5 group select-none whitespace-nowrap shrink-0 ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      {/* Isometric Green Hexagon / Cube PCB Mark */}
      <svg
        width={currentIconSize}
        height={currentIconSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 transition-transform duration-200 group-hover:scale-105"
        aria-hidden="true"
      >
        {/* Top isometric face */}
        <path
          d="M32 6L55 19.25L32 32.5L9 19.25L32 6Z"
          fill={inverted ? '#4D9A1D' : '#4D9A1D'}
        />
        {/* Left isometric face */}
        <path
          d="M9 19.25L32 32.5V58L9 44.75V19.25Z"
          fill={inverted ? '#0E4D24' : '#0B5D2A'}
        />
        {/* Right isometric face */}
        <path
          d="M55 19.25L32 32.5V58L55 44.75V19.25Z"
          fill={inverted ? '#197538' : '#07421D'}
        />
        {/* Subtle PCB traces & via pads */}
        <path
          d="M32 14V25M22 19.5L32 25L42 19.5"
          stroke="#E8F5EC"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.9"
        />
        <circle cx="32" cy="14" r="2.6" fill="#FFFFFF" />
        <circle cx="20" cy="36" r="2.2" fill="#E8F5EC" opacity="0.85" />
        <path
          d="M20 38.5V46L26 49.5"
          stroke="#E8F5EC"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.7"
        />
        <circle cx="44" cy="37" r="2.2" fill="#4D9A1D" />
        <path
          d="M44 39.5V46L38 49.5"
          stroke="#E8F5EC"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.65"
        />
      </svg>

      {(variant === 'full' || variant === 'horizontal') && (
        <div className="flex flex-col text-left leading-none">
          <span
            className={`${wordmarkSizes[size]} font-display font-extrabold tracking-tight leading-none ${
              inverted ? 'text-white' : 'text-[#111814]'
            }`}
          >
            Crafto<span className={inverted ? 'text-[#86EFAC]' : 'text-[#0B5D2A]'}>Learn</span>
          </span>
          {variant === 'full' && (
            <span
              className={`text-[10px] font-medium tracking-[0.04em] whitespace-nowrap mt-0.5 ${
                inverted ? 'text-[#A7D3B5]' : 'text-[#5A655E]'
              }`}
            >
              By Origlena Labs
            </span>
          )}
        </div>
      )}
    </div>
  );
};
