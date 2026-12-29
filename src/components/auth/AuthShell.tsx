import React from 'react';
import { Award, CheckCircle2, Cpu, MessageCircle } from 'lucide-react';
import { Logo } from '../common/Logo';

interface AuthShellProps {
  navigate: (path: string) => void;
  title: string;
  subtitle: string;
  stepIndicator?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const TACTILE_PRIMARY_BTN =
  'w-full h-11 px-4 bg-[#0D5C23] hover:bg-[#0A4A1C] text-white rounded-xl text-sm font-bold border-b-[3px] border-[#073A15] active:translate-y-[2px] active:border-b-0 flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:active:translate-y-0 disabled:active:border-b-[3px] shadow-botanical';

export const AUTH_INPUT_BASE = (hasError?: boolean) =>
  `w-full h-11 rounded-xl border bg-[#F5F8F4] text-sm text-[#111C15] placeholder:text-[#8A998E] focus:outline-hidden focus:bg-white focus:ring-2 transition-all disabled:opacity-60 ${
    hasError
      ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/15'
      : 'border-[#DCE6DC] focus:border-[#0D5C23] focus:ring-[#0D5C23]/15'
  }`;

const PERKS = [
  { icon: MessageCircle, label: 'Instant WhatsApp Login' },
  { icon: Cpu, label: '5-Step Guided Kits' },
  { icon: Award, label: 'Verified Certificates' },
];

const SPARK_DOTS: Array<{ x: string; y: string; color: string; size: string; delay: string }> = [
  { x: '-38px', y: '-32px', color: '#A8F04B', size: 'w-2 h-2', delay: '0ms' },
  { x: '36px', y: '-34px', color: '#0D5C23', size: 'w-2 h-2', delay: '40ms' },
  { x: '-46px', y: '8px', color: '#4E9E18', size: 'w-1.5 h-1.5', delay: '60ms' },
  { x: '46px', y: '6px', color: '#A8F04B', size: 'w-2 h-2', delay: '30ms' },
  { x: '-22px', y: '38px', color: '#8EE23E', size: 'w-1.5 h-1.5', delay: '80ms' },
  { x: '24px', y: '36px', color: '#0D5C23', size: 'w-1.5 h-1.5', delay: '50ms' },
  { x: '0px', y: '-44px', color: '#4E9E18', size: 'w-1.5 h-1.5', delay: '20ms' },
];

export const AuthCelebration: React.FC<{ title: string; subtitle?: string }> = ({
  title,
  subtitle,
}) => (
  <div
    role="status"
    aria-live="polite"
    className="py-10 px-4 flex flex-col items-center justify-center text-center space-y-3 pointer-events-none select-none animate-fade-slide-in"
  >
    <div className="relative w-16 h-16 flex items-center justify-center">
      {SPARK_DOTS.map((dot, idx) => (
        <span
          key={idx}
          aria-hidden="true"
          className={`absolute rounded-full ${dot.size} animate-confetti-spark`}
          style={
            {
              backgroundColor: dot.color,
              animationDelay: dot.delay,
              '--spark-x': dot.x,
              '--spark-y': dot.y,
            } as React.CSSProperties
          }
        />
      ))}
      <div className="w-16 h-16 rounded-2xl bg-[#E3F4E0] border border-[#C6E6D0] text-[#0D5C23] flex items-center justify-center animate-check-scale">
        <CheckCircle2 className="w-8 h-8 stroke-[2.2]" />
      </div>
    </div>
    <h2 className="text-lg font-extrabold text-[#111C15] tracking-tight">{title}</h2>
    {subtitle && <p className="text-xs text-[#5B6B60] max-w-xs">{subtitle}</p>}
  </div>
);

export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barColor: string;
  textColor: string;
} {
  if (!password) {
    return { score: 0, label: '', barColor: 'bg-[#DCE6DC]', textColor: 'text-[#8A998E]' };
  }
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) {
    return { score: 1, label: 'Weak', barColor: 'bg-[#DC2626]', textColor: 'text-[#DC2626]' };
  }
  if (score === 2) {
    return { score: 2, label: 'Fair', barColor: 'bg-[#F59E0B]', textColor: 'text-[#B45309]' };
  }
  if (score === 3) {
    return { score: 3, label: 'Good', barColor: 'bg-[#4E9E18]', textColor: 'text-[#3B7A12]' };
  }
  return { score: 4, label: 'Strong', barColor: 'bg-[#0D5C23]', textColor: 'text-[#0D5C23]' };
}

