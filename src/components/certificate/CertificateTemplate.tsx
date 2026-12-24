import React, { useState, useEffect, useId, useRef } from 'react';
import QRCode from 'qrcode';
import { Certificate, CertificateSettings, CertificateSignatory } from '../../types';
import { BRAND } from '../../config/brand';

export const CERTIFICATE_WIDTH = 1123;
export const CERTIFICATE_HEIGHT = 794;

interface CertificateTemplateProps {
  certificate: Certificate;
  verificationUrl?: string;
  className?: string;
  isPrintMode?: boolean;
  overrideSignatories?: CertificateSignatory[];
  signatories?: CertificateSignatory[];
  settings?: CertificateSettings;
  elementId?: string;
}

interface ScaledCertificatePreviewProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Responsive ResizeObserver frame that keeps the fixed 1123×794 A4 Landscape
 * certificate fully visible and crisp on any screen size with zero wrapping.
 * Print CSS resets the transform to render full-bleed A4 landscape.
 */
export const ScaledCertificatePreview: React.FC<ScaledCertificatePreviewProps> = ({
  children,
  className = '',
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number>(1);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const updateScale = (width: number) => {
      if (width <= 0) return;
      const next = Math.min(1, width / CERTIFICATE_WIDTH);
      setScale(next);
    };

    updateScale(el.getBoundingClientRect().width);

    if (typeof ResizeObserver === 'undefined') {
      const onResize = () => updateScale(el.getBoundingClientRect().width);
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) updateScale(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scaledWidth = Math.round(CERTIFICATE_WIDTH * scale);
  const scaledHeight = Math.round(CERTIFICATE_HEIGHT * scale);

  return (
    <div
      ref={hostRef}
      className={`certificate-preview-host ${className}`}
      style={{
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        overflow: 'hidden',
      }}
    >
      <div
        className="certificate-scale-outer"
        style={{
          width: `${scaledWidth}px`,
          height: `${scaledHeight}px`,
          position: 'relative',
          flexShrink: 0,
        }}
      >
        <div
          className="certificate-scale-inner"
          style={{
            width: `${CERTIFICATE_WIDTH}px`,
            height: `${CERTIFICATE_HEIGHT}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            willChange: 'transform',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};

function buildScallopedRosettePath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points: number
): string {
  const step = Math.PI / points;
  const coords: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * step - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    coords.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`);
  }
  coords.push('Z');
  return coords.join(' ');
}

function getRecipientFontSize(name: string): number {
  const len = name.trim().length;
  if (len <= 24) return 46;
  if (len <= 32) return 39;
  if (len <= 42) return 32;
  return 26;
}

function deriveTrackSubtitle(category?: string): string {
  const cleaned = (category || '').trim();
  if (!cleaned) {
    return 'In Practical Hardware Engineering, Embedded Systems & Applied Innovation';
  }
  return `In ${cleaned} Engineering, Hardware Prototyping & Systems Mastery`;
}

function deriveDescription(certificate: Certificate): string {
  const raw = (certificate.projectDescription || '').trim();
  if (raw.length > 0) {
    return raw.length > 165 ? `${raw.slice(0, 162).trim()}...` : raw;
  }
  return 'Successfully engineered, assembled, wired, programmed, and verified a working hardware build meeting all practical STEM lab evaluation benchmarks.';
}

function deriveSkills(certificate: Certificate): string[] {
  const explicit = (certificate.projectSkills || []).map((s) => s.trim()).filter(Boolean);
  if (explicit.length >= 2) {
    return explicit.slice(0, 6);
  }

  const fromComponents = (certificate.projectKitComponents || [])
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => `${c} Integration`);

  const defaults = [
    'Circuit Design & Schematic Wiring',
    'Microcontroller Firmware & Logic',
    'Sensor Integration & Calibration',
    'Hardware Debugging & Diagnostics',
    'Power Distribution & Safety Checks',
    'System Testing & Project Documentation',
  ];

  const merged = [...explicit, ...fromComponents, ...defaults];
  const unique: string[] = [];
  for (const item of merged) {
    if (!unique.some((u) => u.toLowerCase() === item.toLowerCase())) {
      unique.push(item);
    }
    if (unique.length >= 6) break;
  }
  return unique;
}

const CornerMedallion: React.FC<{
  position: 'tl' | 'tr' | 'bl' | 'br';
  goldGradId: string;
}> = ({ position, goldGradId }) => {
  const transforms: Record<'tl' | 'tr' | 'bl' | 'br', string> = {
    tl: '',
    tr: 'scale(-1, 1)',
    bl: 'scale(1, -1)',
    br: 'scale(-1, -1)',
  };
  const posStyle: React.CSSProperties = {
    position: 'absolute',
    width: '96px',
    height: '96px',
    pointerEvents: 'none',
    ...(position === 'tl' ? { top: '14px', left: '14px' } : {}),
    ...(position === 'tr' ? { top: '14px', right: '14px' } : {}),
    ...(position === 'bl' ? { bottom: '14px', left: '14px' } : {}),
    ...(position === 'br' ? { bottom: '14px', right: '14px' } : {}),
  };

  return (
    <svg
      width="96"
      height="96"
      viewBox="0 0 96 96"
      fill="none"
      style={posStyle}
      aria-hidden="true"
    >
      <g transform={position === 'tl' ? undefined : `translate(${position === 'tr' || position === 'br' ? 96 : 0}, ${position === 'bl' || position === 'br' ? 96 : 0}) ${transforms[position]}`}>
        {/* Outer corner bracket */}
        <path d="M4 86V12C4 7.58 7.58 4 12 4H86" stroke="#1D4ED8" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M12 72V18C12 14.69 14.69 12 18 12H72" stroke={`url(#${goldGradId})`} strokeWidth="1.6" strokeLinecap="round" />
        {/* PCB trace lines */}
        <path d="M22 60V34L34 22H60" stroke="#06B6D4" strokeWidth="1.2" opacity="0.85" />
        <path d="M30 50V38L38 30H50" stroke="#FF4D00" strokeWidth="1.2" opacity="0.8" />
        {/* Solder pads */}
        <circle cx="22" cy="60" r="3" fill="#FFFDF7" stroke="#06B6D4" strokeWidth="1.5" />
        <circle cx="60" cy="22" r="3" fill="#FFFDF7" stroke="#06B6D4" strokeWidth="1.5" />
        <circle cx="30" cy="50" r="2.5" fill="#FF4D00" />
        <circle cx="50" cy="30" r="2.5" fill="#FF4D00" />
        {/* Corner diamond medallion */}
        <circle cx="20" cy="20" r="10.5" fill="#0F172A" stroke={`url(#${goldGradId})`} strokeWidth="2" />
        <path d="M20 13L25 20L20 27L15 20Z" fill="#FF4D00" />
        <circle cx="20" cy="20" r="2.4" fill="#FEF3C7" />
        {/* Micro ticks */}
        <line x1="76" y1="8" x2="76" y2="14" stroke="#D97706" strokeWidth="1.2" />
        <line x1="8" y1="76" x2="14" y2="76" stroke="#D97706" strokeWidth="1.2" />
      </g>
    </svg>
  );
};

const SideCircuitWatermark: React.FC<{ side: 'left' | 'right' }> = ({ side }) => (
  <svg
    width="170"
    height="540"
    viewBox="0 0 170 540"
    fill="none"
    aria-hidden="true"
    style={{
      position: 'absolute',
      top: '125px',
      [side]: '34px',
      opacity: 0.06,
      pointerEvents: 'none',
      transform: side === 'right' ? 'scaleX(-1)' : undefined,
    }}
  >
    <g stroke="#1D4ED8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M0 36H48L72 60V124L44 152H14" />
      <path d="M0 78H34L54 98V176L88 210V290" />
      <path d="M18 220H56L76 240V320L46 350H0" />
      <path d="M0 390H52L84 422V486L56 514H12" />
      <path d="M24 446H46L66 466V528" />
    </g>
    <g stroke="#0F172A" strokeWidth="1.5" strokeLinecap="round">
      <path d="M88 290H126L146 310V370" />
      <path d="M72 60H116L134 78V130" />
      <path d="M60 198H102L118 182" />
      <path d="M52 368H104L122 386" />
      {/* IC Chip outline */}
      <rect x="26" y="250" width="44" height="44" rx="5" fill="#1D4ED8" fillOpacity="0.18" />
      <line x1="16" y1="262" x2="26" y2="262" />
      <line x1="16" y1="272" x2="26" y2="272" />
      <line x1="16" y1="282" x2="26" y2="282" />
      <line x1="70" y1="262" x2="80" y2="262" />
      <line x1="70" y1="272" x2="80" y2="272" />
      <line x1="70" y1="282" x2="80" y2="282" />
      <line x1="38" y1="240" x2="38" y2="250" />
      <line x1="48" y1="240" x2="48" y2="250" />
      <line x1="58" y1="240" x2="58" y2="250" />
      <line x1="38" y1="294" x2="38" y2="304" />
      <line x1="48" y1="294" x2="48" y2="304" />
      <line x1="58" y1="294" x2="58" y2="304" />
    </g>
    <g fill="#06B6D4">
      <circle cx="14" cy="152" r="5" />
      <circle cx="88" cy="290" r="6" />
      <circle cx="146" cy="370" r="5" />
      <circle cx="134" cy="130" r="5" />
      <circle cx="118" cy="182" r="4.5" />
      <circle cx="122" cy="386" r="4.5" />
      <circle cx="12" cy="514" r="5" />
      <circle cx="66" cy="528" r="5" />
    </g>
    <g fill="#FF4D00">
      <circle cx="48" cy="36" r="4" />
      <circle cx="34" cy="78" r="4" />
      <circle cx="56" cy="220" r="4.5" />
      <circle cx="52" cy="390" r="4.5" />
      <circle cx="126" cy="290" r="4" />
    </g>
  </svg>
);

const HandwrittenSignatureSvg: React.FC<{ variant: 'mentor' | 'director' }> = ({ variant }) =>
  variant === 'mentor' ? (
    <svg width="150" height="36" viewBox="0 0 150 36" fill="none" aria-hidden="true">
      <path
        d="M8 27C14 14 23 5 27 8C30 11 20 26 24 26C28 26 36 16 40 16C43 16 40 24 44 24C49 24 56 12 60 12C64 12 58 26 63 25C68 24 76 15 80 18C83 20 79 25 84 24C91 22 100 10 106 14C110 17 104 25 110 24C118 22 128 19 142 18"
        stroke="#0F172A"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 30C46 27 88 26 132 25"
        stroke="#1D4ED8"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  ) : (
    <svg width="150" height="36" viewBox="0 0 150 36" fill="none" aria-hidden="true">
      <path
        d="M10 25C16 11 24 6 26 10C28 16 16 30 22 28C30 25 36 11 41 11C45 11 39 24 46 24C52 24 58 14 63 14C67 14 64 23 70 23C76 23 82 9 87 10C91 11 86 24 93 23C99 22 106 16 112 18C117 19 124 21 140 15"
        stroke="#0F172A"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M32 30C62 28 96 26 138 23"
        stroke="#FF4D00"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.75"
      />
    </svg>
  );

/**
 * Vibrant, colorful, prestigious A4 Landscape (1123×794) Course Completion Certificate.
 * Built 100% with inline SVG artwork and explicit Hex/RGBA styles so html2canvas PDF export
 * and @media print match the screen output 1:1 with zero Tailwind v4 oklch() issues.
 */
export const CertificateTemplate: React.FC<CertificateTemplateProps> = ({
  certificate,
  verificationUrl,
  className = '',
  overrideSignatories,
  signatories,
  settings,
  elementId,
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const borderGradId = `cl-border-${reactId}`;
  const goldGradId = `cl-gold-${reactId}`;
  const sealRadialId = `cl-seal-rad-${reactId}`;
  const sealInnerId = `cl-seal-in-${reactId}`;
  const topArcId = `cl-arc-top-${reactId}`;
  const botArcId = `cl-arc-bot-${reactId}`;
  const flourishLeftId = `cl-fl-l-${reactId}`;
  const flourishRightId = `cl-fl-r-${reactId}`;

  const rosettePath = buildScallopedRosettePath(68, 60, 52, 46, 28);

  const formattedDate = certificate.issuedAt
    ? new Date(certificate.issuedAt).toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

  const baseOrigin =
    BRAND.siteUrl || (typeof window !== 'undefined' ? window.location.origin : 'https://craftolearn.com');
  const displayHost = baseOrigin.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const fullVerificationUrl =
    verificationUrl || `${baseOrigin}/verify-certificate/${certificate.certificateId}`;

  useEffect(() => {
    let active = true;
    if (!fullVerificationUrl) return;
    QRCode.toDataURL(fullVerificationUrl, {
      margin: 1,
      width: 240,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => console.error('Error generating QR code:', err));
    return () => {
      active = false;
    };
  }, [fullVerificationUrl]);

  const defaultSignatories: CertificateSignatory[] = [
    {
      id: 'signatory_1',
      name: 'P. Sengupta',
      designation: 'Lead Hardware Mentor',
      organization: `${BRAND.name} STEM Labs`,
      signatureUrl: '',
      enabled: true,
    },
    {
      id: 'signatory_2',
      name: 'Dr. A. Sharma',
      designation: 'Academic Director',
      organization: 'Technical Evaluation Board',
      signatureUrl: '',
      enabled: true,
    },
  ];

  const settingsSignatories = settings
    ? [settings.signatory1, settings.signatory2].filter(Boolean)
    : undefined;

  const rawSignatories: CertificateSignatory[] =
    overrideSignatories && overrideSignatories.length > 0
      ? overrideSignatories
      : signatories && signatories.length > 0
      ? signatories
      : settingsSignatories && settingsSignatories.length > 0
      ? settingsSignatories
      : certificate.signatoriesSnapshot && certificate.signatoriesSnapshot.length > 0
      ? certificate.signatoriesSnapshot
      : defaultSignatories;

  const activeSignatories = rawSignatories.filter((s) => s && s.enabled && s.name.trim().length > 0);
  const sigLeft = activeSignatories[0] || defaultSignatories[0];
  const sigRight = activeSignatories[1] || defaultSignatories[1];

  const studentName = (certificate.studentNameSnapshot || 'Student Maker').trim();
  const recipientFontSize = getRecipientFontSize(studentName);
  const projectName = (certificate.projectNameSnapshot || 'STEM Hardware Engineering Project').trim();
  const trackSubtitle = deriveTrackSubtitle(certificate.projectCategory);
  const projectSummary = deriveDescription(certificate);
  const skills = deriveSkills(certificate);
  const isRevoked = certificate.status === 'revoked';

  const difficultyLabel = (certificate.projectDifficulty || 'Intermediate').trim();
  const durationLabel = (certificate.hoursEstimate || 'Hands-on Lab Verified').trim();
  const categoryLabel = (certificate.projectCategory || 'STEM & Embedded').trim();

  const resolvedId = elementId || 'certificate-canvas';

  return (
    <div
      id={resolvedId}
      data-certificate-id={certificate.certificateId}
      className={`certificate-container ${className}`}
      style={{
        position: 'relative',
        width: `${CERTIFICATE_WIDTH}px`,
        height: `${CERTIFICATE_HEIGHT}px`,
        overflow: 'hidden',
        backgroundColor: '#FFFDF7',
        backgroundImage:
          'radial-gradient(ellipse 85% 65% at 50% 42%, #FFFFFF 0%, #FFFDF7 52%, #FDF5E6 100%)',
        color: '#0F172A',
        fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
        boxSizing: 'border-box',
        boxShadow: '0 24px 60px rgba(15, 23, 42, 0.16), 0 4px 14px rgba(15, 23, 42, 0.08)',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      {/* Shared SVG Security Frame, Multi-color Gradient Border & Definitions */}
      <svg
        width={CERTIFICATE_WIDTH}
        height={CERTIFICATE_HEIGHT}
        viewBox={`0 0 ${CERTIFICATE_WIDTH} ${CERTIFICATE_HEIGHT}`}
        fill="none"
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          width: `${CERTIFICATE_WIDTH}px`,
          height: `${CERTIFICATE_HEIGHT}px`,
          pointerEvents: 'none',
        }}
      >
        <defs>
          <linearGradient id={borderGradId} x1="0" y1="0" x2={CERTIFICATE_WIDTH} y2={CERTIFICATE_HEIGHT} gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="32%" stopColor="#06B6D4" />
            <stop offset="68%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#FF4D00" />
          </linearGradient>
          <linearGradient id={goldGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#B45309" />
            <stop offset="38%" stopColor="#FBBF24" />
            <stop offset="65%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>

        {/* Subtle outer navy pin border */}
        <rect x="4" y="4" width="1115" height="786" rx="8" stroke="#0F172A" strokeWidth="1.5" opacity="0.88" />
        {/* Main multi-color gradient security frame */}
        <rect x="11" y="11" width="1101" height="772" rx="6" stroke={`url(#${borderGradId})`} strokeWidth="5.5" />
        {/* Inner metallic gold double-hairline frame */}
        <rect x="22" y="22" width="1079" height="750" rx="4" stroke={`url(#${goldGradId})`} strokeWidth="1.5" />
        <rect x="28" y="28" width="1067" height="738" rx="3" stroke="rgba(15, 23, 42, 0.22)" strokeWidth="0.9" strokeDasharray="5 3" />

        {/* Subtle guilloche wave accent along top & bottom inner rails */}
        <path
          d="M130 22 Q160 15 190 22 T250 22 T310 22 T370 22 T430 22 T490 22 T550 22 T610 22 T670 22 T730 22 T790 22 T850 22 T910 22 T970 22"
          stroke="#1D4ED8"
          strokeWidth="0.7"
          opacity="0.22"
          fill="none"
        />
        <path
          d="M130 772 Q160 779 190 772 T250 772 T310 772 T370 772 T430 772 T490 772 T550 772 T610 772 T670 772 T730 772 T790 772 T850 772 T910 772 T970 772"
          stroke="#FF4D00"
          strokeWidth="0.7"
          opacity="0.22"
          fill="none"
        />

        {/* Delicate top & bottom center diamonds on inner rail */}
        <path d="M561.5 16L567 22L561.5 28L556 22Z" fill="#FF4D00" />
        <path d="M561.5 766L567 772L561.5 778L556 772Z" fill="#1D4ED8" />
      </svg>

      {/* 4 Colorful SVG Corner Medallions */}
      <CornerMedallion position="tl" goldGradId={goldGradId} />
      <CornerMedallion position="tr" goldGradId={goldGradId} />
      <CornerMedallion position="bl" goldGradId={goldGradId} />
      <CornerMedallion position="br" goldGradId={goldGradId} />

      {/* Subtle PCB Circuit-Board Watermarks strictly in outer left & right margins */}
      <SideCircuitWatermark side="left" />
      <SideCircuitWatermark side="right" />

      {/* Main Content Layout (Safe area inside security frame) */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          height: '100%',
          padding: '44px 72px 32px 72px',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          alignItems: 'center',
          textAlign: 'center',
        }}
      >
        {/* 1. TOP HEADER & BRAND CREST */}
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px' }}>
          {/* Circular Gold/Cobalt Gear+Atom Crest with Orange Wings */}
          <svg width="112" height="36" viewBox="0 0 112 36" fill="none" aria-hidden="true">
            {/* Left orange wing */}
            <path d="M36 18H6L14 12H38" fill="#FF4D00" opacity="0.92" />
            <path d="M38 22H14L20 26H39" fill="#FBBF24" opacity="0.9" />
            {/* Right orange wing */}
            <path d="M76 18H106L98 12H74" fill="#FF4D00" opacity="0.92" />
            <path d="M74 22H98L92 26H73" fill="#FBBF24" opacity="0.9" />
            {/* Center crest circle */}
            <circle cx="56" cy="18" r="16" fill="#0F172A" stroke="#FBBF24" strokeWidth="2.2" />
            <circle cx="56" cy="18" r="12.5" stroke="#06B6D4" strokeWidth="0.9" strokeDasharray="2.2 2" />
            {/* Minimal atom orbits */}
            <ellipse cx="56" cy="18" rx="9" ry="3.8" transform="rotate(-30 56 18)" stroke="#FDE68A" strokeWidth="1.2" />
            <ellipse cx="56" cy="18" rx="9" ry="3.8" transform="rotate(30 56 18)" stroke="#06B6D4" strokeWidth="1.2" />
            <circle cx="56" cy="18" r="2.6" fill="#FF4D00" />
          </svg>

          {/* Brand Wordmark flanked by gradient lines */}
          <div style={{ width: '100%', maxWidth: '820px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
            <div
              style={{
                flex: 1,
                height: '1.5px',
                backgroundImage: 'linear-gradient(90deg, rgba(29,78,216,0) 0%, #1D4ED8 60%, #06B6D4 100%)',
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              <div
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '6px',
                  backgroundColor: '#FF4D00',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '12px',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  lineHeight: 1,
                  boxShadow: '0 2px 6px rgba(255, 77, 0, 0.28)',
                }}
              >
                CL
              </div>
              <span
                style={{
                  fontFamily: "'Cinzel', Georgia, serif",
                  fontSize: '18px',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  color: '#0F172A',
                  lineHeight: 1,
                }}
              >
                {BRAND.name}
              </span>
              <span style={{ color: '#D97706', fontSize: '12px', fontWeight: 700, lineHeight: 1 }}>|</span>
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 700,
                  letterSpacing: '0.22em',
                  color: '#475569',
                  textTransform: 'uppercase',
                  lineHeight: 1,
                }}
              >
                BUILD. LEARN. INVENT.
              </span>
            </div>
            <div
              style={{
                flex: 1,
                height: '1.5px',
                backgroundImage: 'linear-gradient(90deg, #FBBF24 0%, #FF4D00 40%, rgba(255,77,0,0) 100%)',
              }}
            />
          </div>

          {/* Micro-label */}
          <div
            style={{
              marginTop: '2px',
              padding: '3px 14px',
              borderRadius: '999px',
              backgroundColor: '#EFF6FF',
              border: '1px solid #BFDBFE',
              fontSize: '9px',
              fontWeight: 800,
              letterSpacing: '0.26em',
              color: '#1D4ED8',
              textTransform: 'uppercase',
              lineHeight: 1.2,
            }}
          >
            OFFICIAL COURSE COMPLETION CREDENTIAL
          </div>
        </div>

        {/* 2. MAIN TITLE BLOCK */}
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
          <h1
            style={{
              margin: 0,
              fontFamily: "'Cinzel', Georgia, serif",
              fontSize: '33px',
              fontWeight: 800,
              letterSpacing: '0.09em',
              color: '#0F172A',
              textTransform: 'uppercase',
              lineHeight: 1.12,
            }}
          >
            Certificate of Course Completion
          </h1>

          {/* Multi-color horizontal accent divider bar */}
          <div
            style={{
              width: '320px',
              height: '4px',
              borderRadius: '999px',
              backgroundImage: 'linear-gradient(90deg, #1D4ED8 0%, #06B6D4 35%, #FBBF24 70%, #FF4D00 100%)',
            }}
          />

          <p
            style={{
              margin: 0,
              fontSize: '12px',
              fontStyle: 'italic',
              fontWeight: 500,
              color: '#475569',
              letterSpacing: '0.02em',
              lineHeight: 1.3,
            }}
          >
            {trackSubtitle}
          </p>
        </div>

        {/* 3. RECIPIENT SECTION */}
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
          <p
            style={{
              margin: 0,
              fontFamily: "'Playfair Display', Georgia, serif",
              fontStyle: 'italic',
              fontSize: '15px',
              fontWeight: 600,
              color: '#475569',
              lineHeight: 1.25,
            }}
          >
            This certificate is proudly awarded to
          </p>

          <h2
            style={{
              margin: '2px 0 0 0',
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: `${recipientFontSize}px`,
              fontWeight: 800,
              color: '#0F172A',
              letterSpacing: '0.015em',
              lineHeight: 1.08,
              maxWidth: '900px',
              wordBreak: 'break-word',
            }}
          >
            {studentName}
          </h2>

          {/* Ornamental Gold & Orange SVG Flourish Underline */}
          <svg width="460" height="14" viewBox="0 0 460 14" fill="none" aria-hidden="true" style={{ marginTop: '2px' }}>
            <defs>
              <linearGradient id={flourishLeftId} x1="0" y1="0" x2="215" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="rgba(217,119,6,0)" />
                <stop offset="55%" stopColor="#D97706" />
                <stop offset="100%" stopColor="#FF4D00" />
              </linearGradient>
              <linearGradient id={flourishRightId} x1="245" y1="0" x2="460" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FF4D00" />
                <stop offset="45%" stopColor="#D97706" />
                <stop offset="100%" stopColor="rgba(217,119,6,0)" />
              </linearGradient>
            </defs>
            <path d="M12 7H214" stroke={`url(#${flourishLeftId})`} strokeWidth="2" strokeLinecap="round" />
            <path d="M246 7H448" stroke={`url(#${flourishRightId})`} strokeWidth="2" strokeLinecap="round" />
            <path d="M230 1.5L236.5 7L230 12.5L223.5 7Z" fill="#FF4D00" stroke="#FBBF24" strokeWidth="1" />
            <circle cx="215" cy="7" r="2.2" fill="#D97706" />
            <circle cx="245" cy="7" r="2.2" fill="#D97706" />
          </svg>

          <p
            style={{
              margin: '2px 0 0 0',
              fontSize: '12px',
              fontWeight: 500,
              color: '#334155',
              maxWidth: '760px',
              lineHeight: 1.4,
            }}
          >
            for demonstrating verified technical mastery, completing all hands-on hardware builds,
            circuit validation benchmarks, and practical assessment requirements for
          </p>
        </div>

        {/* 4. COURSE & PROJECT HIGHLIGHT PLAQUE */}
        <div
          style={{
            width: '100%',
            maxWidth: '860px',
            padding: '2px',
            borderRadius: '10px',
            backgroundImage: 'linear-gradient(90deg, #FF4D00 0%, #FBBF24 38%, #06B6D4 72%, #1D4ED8 100%)',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              position: 'relative',
              backgroundColor: '#FFF8EE',
              borderRadius: '8px',
              padding: '11px 28px 10px 28px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '5px',
              boxSizing: 'border-box',
            }}
          >
            {/* Tiny corner ticks inside plaque */}
            <span style={{ position: 'absolute', top: '6px', left: '8px', width: '8px', height: '8px', borderTop: '1.5px solid #FF4D00', borderLeft: '1.5px solid #FF4D00' }} />
            <span style={{ position: 'absolute', top: '6px', right: '8px', width: '8px', height: '8px', borderTop: '1.5px solid #1D4ED8', borderRight: '1.5px solid #1D4ED8' }} />
            <span style={{ position: 'absolute', bottom: '6px', left: '8px', width: '8px', height: '8px', borderBottom: '1.5px solid #FBBF24', borderLeft: '1.5px solid #FBBF24' }} />
            <span style={{ position: 'absolute', bottom: '6px', right: '8px', width: '8px', height: '8px', borderBottom: '1.5px solid #06B6D4', borderRight: '1.5px solid #06B6D4' }} />

            <h3
              style={{
                margin: 0,
                fontSize: '18.5px',
                fontWeight: 800,
                color: '#0F172A',
                textTransform: 'uppercase',
                letterSpacing: '0.045em',
                lineHeight: 1.2,
              }}
            >
              {projectName}
            </h3>

            <p
              style={{
                margin: 0,
                fontSize: '11px',
                fontWeight: 500,
                color: '#475569',
                maxWidth: '760px',
                lineHeight: 1.35,
              }}
            >
              {projectSummary}
            </p>

            {/* Compact inline Difficulty / Category / Duration badges */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '2px', flexWrap: 'wrap' }}>
              {[
                { label: categoryLabel, dot: '#1D4ED8' },
                { label: `Level: ${difficultyLabel}`, dot: '#FF4D00' },
                { label: durationLabel, dot: '#059669' },
              ].map((badge) => (
                <span
                  key={badge.label}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '2px 9px',
                    borderRadius: '999px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    fontSize: '9.5px',
                    fontWeight: 700,
                    fontFamily: "'JetBrains Mono', monospace",
                    color: '#0F172A',
                    letterSpacing: '0.03em',
                    lineHeight: 1.3,
                  }}
                >
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '999px',
                      backgroundColor: badge.dot,
                      display: 'inline-block',
                      flexShrink: 0,
                    }}
                  />
                  {badge.label}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* 5. VERIFIED SKILLS / MODULES COMPLETED PANEL */}
        <div
          style={{
            width: '100%',
            maxWidth: '860px',
            backgroundColor: 'rgba(255, 255, 255, 0.88)',
            border: '1px solid #E2E8F0',
            borderRadius: '8px',
            overflow: 'hidden',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              height: '3px',
              width: '100%',
              backgroundImage: 'linear-gradient(90deg, #1D4ED8 0%, #06B6D4 35%, #FBBF24 70%, #FF4D00 100%)',
            }}
          />
          <div style={{ padding: '8px 22px 10px 22px' }}>
            <div
              style={{
                fontSize: '9.5px',
                fontWeight: 800,
                letterSpacing: '0.2em',
                color: '#0F172A',
                textTransform: 'uppercase',
                marginBottom: '6px',
              }}
            >
              Verified Skills &amp; Course Competencies
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                columnGap: '28px',
                rowGap: '5px',
                textAlign: 'left',
              }}
            >
              {skills.map((skill, idx) => {
                const color = idx % 2 === 0 ? '#FF4D00' : '#1D4ED8';
                return (
                  <div
                    key={`${skill}-${idx}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      minWidth: 0,
                    }}
                  >
                    <svg width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
                      <path d="M5 0.5L9.5 5L5 9.5L0.5 5Z" fill={color} />
                    </svg>
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        color: '#1E293B',
                        lineHeight: 1.25,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {skill}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 6. BOTTOM 5-PART CREDENTIAL & AUTHENTICATION FOOTER */}
        <div
          style={{
            width: '100%',
            display: 'grid',
            gridTemplateColumns: '192px 1fr 136px 1fr 158px',
            alignItems: 'end',
            gap: '14px',
            paddingTop: '4px',
          }}
        >
          {/* Left: Credential Metadata Card */}
          <div
            style={{
              backgroundColor: '#F8FAFC',
              border: '1px solid #CBD5E1',
              borderTop: '2.5px solid #0F172A',
              borderRadius: '6px',
              padding: '9px 11px',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              boxSizing: 'border-box',
              fontFamily: "'JetBrains Mono', monospace",
            }}
          >
            <div>
              <div style={{ fontSize: '7.5px', fontWeight: 700, color: '#64748B', letterSpacing: '0.12em' }}>
                CERTIFICATE ID
              </div>
              <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#0F172A', marginTop: '1px', wordBreak: 'break-all' }}>
                {certificate.certificateId}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '7.5px', fontWeight: 700, color: '#64748B', letterSpacing: '0.12em' }}>
                COMPLETED ON
              </div>
              <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#0F172A', marginTop: '1px' }}>
                {formattedDate}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '7.5px', fontWeight: 700, color: '#64748B', letterSpacing: '0.12em' }}>
                STATUS
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '1px' }}>
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '999px',
                    backgroundColor: isRevoked ? '#DC2626' : '#059669',
                    display: 'inline-block',
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    fontSize: '9.5px',
                    fontWeight: 800,
                    color: isRevoked ? '#991B1B' : '#065F46',
                    letterSpacing: '0.06em',
                  }}
                >
                  {isRevoked ? 'REVOKED' : 'VERIFIED'}
                </span>
              </div>
            </div>
          </div>

          {/* Signature 1: Lead Mentor */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingBottom: '2px' }}>
            <div style={{ height: '38px', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', marginBottom: '2px' }}>
              {sigLeft.signatureUrl ? (
                <img
                  src={sigLeft.signatureUrl}
                  alt={sigLeft.name}
                  crossOrigin={sigLeft.signatureUrl.startsWith('http') ? 'anonymous' : undefined}
                  style={{ maxHeight: '36px', maxWidth: '150px', objectFit: 'contain' }}
                />
              ) : (
                <HandwrittenSignatureSvg variant="mentor" />
              )}
            </div>
            <div style={{ width: '100%', maxWidth: '175px', height: '1.5px', backgroundColor: '#0F172A', opacity: 0.72 }} />
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A', marginTop: '5px', lineHeight: 1.15 }}>
              {sigLeft.name}
            </div>
            <div style={{ fontSize: '9px', fontWeight: 700, color: '#1D4ED8', letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: '1px', lineHeight: 1.2 }}>
              {sigLeft.designation}
            </div>
            {sigLeft.organization && (
              <div style={{ fontSize: '8.5px', fontWeight: 500, color: '#64748B', marginTop: '1px', lineHeight: 1.15 }}>
                {sigLeft.organization}
              </div>
            )}
          </div>

          {/* Center: Embossed Metallic Foil Rosette Seal with Crossed Ribbons */}
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', marginBottom: '-6px' }}>
            <svg width="136" height="142" viewBox="0 0 136 142" fill="none" aria-hidden="true">
              <defs>
                <radialGradient id={sealRadialId} cx="42%" cy="35%" r="65%">
                  <stop offset="0%" stopColor="#FEF3C7" />
                  <stop offset="42%" stopColor="#FBBF24" />
                  <stop offset="78%" stopColor="#D97706" />
                  <stop offset="100%" stopColor="#92400E" />
                </radialGradient>
                <radialGradient id={sealInnerId} cx="40%" cy="32%" r="70%">
                  <stop offset="0%" stopColor="#FFFBEB" />
                  <stop offset="50%" stopColor="#FDE68A" />
                  <stop offset="100%" stopColor="#D97706" />
                </radialGradient>
                <path id={topArcId} d="M35 60 A33 33 0 1 1 101 60" />
                <path id={botArcId} d="M101 60 A33 33 0 1 1 35 60" />
              </defs>

              {/* Crossed Ribbon Tails behind Seal */}
              <path d="M54 84L30 136L47 128L58 140L72 96Z" fill="#1D4ED8" />
              <path d="M55 86L34 132" stroke="#06B6D4" strokeWidth="1.2" opacity="0.65" />
              <path d="M82 84L106 136L89 128L78 140L64 96Z" fill="#FF4D00" />
              <path d="M81 86L102 132" stroke="#FBBF24" strokeWidth="1.2" opacity="0.7" />

              {/* Outer Scalloped Gold Foil Rosette */}
              <path d={rosettePath} fill={`url(#${sealRadialId})`} stroke="#92400E" strokeWidth="1.2" />

              {/* Deep Navy Inner Ring */}
              <circle cx="68" cy="60" r="39" fill="#0F172A" stroke="#FDE68A" strokeWidth="1.6" />
              <circle cx="68" cy="60" r="26.5" fill={`url(#${sealInnerId})`} stroke="#FBBF24" strokeWidth="1.4" />

              {/* Circular Stamp Text */}
              <text fill="#FEF3C7" fontSize="6.6" fontWeight="800" letterSpacing="1.1">
                <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
                  {`${BRAND.name.toUpperCase()} • STEM`}
                </textPath>
              </text>
              <text fill="#FDE68A" fontSize="5.8" fontWeight="700" letterSpacing="0.9">
                <textPath href={`#${botArcId}`} startOffset="50%" textAnchor="middle">
                  VERIFIED CREDENTIAL
                </textPath>
              </text>

              {/* Center Emblem: Gear + Star */}
              <circle cx="68" cy="60" r="14" fill="none" stroke="#92400E" strokeWidth="1" strokeDasharray="3 2" />
              <path
                d="M68 46L71.6 55.4L81.6 55.9L73.8 62.2L76.4 71.9L68 66.4L59.6 71.9L62.2 62.2L54.4 55.9L64.4 55.4Z"
                fill="#0F172A"
              />
              <circle cx="68" cy="60" r="4" fill="#FF4D00" stroke="#FEF3C7" strokeWidth="1.1" />
            </svg>
          </div>

          {/* Signature 2: Academic Director / Founder */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingBottom: '2px' }}>
            <div style={{ height: '38px', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', marginBottom: '2px' }}>
              {sigRight.signatureUrl ? (
                <img
                  src={sigRight.signatureUrl}
                  alt={sigRight.name}
                  crossOrigin={sigRight.signatureUrl.startsWith('http') ? 'anonymous' : undefined}
                  style={{ maxHeight: '36px', maxWidth: '150px', objectFit: 'contain' }}
                />
              ) : (
                <HandwrittenSignatureSvg variant="director" />
              )}
            </div>
            <div style={{ width: '100%', maxWidth: '175px', height: '1.5px', backgroundColor: '#0F172A', opacity: 0.72 }} />
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#0F172A', marginTop: '5px', lineHeight: 1.15 }}>
              {sigRight.name}
            </div>
            <div style={{ fontSize: '9px', fontWeight: 700, color: '#FF4D00', letterSpacing: '0.08em', textTransform: 'uppercase', marginTop: '1px', lineHeight: 1.2 }}>
              {sigRight.designation}
            </div>
            {sigRight.organization && (
              <div style={{ fontSize: '8.5px', fontWeight: 500, color: '#64748B', marginTop: '1px', lineHeight: 1.15 }}>
                {sigRight.organization}
              </div>
            )}
          </div>

          {/* Right: Scannable QR Verification Card */}
          <div
            style={{
              backgroundColor: '#FFFFFF',
              border: '1px solid #BFDBFE',
              borderBottom: '2.5px solid #FF4D00',
              borderRadius: '6px',
              padding: '7px 8px 6px 8px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '4px',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                width: '74px',
                height: '74px',
                border: '1px solid #E2E8F0',
                borderRadius: '4px',
                backgroundColor: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '2px',
                boxSizing: 'border-box',
              }}
            >
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Certificate Verification QR Code"
                  style={{ width: '68px', height: '68px', display: 'block', imageRendering: 'pixelated' }}
                />
              ) : (
                <div
                  style={{
                    width: '68px',
                    height: '68px',
                    backgroundColor: '#F1F5F9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '8px',
                    fontWeight: 700,
                    color: '#64748B',
                    fontFamily: "'JetBrains Mono', monospace",
                  }}
                >
                  QR
                </div>
              )}
            </div>
            <div
              style={{
                fontSize: '8px',
                fontWeight: 800,
                letterSpacing: '0.14em',
                color: '#1D4ED8',
                textTransform: 'uppercase',
                lineHeight: 1.1,
              }}
            >
              Scan to Verify
            </div>
            <div
              style={{
                fontSize: '7px',
                fontWeight: 600,
                fontFamily: "'JetBrains Mono', monospace",
                color: '#64748B',
                lineHeight: 1.1,
                maxWidth: '140px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {displayHost}/verify
            </div>
          </div>
        </div>

        {/* 7. BOTTOM MICRO-PRINT SECURITY STRIP */}
        <div
          style={{
            width: '100%',
            borderTop: '1px dashed rgba(15, 23, 42, 0.18)',
            paddingTop: '6px',
            marginTop: '2px',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: '9px',
            fontWeight: 500,
            color: '#64748B',
            letterSpacing: '0.03em',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {`Issued by ${BRAND.name} • Authenticated via Hardware Build Submission • Verify at ${displayHost}/verify-certificate/${certificate.certificateId}`}
        </div>
      </div>
    </div>
  );
};
