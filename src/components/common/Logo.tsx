import React, { useState } from 'react';

interface LogoProps {
  variant?: 'full' | 'horizontal' | 'icon';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  inverted?: boolean;
  preferPng?: boolean;
  subtitle?: string;
  className?: string;
  onClick?: () => void;
}

const FallbackCubeSvg: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path d="M32 4L57 18.4L32 32.8L7 18.4L32 4Z" fill="#10B981" />
    <path d="M7 18.4L32 32.8V60L7 45.6V18.4Z" fill="#2563EB" />
    <path d="M57 18.4L32 32.8V60L57 45.6V18.4Z" fill="#1D4ED8" />
    <path
      d="M32 12V24.5M20.5 18.5L32 24.5L43.5 18.5"
      stroke="#EFF6FF"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="12" r="2.9" fill="#FFFFFF" />
    <circle cx="18.5" cy="36.5" r="2.4" fill="#EFF6FF" />
    <path
      d="M18.5 39V47L25.5 51"
      stroke="#EFF6FF"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity="0.9"
    />
    <circle cx="45.5" cy="36.5" r="2.5" fill="#C4F82A" />
    <path
      d="M45.5 39V47L38.5 51"
      stroke="#EFF6FF"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity="0.85"
    />
  </svg>
);

export const Logo: React.FC<LogoProps> = ({
  variant = 'horizontal',
  size = 'md',
  inverted = false,
  preferPng = true,
  subtitle,
  className = '',
  onClick,
}) => {
  // 0 = primary asset, 1 = secondary fallback, 2 = inline SVG fallback
  const [markStep, setMarkStep] = useState<number>(0);
  const [fullStep, setFullStep] = useState<number>(0);

  const iconSizes = {
    sm: 'h-7 w-7',
    md: 'h-8 w-8',
    lg: 'h-10 w-10',
    xl: 'h-12 w-12',
  };

  const fullHeights = {
    sm: 'h-14',
    md: 'h-16',
    lg: 'h-20 sm:h-24',
    xl: 'h-24 sm:h-28',
  };

  const wordmarkSizes = {
    sm: 'text-[17px]',
    md: 'text-[19px]',
    lg: 'text-[22px]',
    xl: 'text-[26px]',
  };

  const fullSrcs = preferPng
    ? ['/brand/logo-full.png', '/brand/logo-full.svg']
    : ['/brand/logo-full.svg', '/brand/logo-full.png'];
  const markSrcs = preferPng
    ? ['/brand/logo-mark.png', '/brand/logo-mark.svg']
    : ['/brand/logo-mark.svg', '/brand/logo-mark.png'];

  if (variant === 'full') {
    return (
      <div
        onClick={onClick}
        className={`inline-flex flex-col items-center justify-center select-none shrink-0 ${
          onClick ? 'cursor-pointer' : ''
        } ${inverted ? 'bg-white px-3.5 py-2.5 rounded-xl' : ''} ${className}`}
      >
        {fullStep < fullSrcs.length ? (
          <img
            src={fullSrcs[fullStep]}
            alt="CraftoLearn — DIY Electronics Kits | Learn · Build · Innovate"
            onError={() => setFullStep((s) => s + 1)}
            className={`${fullHeights[size]} w-auto object-contain`}
            decoding="async"
          />
        ) : (
          <div className="flex flex-col items-center text-center gap-1.5">
            <FallbackCubeSvg className={iconSizes[size]} />
            <span className={`${wordmarkSizes[size]} font-display font-extrabold tracking-tight leading-none`}>
              <span className="text-[#2563EB]">Crafto</span>
              <span className="text-[#10B981]">Learn</span>
            </span>
            <span className="text-[9px] font-bold tracking-[0.24em] uppercase text-[#334155]">
              LEARN · BUILD · INNOVATE
            </span>
          </div>
        )}
        {subtitle && (
          <span
            className={`mt-1 text-[10px] font-semibold tracking-[0.04em] ${
              inverted ? 'text-[#334155]' : 'text-[#334155]'
            }`}
          >
            {subtitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      className={`inline-flex items-center gap-2 group select-none whitespace-nowrap shrink-0 ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      <div
        className={`shrink-0 flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${
          inverted ? 'bg-white p-1.5 rounded-xl shadow-xs' : ''
        }`}
      >
        {markStep < markSrcs.length ? (
          <img
            src={markSrcs[markStep]}
            alt="CraftoLearn"
            onError={() => setMarkStep((s) => s + 1)}
            className={`${iconSizes[size]} object-contain`}
            decoding="async"
          />
        ) : (
          <FallbackCubeSvg className={iconSizes[size]} />
        )}
      </div>

      {variant === 'horizontal' && (
        <span className="inline-flex flex-col leading-none">
          <span className={`${wordmarkSizes[size]} font-display font-extrabold tracking-tight leading-none`}>
            <span className={inverted ? 'text-white' : 'text-[#2563EB]'}>Crafto</span>
            <span className={inverted ? 'text-[#C4F82A]' : 'text-[#10B981]'}>Learn</span>
          </span>
          {subtitle && (
            <span
              className={`mt-0.5 text-[9px] font-semibold tracking-[0.04em] leading-none ${
                inverted ? 'text-[#CBD5E1]' : 'text-[#334155]'
              }`}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </div>
  );
};
