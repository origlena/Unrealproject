import React from 'react';

interface LogoProps {
  variant?: 'full' | 'horizontal' | 'icon';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  onClick?: () => void;
}

export const Logo: React.FC<LogoProps> = ({
  variant = 'horizontal',
  size = 'md',
  className = '',
  onClick,
}) => {
  const sizeClasses = {
    sm: 'scale-75 origin-left',
    md: 'scale-100',
    lg: 'scale-125 origin-left',
    xl: 'scale-150 origin-left',
  };

  const iconSizes = {
    sm: 30,
    md: 38,
    lg: 46,
    xl: 56,
  };

  const currentIconSize = iconSizes[size];

  return (
    <div
      onClick={onClick}
      className={`flex items-center gap-3 group select-none ${onClick ? 'cursor-pointer' : ''} ${sizeClasses[size]} ${className}`}
    >
      {/* CL Monogram Icon */}
      <svg
        width={currentIconSize}
        height={currentIconSize}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 transition-transform group-hover:scale-105"
      >
        <rect width="100" height="100" rx="18" fill="#FF4D00"/>
        <text x="50" y="68" fontFamily="Inter, system-ui, -apple-system, sans-serif" fontSize="50" fontWeight="800" textAnchor="middle" fill="white">CL</text>
      </svg>

      {/* Typography */}
      {(variant === 'full' || variant === 'horizontal') && (
        <div className="flex flex-col text-left">
          <div className="flex items-center">
            <span className="text-lg sm:text-xl font-display font-black tracking-tight text-[#111111] leading-none">
              Crafto
            </span>
            <span className="text-lg sm:text-xl font-display font-black tracking-tight text-[#FF4D00] leading-none">
              Learn
            </span>
          </div>

          {variant === 'full' && (
            <span className="hidden sm:block text-[9px] font-mono font-semibold uppercase tracking-[0.16em] text-[#666660] whitespace-nowrap mt-0.5">
              HARDWARE &bull; LABS
            </span>
          )}
        </div>
      )}
    </div>
  );
};