export const PasswordStrengthMeter: React.FC<{ password: string }> = ({ password }) => {
  if (!password) return null;
  const info = evaluatePasswordStrength(password);

  return (
    <div className="pt-1 space-y-1" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((seg) => (
          <div
            key={seg}
            className={`h-1.5 rounded-full transition-colors duration-200 ${
              seg <= info.score ? info.barColor : 'bg-[#E1EAE1]'
            }`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-[#5B6B60]">Password strength</span>
        <span className={`font-bold ${info.textColor}`}>{info.label}</span>
      </div>
    </div>
  );
};

const PcbTraceSvg: React.FC = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 420 460"
    fill="none"
    preserveAspectRatio="xMidYMid slice"
    className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.14]"
  >
    <path d="M0 90H88L118 120H210" stroke="#A8F04B" strokeWidth="1.5" />
    <path d="M0 240H70L100 210H168L192 234H290" stroke="#A8F04B" strokeWidth="1.5" />
    <path d="M420 150H328L298 180H235" stroke="#A8F04B" strokeWidth="1.5" />
    <path d="M420 350H310L280 320H180L155 345H40" stroke="#A8F04B" strokeWidth="1.5" />
    <path d="M120 0V74L145 99" stroke="#A8F04B" strokeWidth="1.2" />
    <path d="M300 460V388L276 364" stroke="#A8F04B" strokeWidth="1.2" />
    <circle cx="210" cy="120" r="4.5" stroke="#A8F04B" strokeWidth="1.5" />
    <circle cx="290" cy="234" r="4.5" stroke="#A8F04B" strokeWidth="1.5" />
    <circle cx="235" cy="180" r="4" fill="#A8F04B" />
    <circle cx="40" cy="345" r="4.5" stroke="#A8F04B" strokeWidth="1.5" />
    <circle cx="145" cy="99" r="3.5" fill="#A8F04B" />
    <circle cx="276" cy="364" r="3.5" fill="#A8F04B" />
    <rect x="330" y="54" width="38" height="38" rx="6" stroke="#A8F04B" strokeWidth="1.2" />
    <rect x="36" y="392" width="44" height="28" rx="5" stroke="#A8F04B" strokeWidth="1.2" />
  </svg>
);

export const AuthShell: React.FC<AuthShellProps> = ({
  navigate,
  title,
  subtitle,
  stepIndicator,
  footer,
  children,
}) => {
  return (
    <div className="auth-dot-canvas min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-6 sm:py-10">
      <div className="w-full max-w-[960px] space-y-4">
        {/* Compact Mobile PCB Mini-Hero */}
        <div
          className="lg:hidden relative overflow-hidden rounded-2xl p-5 text-white shadow-botanical"
          style={{ background: 'linear-gradient(135deg, #0B1F13 0%, #123520 100%)' }}
        >
          <PcbTraceSvg />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-[#A8F04B]/18 blur-2xl"
          />
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="space-y-2 min-w-0">
              <div className="inline-block brightness-0 invert">
                <Logo variant="horizontal" size="sm" onClick={() => navigate('/')} />
              </div>
              <p className="text-[11px] font-semibold text-[#A8F04B] tracking-tight">
                CraftoLearn <span className="text-white/75 font-normal">by Origlena</span>
              </p>
              <p className="text-sm font-extrabold leading-snug text-white">
                Build Real Hardware. Earn Verified Certs.
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#A8F04B]/15 border border-[#A8F04B]/30 flex items-center justify-center shrink-0">
              <Cpu className="w-5 h-5 text-[#A8F04B]" />
            </div>
          </div>
        </div>

        {/* Desktop Split Frame / Mobile White Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl overflow-hidden bg-white border border-[#DCE6DC] shadow-botanical">
          {/* Desktop Left Dark PCB Brand Panel */}
          <aside
            className="hidden lg:flex lg:col-span-5 relative overflow-hidden flex-col justify-between p-9 text-white"
            style={{ background: 'linear-gradient(155deg, #0B1F13 0%, #123520 100%)' }}
          >
            <PcbTraceSvg />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-16 -right-16 w-56 h-56 rounded-full bg-[#A8F04B]/20 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -left-12 w-40 h-40 rounded-full bg-[#4E9E18]/20 blur-3xl"
            />

            <div className="relative z-10 flex flex-col items-start gap-2">
              <div className="inline-block brightness-0 invert">
                <Logo variant="full" size="md" onClick={() => navigate('/')} />
              </div>
              <span className="text-xs font-semibold text-white/75">
                by Origlena
              </span>
            </div>

            <div className="relative z-10 space-y-6 my-8">
              <h2 className="text-3xl font-extrabold leading-[1.15] tracking-tight text-white">
                Build Real Hardware.{' '}
                <span className="text-[#A8F04B]">Earn Verified Certs.</span>
              </h2>
              <p className="text-sm text-white/75 leading-relaxed">
                Unbox your electronics kit, follow the guided 5-step workbench, and earn a verifiable CraftoLearn certificate.
              </p>

              <ul className="space-y-3 pt-1">
                {PERKS.map((perk) => {
                  const Icon = perk.icon;
                  return (
                    <li
                      key={perk.label}
                      className="flex items-center gap-3 text-sm font-semibold text-white/95"
                    >
                      <span className="w-8 h-8 rounded-lg bg-[#A8F04B]/15 border border-[#A8F04B]/25 text-[#A8F04B] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </span>
                      <span>{perk.label}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="relative z-10 pt-4 border-t border-white/10 text-[11px] text-white/60">
              Need help? Write to{' '}
              <a
                href="mailto:craftolearn@gmail.com"
                className="text-[#A8F04B] font-semibold hover:underline"
              >
                craftolearn@gmail.com
              </a>
            </div>
          </aside>

          {/* Right Form Panel */}
          <main className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center bg-white">
            <div className="w-full max-w-[420px] mx-auto space-y-5">
              <div className="space-y-1.5">
                {stepIndicator && <div className="pb-1">{stepIndicator}</div>}
                <h1 className="text-2xl font-extrabold text-[#111C15] tracking-tight">{title}</h1>
                <p className="text-xs sm:text-[13px] text-[#5B6B60] leading-relaxed">{subtitle}</p>
              </div>

              {children}

              {footer && <div className="pt-2 text-center text-xs text-[#5B6B60]">{footer}</div>}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};
