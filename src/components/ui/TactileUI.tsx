import React from 'react';
import { Minus, Plus } from 'lucide-react';

export type TactileButtonVariant = 'cobalt' | 'midnight' | 'lime' | 'ghost';

interface TactileButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: TactileButtonVariant;
  size?: 'sm' | 'md' | 'lg';
}

export const TactileButton: React.FC<TactileButtonProps> = ({
  variant = 'cobalt',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  const variantClass =
    variant === 'cobalt'
      ? 'btn-tactile-cobalt'
      : variant === 'midnight'
      ? 'btn-tactile-midnight'
      : variant === 'lime'
      ? 'btn-tactile-lime'
      : 'bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] border border-[#E5E7EB] transition-colors';

  const sizeClass =
    size === 'sm'
      ? 'h-8 px-3 text-xs rounded-xl gap-1.5'
      : size === 'lg'
      ? 'h-12 px-6 text-sm rounded-2xl gap-2'
      : 'h-10 px-4 text-xs sm:text-sm rounded-xl gap-1.5';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-bold tracking-tight cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap ${variantClass} ${sizeClass} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

interface MorphCartControlProps {
  quantity: number;
  inStock: boolean;
  onAdd: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onIncrement: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onDecrement: (e: React.MouseEvent<HTMLButtonElement>) => void;
  addLabel?: string;
  itemName?: string;
  compact?: boolean;
  disabled?: boolean;
}

export const MorphCartControl: React.FC<MorphCartControlProps> = ({
  quantity,
  inStock,
  onAdd,
  onIncrement,
  onDecrement,
  addLabel = 'Add',
  itemName,
  compact = false,
  disabled = false,
}) => {
  if (!inStock) {
    return (
      <span
        aria-label={itemName ? `${itemName} is sold out` : undefined}
        className={`w-full inline-flex items-center justify-center rounded-xl bg-[#F1F5F9] border border-[#E5E7EB] text-[#475569] font-semibold ${
          compact ? 'min-h-[40px] sm:min-h-[32px] text-[11px]' : 'min-h-[44px] sm:min-h-[38px] text-xs'
        }`}
      >
        Sold Out
      </span>
    );
  }

  if (quantity > 0) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full flex items-center justify-between rounded-xl bg-[#2563EB] text-white border-[1.5px] border-[#1E40AF] shadow-[0_2px_0_0_#1E40AF] overflow-hidden select-none ${
          compact ? 'min-h-[40px] sm:min-h-[32px]' : 'min-h-[44px] sm:min-h-[38px]'
        }`}
      >
        <button
          type="button"
          onClick={onDecrement}
          aria-label={itemName ? `Decrease quantity of ${itemName}` : 'Decrease quantity'}
          className="h-full min-w-[44px] sm:min-w-[36px] flex items-center justify-center hover:bg-[#1D4ED8] active:bg-[#1E40AF] transition-colors cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
        </button>
        <span
          aria-live="polite"
          className="font-mono font-extrabold text-xs tabular-nums animate-badge-pop"
        >
          {quantity}
        </span>
        <button
          type="button"
          onClick={onIncrement}
          disabled={disabled}
          aria-label={itemName ? `Increase quantity of ${itemName}` : 'Increase quantity'}
          className="h-full min-w-[44px] sm:min-w-[36px] flex items-center justify-center hover:bg-[#1D4ED8] active:bg-[#1E40AF] disabled:opacity-45 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onAdd}
      disabled={disabled}
      aria-label={itemName ? `${addLabel} ${itemName} to cart` : undefined}
      className={`w-full btn-tactile-midnight inline-flex items-center justify-center gap-1 rounded-xl font-extrabold tracking-tight cursor-pointer disabled:opacity-50 ${
        compact ? 'min-h-[40px] sm:min-h-[32px] text-[11px]' : 'min-h-[44px] sm:min-h-[38px] text-xs'
      }`}
    >
      <span>{addLabel}</span>
      <Plus className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
    </button>
  );
};

export interface SlidingTabItem {
  id: string;
  label: string;
  count?: number;
}

interface SlidingTabsProps {
  items: SlidingTabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}

export const SlidingTabs: React.FC<SlidingTabsProps> = ({
  items,
  activeId,
  onChange,
  className = '',
}) => {
  const activeIdx = Math.max(
    0,
    items.findIndex((item) => item.id === activeId)
  );
  const count = Math.max(1, items.length);

  return (
    <div
      role="tablist"
      className={`relative grid p-1 rounded-2xl bg-[#F1F5F9] border border-[#E5E7EB] ${className}`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      <div
        aria-hidden="true"
        className="absolute top-1 bottom-1 left-1 rounded-xl bg-[#2563EB] shadow-[0_2px_0_0_#1E40AF] transition-transform duration-200 ease-out"
        style={{
          width: `calc(${100 / count}% - ${8 / count}px)`,
          transform: `translateX(${activeIdx * 100}%)`,
        }}
      />
      {items.map((item) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            onClick={() => onChange(item.id)}
            className={`relative z-10 h-9 px-3 rounded-xl text-xs font-bold transition-colors duration-150 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              isActive ? 'text-white' : 'text-[#334155] hover:text-[#0F172A]'
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                  isActive ? 'bg-[#C4F82A] text-[#0F172A]' : 'bg-white text-[#475569]'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

interface ShimmerCardSkeletonProps {
  count?: number;
  className?: string;
}

export const ShimmerCardSkeleton: React.FC<ShimmerCardSkeletonProps> = ({
  count = 4,
  className = 'grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4',
}) => (
  <div className={className} aria-hidden="true">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden flex flex-col"
      >
        <div className="aspect-[4/3] skeleton-shimmer" />
        <div className="p-3 sm:p-4 space-y-2.5">
          <div className="h-3.5 w-4/5 rounded-md skeleton-shimmer" />
          <div className="h-3 w-1/2 rounded-md skeleton-shimmer" />
          <div className="h-9 w-full rounded-xl skeleton-shimmer mt-1" />
        </div>
      </div>
    ))}
  </div>
);

interface CircularCountdownRingProps {
  secondsLeft: number;
  totalSeconds: number;
  size?: number;
  strokeWidth?: number;
}

export const CircularCountdownRing: React.FC<CircularCountdownRingProps> = ({
  secondsLeft,
  totalSeconds,
  size = 44,
  strokeWidth = 4,
}) => {
  const safeTotal = Math.max(1, totalSeconds);
  const clamped = Math.max(0, Math.min(safeTotal, secondsLeft));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / safeTotal);
  const isUrgent = clamped <= 120;
  const strokeColor = isUrgent ? '#D97706' : '#2563EB';
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`Time remaining ${mins} minutes ${secs} seconds`}
    >
      <svg width={size} height={size} className="-rotate-90" viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={isUrgent ? '#FDE68A' : '#DBEAFE'}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset,stroke] duration-500 ease-linear"
        />
      </svg>
      <span
        className={`absolute text-[10px] font-mono font-bold tabular-nums leading-none ${
          isUrgent ? 'text-[#92400E]' : 'text-[#0F172A]'
        }`}
      >
        {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
      </span>
    </div>
  );
};

interface SuccessBurstProps {
  size?: 'md' | 'lg';
}

const SPARKS = [
  { x: '-36px', y: '-26px', color: '#C4F82A', delay: '60ms' },
  { x: '36px', y: '-28px', color: '#2563EB', delay: '90ms' },
  { x: '-42px', y: '8px', color: '#10B981', delay: '120ms' },
  { x: '42px', y: '10px', color: '#C4F82A', delay: '100ms' },
  { x: '-16px', y: '-38px', color: '#2563EB', delay: '140ms' },
  { x: '18px', y: '-36px', color: '#10B981', delay: '110ms' },
];

export const SuccessBurst: React.FC<SuccessBurstProps> = ({ size = 'lg' }) => {
  const dim = size === 'lg' ? 'w-16 h-16' : 'w-12 h-12';
  const iconDim = size === 'lg' ? 'w-8 h-8' : 'w-6 h-6';

  return (
    <div className="relative inline-flex items-center justify-center">
      {SPARKS.map((spark, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="pointer-events-none absolute w-2 h-2 rounded-full animate-confetti-spark"
          style={
            {
              backgroundColor: spark.color,
              animationDelay: spark.delay,
              '--spark-x': spark.x,
              '--spark-y': spark.y,
            } as React.CSSProperties
          }
        />
      ))}
      <div
        className={`${dim} rounded-2xl bg-[#10B981] border-2 border-[#059669] shadow-[0_4px_0_0_#047857] flex items-center justify-center animate-check-scale`}
      >
        <svg viewBox="0 0 24 24" className={`${iconDim} text-white`} fill="none">
          <path
            d="M5 12.5l4.2 4.2L19 7"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-check-draw"
          />
        </svg>
      </div>
    </div>
  );
};
