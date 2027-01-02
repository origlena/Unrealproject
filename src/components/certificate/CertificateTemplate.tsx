import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Certificate, CertificateSettings, CertificateSignatory } from '../../types';
import {
  buildCenterWatermarkRings,
  buildGuillocheFramePaths,
  buildScallopedCirclePath,
  buildStarburstRings,
  CERT_CANVAS_HEIGHT,
  CERT_CANVAS_WIDTH,
  CERT_PALETTE,
  resolveCertificateDisplayFields,
} from '../../utils/certificateGuilloche';
import { loadCertificateFonts, loadMonoFont } from '../../utils/lazyFonts';

export const CERTIFICATE_WIDTH = CERT_CANVAS_WIDTH;
export const CERTIFICATE_HEIGHT = CERT_CANVAS_HEIGHT;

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
 * certificate fully visible and crisp on any screen size with zero clipping.
 */
export const ScaledCertificatePreview: React.FC<ScaledCertificatePreviewProps> = ({
  children,
  className = '',
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number>(1);

  useEffect(() => {
    loadCertificateFonts();
    loadMonoFont();
    const el = hostRef.current;
    if (!el) return;

    const updateScale = (width: number) => {
      if (width <= 0) return;
      setScale(Math.min(1, width / CERTIFICATE_WIDTH));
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

  const scaleBucket = scale < 0.55 ? 'sm' : scale < 0.85 ? 'md' : 'lg';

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
          overflow: 'hidden',
          isolation: 'isolate',
          boxShadow: '0 22px 54px rgba(43, 20, 84, 0.14), 0 4px 12px rgba(43, 20, 84, 0.06)',
          flexShrink: 0,
        }}
      >
        <div
          key={scaleBucket}
          className="certificate-scale-inner"
          style={{
            width: `${CERTIFICATE_WIDTH}px`,
            height: `${CERTIFICATE_HEIGHT}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
};

async function fetchUrlAsDataUrl(url: string): Promise<string | null> {
  if (!url || url.startsWith('data:')) return url || null;
  try {
    const response = await fetch(url, { mode: 'cors' });
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

const CornerStarburstSvg: React.FC<{
  cx: number;
  cy: number;
  goldId: string;
}> = ({ cx, cy, goldId }) => {
  const rings = useMemo(() => buildStarburstRings(cx, cy), [cx, cy]);
  return (
    <g>
      <polygon points={rings.outerGold} fill="none" stroke={`url(#${goldId})`} strokeWidth="1.5" />
      <polygon points={rings.outerPurple} fill="#FFFFFF" stroke={CERT_PALETTE.lavender} strokeWidth="1.3" />
      <polygon points={rings.midLavender} fill="#EFEBF9" stroke={CERT_PALETTE.royalPurple} strokeWidth="1.1" />
      <polygon points={rings.innerGold} fill="#FFFDF7" stroke={`url(#${goldId})`} strokeWidth="1.3" />
      <polygon points={rings.corePurple} fill={CERT_PALETTE.periwinkle} stroke={CERT_PALETTE.royalPurple} strokeWidth="1" />
      <circle cx={cx} cy={cy} r="2.8" fill={CERT_PALETTE.gold} />
    </g>
  );
};

const FestiveCornerConfettiSvg: React.FC = () => (
  <g>
    {/* Top-Left Festive Confetti (kept strictly left of center crest) */}
    <path
      d="M174 52 C194 44, 210 64, 190 76 C174 86, 194 108, 214 96 C228 87, 218 68, 206 78 C196 86, 212 120, 224 134"
      fill="none"
      stroke={CERT_PALETTE.royalPurple}
      strokeWidth="5.2"
      strokeLinecap="round"
    />
    <path
      d="M174 52 C194 44, 210 64, 190 76 C174 86, 194 108, 214 96 C228 87, 218 68, 206 78 C196 86, 212 120, 224 134"
      fill="none"
      stroke={CERT_PALETTE.goldHighlight}
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    <path
      d="M58 214 C72 196, 98 206, 86 226 C78 238, 60 228, 72 216"
      fill="none"
      stroke={CERT_PALETTE.royalPurple}
      strokeWidth="4.6"
      strokeLinecap="round"
    />
    <path
      d="M58 214 C72 196, 98 206, 86 226 C78 238, 60 228, 72 216"
      fill="none"
      stroke={CERT_PALETTE.goldHighlight}
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path
      d="M126 196 L154 210 L132 230 L162 246 L140 264"
      fill="none"
      stroke={CERT_PALETTE.royalPurple}
      strokeWidth="5.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M126 196 L154 210 L132 230 L162 246 L140 264"
      fill="none"
      stroke="#C9BFE6"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* TL Small Triangles, Rectangles, Dots & Sparkles */}
    <polygon points="186,160 202,168 188,182" fill={CERT_PALETTE.goldHighlight} stroke={CERT_PALETTE.royalPurple} strokeWidth="1.3" />
    <rect x="228" y="144" width="18" height="6" rx="2" transform="rotate(-18 237 147)" fill={CERT_PALETTE.gold} stroke={CERT_PALETTE.royalPurple} strokeWidth="1.1" />
    <rect x="190" y="196" width="18" height="6" rx="2" transform="rotate(-38 199 199)" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="1.1" />
    <rect x="70" y="170" width="16" height="5.5" rx="2" transform="rotate(52 78 173)" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="1.1" />
    <circle cx="176" cy="96" r="3.4" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="1" />
    <circle cx="158" cy="184" r="3" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="1" />
    <circle cx="94" cy="242" r="3.2" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="1" />
    <circle cx="88" cy="270" r="2.8" fill="#E5DAFA" stroke={CERT_PALETTE.royalPurple} strokeWidth="0.9" />
    {/* 4-point sparkles TL */}
    <path d="M254 58 L256.5 64 L262.5 66.5 L256.5 69 L254 75 L251.5 69 L245.5 66.5 L251.5 64 Z" fill={CERT_PALETTE.gold} />
    <path d="M262 112 L264 116 L268 118 L264 120 L262 124 L260 120 L256 118 L260 116 Z" fill={CERT_PALETTE.gold} />
    <path d="M242 182 L244.2 187 L249.2 189.2 L244.2 191.4 L242 196.4 L239.8 191.4 L234.8 189.2 L239.8 187 Z" fill={CERT_PALETTE.gold} />
    <path d="M196 254 L198 259 L203 261 L198 263 L196 268 L194 263 L189 261 L194 259 Z" fill={CERT_PALETTE.gold} />
    {/* Starburst micro rays TL */}
    <g stroke={CERT_PALETTE.gold} strokeWidth="1.1" strokeLinecap="round" opacity="0.85">
      <line x1="176" y1="128" x2="176" y2="146" />
      <line x1="167" y1="137" x2="185" y2="137" />
      <line x1="170" y1="131" x2="182" y2="143" />
      <line x1="182" y1="131" x2="170" y2="143" />
    </g>

    {/* Top-Right Festive Confetti (kept strictly right of center crest) */}
    <path
      d="M884 218 C896 198, 922 204, 916 226 C910 242, 932 238, 944 220 C954 206, 976 210, 970 232"
      fill="none"
      stroke={CERT_PALETTE.royalPurple}
      strokeWidth="5.2"
      strokeLinecap="round"
    />
    <path
      d="M884 218 C896 198, 922 204, 916 226 C910 242, 932 238, 944 220 C954 206, 976 210, 970 232"
      fill="none"
      stroke={CERT_PALETTE.goldHighlight}
      strokeWidth="2.8"
      strokeLinecap="round"
    />
    <path
      d="M910 72 L932 54 L942 82 L966 64 L978 88"
      fill="none"
      stroke={CERT_PALETTE.royalPurple}
      strokeWidth="5.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M910 72 L932 54 L942 82 L966 64 L978 88"
      fill="none"
      stroke="#C9BFE6"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M1044 212 L1068 228 L1046 244 L1072 260"
      fill="none"
      stroke={CERT_PALETTE.royalPurple}
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M1044 212 L1068 228 L1046 244 L1072 260"
      fill="none"
      stroke="#C9BFE6"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* TR Small Triangles, Rectangles, Dots & Sparkles */}
    <polygon points="894,132 908,154 888,160" fill={CERT_PALETTE.goldHighlight} stroke={CERT_PALETTE.royalPurple} strokeWidth="1.3" />
    <rect x="876" y="102" width="18" height="6" rx="2" transform="rotate(64 885 105)" fill={CERT_PALETTE.gold} stroke={CERT_PALETTE.royalPurple} strokeWidth="1.1" />
    <rect x="974" y="168" width="18" height="6" rx="2" transform="rotate(-42 983 171)" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="1.1" />
    <circle cx="898" cy="64" r="3.4" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="1" />
    <circle cx="868" cy="186" r="3" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="1" />
    <circle cx="944" cy="176" r="3.2" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="1" />
    <circle cx="972" cy="272" r="2.8" fill="#E5DAFA" stroke={CERT_PALETTE.royalPurple} strokeWidth="0.9" />
    {/* 4-point sparkles TR */}
    <path d="M874 68 L876.5 74 L882.5 76.5 L876.5 79 L874 85 L871.5 79 L865.5 76.5 L871.5 74 Z" fill={CERT_PALETTE.gold} />
    <path d="M862 110 L864 114 L868 116 L864 118 L862 122 L860 118 L856 116 L860 114 Z" fill={CERT_PALETTE.gold} />
    <path d="M1014 196 L1016.5 202 L1022.5 204.5 L1016.5 207 L1014 213 L1011.5 207 L1005.5 204.5 L1011.5 202 Z" fill={CERT_PALETTE.gold} />
    <g stroke={CERT_PALETTE.gold} strokeWidth="1.1" strokeLinecap="round" opacity="0.85">
      <line x1="944" y1="126" x2="944" y2="144" />
      <line x1="935" y1="135" x2="953" y2="135" />
      <line x1="938" y1="129" x2="950" y2="141" />
      <line x1="950" y1="129" x2="938" y2="141" />
    </g>

    {/* Delicate Bottom-Left & Bottom-Right Starburst Accents */}
    <path d="M142 608 L145.5 616.5 L154 620 L145.5 623.5 L142 632 L138.5 623.5 L130 620 L138.5 616.5 Z" fill="none" stroke={CERT_PALETTE.gold} strokeWidth="1.3" />
    <circle cx="114" cy="606" r="2.8" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="0.9" />
    <circle cx="76" cy="596" r="2.4" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="0.9" />

    <path d="M982 608 L985.5 616.5 L994 620 L985.5 623.5 L982 632 L978.5 623.5 L970 620 L978.5 616.5 Z" fill="none" stroke={CERT_PALETTE.gold} strokeWidth="1.3" />
    <circle cx="1014" cy="604" r="2.8" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="0.9" />
    <circle cx="1046" cy="594" r="2.4" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="0.9" />
  </g>
);

const SignatoryBlock: React.FC<{
  signatory: CertificateSignatory;
  dataUrl?: string;
  compact: boolean;
}> = ({ signatory, dataUrl, compact }) => {
  const sigSrc = dataUrl || signatory.signatureUrl;
  const roleLabel = (signatory.title || signatory.designation || 'Authorized Signatory').trim();
  const orgLabel = (signatory.organization || 'CraftoLearn').trim();

  return (
    <div
      style={{
        width: compact ? '136px' : '168px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        flexShrink: 0,
        overflow: 'visible',
      }}
    >
      <div
        style={{
          height: '44px',
          width: '100%',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          paddingBottom: '6px',
          boxSizing: 'border-box',
          overflow: 'visible',
        }}
      >
        {sigSrc ? (
          <img
            src={sigSrc}
            alt={signatory.name}
            crossOrigin={sigSrc.startsWith('http') ? 'anonymous' : undefined}
            style={{
              maxHeight: '36px',
              maxWidth: compact ? '132px' : '160px',
              width: 'auto',
              objectFit: 'contain',
              display: 'block',
            }}
          />
        ) : (
          <span
            style={{
              fontFamily: "'Great Vibes', 'Playfair Display', Georgia, cursive",
              fontSize: compact ? '24px' : '26px',
              fontWeight: 400,
              color: CERT_PALETTE.royalPurple,
              lineHeight: 1.2,
              paddingBottom: '2px',
              whiteSpace: 'nowrap',
              overflow: 'visible',
            }}
          >
            {signatory.name}
          </span>
        )}
      </div>

      <div
        style={{
          width: '100%',
          borderTop: `1px solid ${CERT_PALETTE.royalPurple}`,
          paddingTop: '5px',
          marginTop: 0,
          overflow: 'visible',
        }}
      >
        <div
          style={{
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            fontSize: '12px',
            fontWeight: 700,
            color: CERT_PALETTE.royalPurple,
            lineHeight: 1.35,
            whiteSpace: 'nowrap',
            overflow: 'visible',
          }}
        >
          {signatory.name}
        </div>

        <div
          style={{
            marginTop: '1px',
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            fontSize: '8.5px',
            fontWeight: 700,
            color: CERT_PALETTE.mutedInk,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            lineHeight: 1.35,
            overflow: 'visible',
          }}
        >
          {roleLabel}
        </div>

        <div
          style={{
            marginTop: '1px',
            fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
            fontSize: '9px',
            fontWeight: 500,
            color: CERT_PALETTE.mutedInk,
            lineHeight: 1.35,
            overflow: 'visible',
          }}
        >
          {orgLabel}
        </div>
      </div>
    </div>
  );
};

/**
 * CraftoLearn Official Purple, Lavender & Metallic Gold Guilloché Achievement Certificate
 * Fixed 1123×794 A4 Landscape canvas using strictly explicit Hex/RGBA colors and
 * pure inline SVG geometry for exact 1:1 browser preview, print, PNG, and A4 PDF output.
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
  const [logoDataUrl, setLogoDataUrl] = useState<string>('');
  const [sigDataUrls, setSigDataUrls] = useState<Record<string, string>>({});

  const goldGradId = `cl-gold-${reactId}`;
  const sealGoldId = `cl-seal-gold-${reactId}`;
  const sealPurpleId = `cl-seal-purple-${reactId}`;
  const crestTopArcId = `cl-crest-top-${reactId}`;
  const crestBotArcId = `cl-crest-bot-${reactId}`;
  const sealTopArcId = `cl-seal-top-${reactId}`;
  const sealBotArcId = `cl-seal-bot-${reactId}`;

  const resolved = useMemo(
    () =>
      resolveCertificateDisplayFields(certificate, {
        verificationUrl,
        overrideSignatories,
        signatories,
        settings,
      }),
    [certificate, verificationUrl, overrideSignatories, signatories, settings]
  );

  const guilloche = useMemo(() => buildGuillocheFramePaths(), []);
  const watermarkRings = useMemo(() => buildCenterWatermarkRings(), []);
  const officialSealPath = useMemo(() => buildScallopedCirclePath(55, 50, 46, 41.5, 24), []);
  const verifiedRibbonPath = useMemo(() => buildScallopedCirclePath(26, 22, 18.5, 16, 14), []);

  // Preload same-origin logo-mark.png to inline DataURL for guaranteed CORS-free html2canvas capture
  useEffect(() => {
    let active = true;
    fetchUrlAsDataUrl('/brand/logo-mark.png').then((dataUrl) => {
      if (active && dataUrl) setLogoDataUrl(dataUrl);
    });
    return () => {
      active = false;
    };
  }, []);

  // Preload remote signatory PNGs to DataURLs gracefully
  useEffect(() => {
    let active = true;
    const urls = resolved.signatories.map((s) => s.signatureUrl).filter(Boolean);
    if (urls.length === 0) return;
    Promise.all(
      urls.map(async (u) => {
        const d = await fetchUrlAsDataUrl(u);
        return [u, d] as const;
      })
    ).then((pairs) => {
      if (!active) return;
      const map: Record<string, string> = {};
      for (const [u, d] of pairs) {
        if (d) map[u] = d;
      }
      setSigDataUrls((prev) => ({ ...prev, ...map }));
    });
    return () => {
      active = false;
    };
  }, [resolved.signatories]);

  // Generate crisp dark-purple QR code encoding https://www.craftolearn.in/verify-certificate/{id}
  useEffect(() => {
    let active = true;
    if (!resolved.verificationUrl) return;
    QRCode.toDataURL(resolved.verificationUrl, {
      margin: 1,
      width: 360,
      errorCorrectionLevel: 'M',
      color: {
        dark: CERT_PALETTE.qrDark,
        light: CERT_PALETTE.paper,
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => console.error('Error generating QR code:', err));
    return () => {
      active = false;
    };
  }, [resolved.verificationUrl]);

  const resolvedId = elementId || 'certificate-canvas';
  const hasTwoSignatories = resolved.signatories.length >= 2;
  const sig1 = resolved.signatories[0];
  const sig2 = hasTwoSignatories ? resolved.signatories[1] : undefined;
  const projectFontSize = resolved.projectTitle.length > 56 ? 20 : 24;

  return (
    <div
      id={resolvedId}
      data-certificate-id={resolved.certificateId}
      data-verification-url={resolved.verificationUrl}
      data-certificate-title={resolved.certificateTitle}
      data-certificate-sentence={`This is to certify that ${resolved.recipientName} ${resolved.bodyStatement} ${resolved.projectTitle}.`}
      className={`certificate-container ${className}`}
      style={{
        position: 'relative',
        width: `${CERTIFICATE_WIDTH}px`,
        height: `${CERTIFICATE_HEIGHT}px`,
        overflow: 'hidden',
        backgroundColor: CERT_PALETTE.paper,
        color: CERT_PALETTE.royalPurple,
        fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
        boxSizing: 'border-box',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact',
      }}
    >
      {/* FULL-BLEED INLINE SVG LAYER: Guilloché Frame, Medallion Watermark, Starbursts & Confetti */}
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
          zIndex: 1,
        }}
      >
        <defs>
          <linearGradient id={goldGradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={CERT_PALETTE.goldDeep} />
            <stop offset="35%" stopColor={CERT_PALETTE.goldHighlight} />
            <stop offset="68%" stopColor={CERT_PALETTE.gold} />
            <stop offset="100%" stopColor={CERT_PALETTE.goldDeep} />
          </linearGradient>
        </defs>

        {/* Crisp Paper Surface */}
        <rect x="0" y="0" width={CERTIFICATE_WIDTH} height={CERTIFICATE_HEIGHT} fill={CERT_PALETTE.paper} />

        {/* Ultra-Faint Center Concentric Guilloché Medallion Watermark */}
        <g opacity="0.055" fill="none">
          {watermarkRings.map((d, idx) => (
            <path
              key={`wm-${idx}`}
              d={d}
              stroke={idx % 2 === 0 ? CERT_PALETTE.lavender : CERT_PALETTE.gold}
              strokeWidth="1.2"
            />
          ))}
        </g>

        {/* Outer Woven Guilloché Security Border (Raised 774px frame height for clean bottom strip) */}
        <g fill="none">
          {/* Outer frame containment lines */}
          <rect x="13" y="13" width="1097" height="748" stroke={CERT_PALETTE.gold} strokeWidth="1.2" opacity="0.9" />
          <rect x="15" y="15" width="1093" height="744" stroke={CERT_PALETTE.lavender} strokeWidth="0.9" opacity="0.7" />

          {/* Interlocking braided guilloché wave curves */}
          {guilloche.purpleWaves.map((d, idx) => (
            <path key={`gp-${idx}`} d={d} stroke={CERT_PALETTE.lavender} strokeWidth="0.9" opacity="0.72" />
          ))}
          {guilloche.goldWaves.map((d, idx) => (
            <path key={`gg-${idx}`} d={d} stroke={CERT_PALETTE.gold} strokeWidth="0.85" opacity="0.7" />
          ))}

          {/* Left & Right Mid-Edge Scalloped Wave Accents */}
          {guilloche.sideLobesPurple.map((d, idx) => (
            <path key={`slp-${idx}`} d={d} stroke={CERT_PALETTE.lavender} strokeWidth="0.95" opacity="0.75" />
          ))}
          {guilloche.sideLobesGold.map((d, idx) => (
            <path key={`slg-${idx}`} d={d} stroke={CERT_PALETTE.gold} strokeWidth="0.9" opacity="0.78" />
          ))}

          {/* Corner Rosette Loops */}
          {guilloche.cornerRosettes.map((d, idx) => (
            <path
              key={`cr-${idx}`}
              d={d}
              stroke={idx % 2 === 0 ? CERT_PALETTE.lavender : CERT_PALETTE.gold}
              strokeWidth="1.15"
              fill={idx % 2 === 0 ? 'rgba(255,255,255,0.65)' : 'none'}
            />
          ))}

          {/* Double Inner Hairline Frame */}
          <rect x="37" y="37" width="1049" height="700" stroke={`url(#${goldGradId})`} strokeWidth="1.5" />
          <rect x="42" y="42" width="1039" height="690" stroke={CERT_PALETTE.royalPurple} strokeWidth="1.1" opacity="0.85" />
        </g>

        {/* 4 Inner Corner 8-Point Starbursts */}
        <CornerStarburstSvg cx={98} cy={96} goldId={goldGradId} />
        <CornerStarburstSvg cx={1025} cy={96} goldId={goldGradId} />
        <CornerStarburstSvg cx={92} cy={682} goldId={goldGradId} />
        <CornerStarburstSvg cx={1031} cy={682} goldId={goldGradId} />

        {/* Festive Confetti Accents (Corners only — clear of header & footer) */}
        <FestiveCornerConfettiSvg />
      </svg>

      {/* Optional Subtle Revoked Watermark Overlay */}
      {resolved.isRevoked && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            zIndex: 5,
          }}
        >
          <div
            style={{
              transform: 'rotate(-24deg)',
              border: `5px solid ${CERT_PALETTE.revokedCrimson}`,
              color: CERT_PALETTE.revokedCrimson,
              padding: '10px 38px',
              borderRadius: '12px',
              fontSize: '48px',
              fontWeight: 900,
              letterSpacing: '0.24em',
              opacity: 0.22,
              backgroundColor: 'rgba(255,255,255,0.75)',
            }}
          >
            REVOKED
          </div>
        </div>
      )}

      {/* FOREGROUND CERTIFICATE CONTENT */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          height: '100%',
          padding: '44px 68px 68px 68px',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          textAlign: 'center',
          overflow: 'visible',
        }}
      >
        {/* TOP-CENTER OFFICIAL CREST EMBLEM + MAIN HEADING + 3-DIAMOND DIVIDER */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', overflow: 'visible' }}>
          {/* Official Royal Purple & Metallic Gold Crest Emblem */}
          <svg
            width="90"
            height="90"
            viewBox="0 0 98 98"
            fill="none"
            aria-hidden="true"
            style={{ display: 'block', marginBottom: '4px' }}
          >
            <defs>
              <linearGradient id={`${goldGradId}-crest`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor={CERT_PALETTE.goldHighlight} />
                <stop offset="50%" stopColor={CERT_PALETTE.gold} />
                <stop offset="100%" stopColor={CERT_PALETTE.goldDeep} />
              </linearGradient>
              <path id={crestTopArcId} d="M 49 82.5 A 33.5 33.5 0 1 1 49 15.5 A 33.5 33.5 0 1 1 49 82.5" />
              <path id={crestBotArcId} d="M 49 10.5 A 38.5 38.5 0 1 0 49 87.5 A 38.5 38.5 0 1 0 49 10.5" />
            </defs>

            <circle cx="49" cy="49" r="46.5" fill={CERT_PALETTE.royalPurple} stroke={`url(#${goldGradId}-crest)`} strokeWidth="2.8" />
            <circle cx="49" cy="49" r="42.5" fill="none" stroke={CERT_PALETTE.goldHighlight} strokeWidth="0.9" />
            <circle cx="49" cy="49" r="29" fill="none" stroke={CERT_PALETTE.gold} strokeWidth="1" />

            {/* Circular Crest Micro-Text */}
            <text
              fill={CERT_PALETTE.goldHighlight}
              fontSize="4.9"
              fontWeight="700"
              letterSpacing="0.65"
              fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
            >
              <textPath href={`#${crestTopArcId}`} startOffset="50%" textAnchor="middle">
                CRAFTOLEARN • BY ORIGLENA
              </textPath>
            </text>
            <text
              fill={CERT_PALETTE.goldHighlight}
              fontSize="5.0"
              fontWeight="700"
              letterSpacing="1.2"
              fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
            >
              <textPath href={`#${crestBotArcId}`} startOffset="50%" textAnchor="middle">
                OFFICIAL SEAL
              </textPath>
            </text>

            {/* Tiny Gold Stars at 3 & 9 o'clock */}
            <polygon points="14,46 15,48.5 17.5,48.5 15.5,50 16.2,52.5 14,51 11.8,52.5 12.5,50 10.5,48.5 13,48.5" fill={CERT_PALETTE.goldHighlight} />
            <polygon points="84,46 85,48.5 87.5,48.5 85.5,50 86.2,52.5 84,51 81.8,52.5 82.5,50 80.5,48.5 83,48.5" fill={CERT_PALETTE.goldHighlight} />

            {/* Inner Emblem Disk */}
            <circle cx="49" cy="49" r="23.5" fill="#FFFFFF" stroke={CERT_PALETTE.gold} strokeWidth="1.6" />
            {/* Inline Vector Emblem Fallback (always crisp even before PNG loads) */}
            <g transform="translate(30, 30) scale(0.074)">
              <circle cx="256" cy="256" r="205" fill="#F4F1FA" />
              <path d="M106 238 L256 314 L406 238 L256 162 Z" fill="#E8F5EC" stroke="#2B1454" strokeWidth="22" strokeLinejoin="round" />
              <path d="M106 238 L256 314 L256 448 L106 372 Z" fill="#FFFFFF" stroke="#2B1454" strokeWidth="22" strokeLinejoin="round" />
              <path d="M406 238 L256 314 L256 448 L406 372 Z" fill="#EDE7F6" stroke="#2B1454" strokeWidth="22" strokeLinejoin="round" />
              <circle cx="256" cy="146" r="36" fill="#C8A24A" stroke="#2B1454" strokeWidth="16" />
            </g>
            {(logoDataUrl || '/brand/logo-mark.png') && (
              <image
                href={logoDataUrl || '/brand/logo-mark.png'}
                x="30"
                y="30"
                width="38"
                height="38"
                preserveAspectRatio="xMidYMid meet"
              />
            )}
          </svg>

          {/* Primary Heading from admin title setting or default "Certificate of Achievement" */}
          <h1
            style={{
              margin: 0,
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: resolved.titleSubtitle ? '52px' : '42px',
              fontWeight: 700,
              color: CERT_PALETTE.royalPurple,
              letterSpacing: '-0.015em',
              lineHeight: 1.35,
              overflow: 'visible',
            }}
          >
            {resolved.titleHeading}
          </h1>

          {/* Subtitle (e.g., OF ACHIEVEMENT when title is "Certificate of Achievement") */}
          {resolved.titleSubtitle && (
            <div
              style={{
                marginTop: '0px',
                fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                fontSize: '16px',
                fontWeight: 600,
                color: CERT_PALETTE.deepViolet,
                letterSpacing: '0.28em',
                textTransform: 'uppercase',
                lineHeight: 1.35,
                overflow: 'visible',
              }}
            >
              {resolved.titleSubtitle.toUpperCase()}
            </div>
          )}

          {/* Iconic 3-Diamond Geometric Divider */}
          <svg
            width="430"
            height="22"
            viewBox="0 0 430 24"
            fill="none"
            aria-hidden="true"
            style={{ marginTop: '4px', display: 'block' }}
          >
            {/* Left double horizontal lines */}
            <line x1="10" y1="10.5" x2="176" y2="10.5" stroke={CERT_PALETTE.lavender} strokeWidth="1.2" />
            <line x1="28" y1="13.5" x2="174" y2="13.5" stroke={CERT_PALETTE.gold} strokeWidth="1" />
            {/* Right double horizontal lines */}
            <line x1="254" y1="10.5" x2="420" y2="10.5" stroke={CERT_PALETTE.lavender} strokeWidth="1.2" />
            <line x1="256" y1="13.5" x2="402" y2="13.5" stroke={CERT_PALETTE.gold} strokeWidth="1" />
            {/* Left lavender diamond */}
            <polygon points="187,5 194,12 187,19 180,12" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="1.3" />
            {/* Center deep purple diamond */}
            <polygon points="215,1.5 225.5,12 215,22.5 204.5,12" fill={CERT_PALETTE.diamondCenter} stroke={CERT_PALETTE.royalPurple} strokeWidth="1.5" />
            <polygon points="215,5.5 221.5,12 215,18.5 208.5,12" fill="none" stroke={CERT_PALETTE.goldHighlight} strokeWidth="0.9" />
            {/* Right lavender diamond */}
            <polygon points="243,5 250,12 243,19 236,12" fill={CERT_PALETTE.softLavender} stroke={CERT_PALETTE.royalPurple} strokeWidth="1.3" />
          </svg>
        </div>

        {/* RECIPIENT & COMPLETED PROJECT BLOCK */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: '100%',
            marginTop: '0px',
            overflow: 'visible',
          }}
        >
          <p
            style={{
              margin: 0,
              fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
              fontSize: '14.5px',
              fontWeight: 500,
              color: CERT_PALETTE.bodyInk,
              lineHeight: 1.4,
              overflow: 'visible',
            }}
          >
            This is to certify that
          </p>

          {/* Recipient Name (Great Vibes Formal Script — generous vertical room for ascenders & descenders) */}
          <h2
            style={{
              margin: 0,
              fontFamily: "'Great Vibes', 'Playfair Display', Georgia, cursive",
              fontSize: `${resolved.recipientFontSize}px`,
              fontWeight: 400,
              color: CERT_PALETTE.royalPurple,
              lineHeight: 1.45,
              padding: '6px 16px 14px',
              whiteSpace: 'nowrap',
              overflow: 'visible',
              textShadow: '0 1px 0 rgba(200, 162, 74, 0.3)',
            }}
          >
            {resolved.recipientName}
          </h2>

          {/* Calligraphic Purple & Gold Swash Underline cleanly below recipient name */}
          <svg
            width="280"
            height="16"
            viewBox="0 0 280 18"
            fill="none"
            aria-hidden="true"
            style={{ display: 'block', marginTop: '-4px' }}
          >
            <path
              d="M14 13 C68 6, 178 4, 246 8 C264 9.2, 266 15, 250 15.5 C239 15.8, 237 11, 245 9.5"
              stroke={CERT_PALETTE.royalPurple}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <path
              d="M22 14.5 C86 8.5, 184 6.8, 248 10.5 C258 11.2, 259 13.5, 250 14"
              stroke={CERT_PALETTE.gold}
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>

          <p
            style={{
              margin: '4px 0 0 0',
              fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
              fontSize: '13.5px',
              fontWeight: 500,
              color: CERT_PALETTE.bodyInk,
              maxWidth: '780px',
              lineHeight: 1.45,
              overflow: 'visible',
            }}
          >
            {resolved.bodyStatement}
          </p>

          {/* Completed Project Title */}
          <h3
            style={{
              margin: '2px 0 0 0',
              fontFamily: "'Cinzel', 'Playfair Display', Georgia, serif",
              fontSize: `${projectFontSize}px`,
              fontWeight: 700,
              color: CERT_PALETTE.royalPurple,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              lineHeight: 1.35,
              padding: '4px 20px',
              maxWidth: '860px',
              display: 'block',
              overflow: 'visible',
            }}
          >
            {`${resolved.projectTitle}.`}
          </h3>

          {/* Presentation Line Flanked by Diamond-Tipped Rules */}
          <div
            style={{
              marginTop: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              maxWidth: '860px',
              overflow: 'visible',
            }}
          >
            <svg width="92" height="14" viewBox="0 0 92 14" fill="none" aria-hidden="true">
              <line x1="2" y1="7" x2="72" y2="7" stroke={CERT_PALETTE.lavender} strokeWidth="1.1" />
              <path d="M81 1 L83 5 L87 7 L83 9 L81 13 L79 9 L75 7 L79 5 Z" fill={CERT_PALETTE.periwinkle} stroke={CERT_PALETTE.royalPurple} strokeWidth="0.9" />
            </svg>
            <span
              style={{
                fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                fontSize: '13.5px',
                fontWeight: 500,
                color: CERT_PALETTE.bodyInk,
                lineHeight: 1.4,
                overflow: 'visible',
              }}
            >
              {`Presented by ${resolved.issuerName} on ${resolved.formattedIssueDate}`}
            </span>
            <svg width="92" height="14" viewBox="0 0 92 14" fill="none" aria-hidden="true">
              <path d="M11 1 L13 5 L17 7 L13 9 L11 13 L9 9 L5 7 L9 5 Z" fill={CERT_PALETTE.periwinkle} stroke={CERT_PALETTE.royalPurple} strokeWidth="0.9" />
              <line x1="20" y1="7" x2="90" y2="7" stroke={CERT_PALETTE.lavender} strokeWidth="1.1" />
            </svg>
          </div>

          {/* Optional Compact Skills Line (rendered cleanly only when skills[] is provided) */}
          {resolved.skills.length > 0 && (
            <div
              style={{
                marginTop: '4px',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '9.5px',
                fontWeight: 600,
                color: CERT_PALETTE.verifyInk,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                lineHeight: 1.4,
                overflow: 'visible',
              }}
            >
              {`SKILLS VERIFIED: ${resolved.skills.join(' • ')}`}
            </div>
          )}
        </div>

        {/* BOTTOM AUTHENTICATION FOOTER ROW (Centered inside corner starbursts) */}
        <div
          style={{
            width: '100%',
            paddingLeft: '76px',
            paddingRight: '76px',
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '12px',
            marginTop: '4px',
            overflow: 'visible',
          }}
        >
          {/* LEFT — Rounded Credential Metadata Box + VERIFIED Green Scalloped Badge */}
          <div
            style={{
              width: '296px',
              border: `1.5px solid ${CERT_PALETTE.boxBorder}`,
              borderRadius: '10px',
              backgroundColor: 'rgba(255, 255, 255, 0.96)',
              padding: '12px 14px',
              boxSizing: 'border-box',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              flexShrink: 0,
              overflow: 'visible',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                textAlign: 'left',
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '8.5px',
                fontWeight: 500,
                color: CERT_PALETTE.royalPurple,
                lineHeight: 1.45,
                textTransform: 'uppercase',
                minWidth: 0,
                flex: 1,
                overflow: 'visible',
              }}
            >
              <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'visible' }}>
                {`CREDENTIAL ID: ${resolved.certificateId}`}
              </div>
              <div style={{ whiteSpace: 'nowrap', overflow: 'visible' }}>
                {`DATE OF ISSUE: ${resolved.formattedIssueDate.toUpperCase()}`}
              </div>
              <div style={{ whiteSpace: 'nowrap', overflow: 'visible' }}>
                {`STATUS: ${resolved.isRevoked ? 'REVOKED' : 'REGISTERED & VERIFIED'}`}
              </div>
              <div style={{ whiteSpace: 'nowrap', overflow: 'visible' }}>
                {`REGISTRY: ${resolved.registryLabel}`}
              </div>
            </div>

            {/* Scalloped Green VERIFIED Ribbon Emblem */}
            <svg width="44" height="54" viewBox="0 0 52 62" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
              {/* Two green ribbon tails */}
              <path
                d="M17 34 L12 58 L20 53 L24 58 L26 38 Z"
                fill={resolved.isRevoked ? CERT_PALETTE.revokedCrimson : CERT_PALETTE.verifiedEmerald}
                stroke={resolved.isRevoked ? CERT_PALETTE.revokedCrimsonDark : CERT_PALETTE.verifiedEmeraldDark}
                strokeWidth="1"
              />
              <path
                d="M35 34 L40 58 L32 53 L28 58 L26 38 Z"
                fill={resolved.isRevoked ? CERT_PALETTE.revokedCrimson : CERT_PALETTE.verifiedEmerald}
                stroke={resolved.isRevoked ? CERT_PALETTE.revokedCrimsonDark : CERT_PALETTE.verifiedEmeraldDark}
                strokeWidth="1"
              />
              {/* Scalloped Circle */}
              <path
                d={verifiedRibbonPath}
                fill={resolved.isRevoked ? CERT_PALETTE.revokedCrimson : CERT_PALETTE.verifiedEmerald}
                stroke={resolved.isRevoked ? CERT_PALETTE.revokedCrimsonDark : CERT_PALETTE.verifiedEmeraldDark}
                strokeWidth="1.2"
              />
              <circle cx="26" cy="22" r="14" fill="none" stroke="#FFFFFF" strokeWidth="0.9" opacity="0.8" />
              <text
                x="26"
                y="24.2"
                fill="#FFFFFF"
                fontSize="5.8"
                fontWeight="800"
                textAnchor="middle"
                letterSpacing="0.4"
                fontFamily="'Plus Jakarta Sans', sans-serif"
              >
                {resolved.isRevoked ? 'REVOKED' : 'VERIFIED'}
              </text>
            </svg>
          </div>

          {/* CENTER — Smart 1-or-2 Signatories + Embossed Purple-Gold Official Seal */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              gap: hasTwoSignatories ? '10px' : '22px',
              minWidth: 0,
            }}
          >
            {/* Signatory 1 (Always left of Official Seal) */}
            <SignatoryBlock
              signatory={sig1}
              dataUrl={sig1.signatureUrl ? sigDataUrls[sig1.signatureUrl] : undefined}
              compact={hasTwoSignatories}
            />

            {/* Embossed Purple-Gold Official Ribbon Seal SVG */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginBottom: '0px' }}>
              <svg width="90" height="100" viewBox="0 0 110 122" fill="none" aria-hidden="true">
                <defs>
                  <radialGradient id={sealGoldId} cx="38%" cy="35%" r="65%">
                    <stop offset="0%" stopColor={CERT_PALETTE.goldHighlight} />
                    <stop offset="52%" stopColor={CERT_PALETTE.gold} />
                    <stop offset="100%" stopColor={CERT_PALETTE.goldShadow} />
                  </radialGradient>
                  <radialGradient id={sealPurpleId} cx="42%" cy="38%" r="65%">
                    <stop offset="0%" stopColor="#42227A" />
                    <stop offset="65%" stopColor={CERT_PALETTE.royalPurple} />
                    <stop offset="100%" stopColor="#1B0B38" />
                  </radialGradient>
                  <path id={sealTopArcId} d="M 55 78 A 28 28 0 1 1 55 22 A 28 28 0 1 1 55 78" />
                  <path id={sealBotArcId} d="M 55 17.5 A 32.5 32.5 0 1 0 55 82.5 A 32.5 32.5 0 1 0 55 17.5" />
                </defs>

                {/* Two Crossed Purple Ribbon Tails Trimmed in Gold */}
                <path d="M40 76 L24 118 L39 111 L47 119 L57 84 Z" fill={CERT_PALETTE.royalPurple} stroke={CERT_PALETTE.gold} strokeWidth="1.4" />
                <path d="M70 76 L86 118 L71 111 L63 119 L53 84 Z" fill="#463278" stroke={CERT_PALETTE.gold} strokeWidth="1.4" />

                {/* Scalloped Metallic Gold Outer Rim */}
                <path d={officialSealPath} fill={`url(#${sealGoldId})`} stroke={CERT_PALETTE.goldDeep} strokeWidth="1.1" />

                {/* Deep Royal Purple Inner Seal */}
                <circle cx="55" cy="50" r="35" fill={`url(#${sealPurpleId})`} stroke={CERT_PALETTE.goldHighlight} strokeWidth="1.3" />
                <circle cx="55" cy="50" r="24" fill="none" stroke={CERT_PALETTE.gold} strokeWidth="1" />

                {/* Circular Gold Text */}
                <text
                  fill={CERT_PALETTE.goldHighlight}
                  fontSize="4.6"
                  fontWeight="700"
                  letterSpacing="0.55"
                  fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
                >
                  <textPath href={`#${sealTopArcId}`} startOffset="50%" textAnchor="middle">
                    CRAFTOLEARN • OFFICIAL SEAL
                  </textPath>
                </text>
                <text
                  fill={CERT_PALETTE.goldHighlight}
                  fontSize="4.9"
                  fontWeight="700"
                  letterSpacing="1.0"
                  fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
                >
                  <textPath href={`#${sealBotArcId}`} startOffset="50%" textAnchor="middle">
                    {`★ ${resolved.issueYear} ★`}
                  </textPath>
                </text>

                {/* Tiny Gold Accent Dots at 3 & 9 o'clock */}
                <circle cx="25.5" cy="52" r="1.3" fill={CERT_PALETTE.goldHighlight} />
                <circle cx="84.5" cy="52" r="1.3" fill={CERT_PALETTE.goldHighlight} />

                {/* Inner Laurel & Star Emblem */}
                <path
                  d="M42 54 C39 46, 43 38, 49 35 M68 54 C71 46, 67 38, 61 35"
                  stroke={CERT_PALETTE.goldHighlight}
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <polygon
                  points="55,39 57.6,45.8 64.8,46.2 59.2,50.8 61,57.8 55,53.8 49,57.8 50.8,50.8 45.2,46.2 52.4,45.8"
                  fill={CERT_PALETTE.goldHighlight}
                />
              </svg>
            </div>

            {/* Signatory 2 (Only rendered right of Official Seal when 2 signatories configured) */}
            {sig2 && (
              <SignatoryBlock
                signatory={sig2}
                dataUrl={sig2.signatureUrl ? sigDataUrls[sig2.signatureUrl] : undefined}
                compact={hasTwoSignatories}
              />
            )}
          </div>

          {/* RIGHT — Framed QR Verification Box */}
          <div
            style={{
              width: '132px',
              border: `1.5px solid ${CERT_PALETTE.boxBorder}`,
              borderRadius: '10px',
              backgroundColor: CERT_PALETTE.paper,
              padding: '8px 10px 10px',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '4px',
              flexShrink: 0,
              overflow: 'visible',
            }}
          >
            <div
              style={{
                fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                fontSize: '8.2px',
                fontWeight: 700,
                letterSpacing: '0.07em',
                color: CERT_PALETTE.royalPurple,
                textTransform: 'uppercase',
                lineHeight: 1.35,
                overflow: 'visible',
              }}
            >
              SCAN TO VERIFY
            </div>

            <div
              style={{
                width: '68px',
                height: '68px',
                backgroundColor: CERT_PALETTE.paper,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Scan to verify certificate QR code"
                  style={{ width: '68px', height: '68px', display: 'block', imageRendering: 'pixelated' }}
                />
              ) : (
                <div
                  style={{
                    width: '68px',
                    height: '68px',
                    border: `1px solid ${CERT_PALETTE.boxBorder}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: "'JetBrains Mono', monospace",
                    fontSize: '8px',
                    fontWeight: 700,
                    color: CERT_PALETTE.verifyInk,
                  }}
                >
                  QR
                </div>
              )}
            </div>

            <div
              style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: '7.5px',
                fontWeight: 500,
                color: CERT_PALETTE.verifyInk,
                lineHeight: 1.35,
                textAlign: 'center',
                width: '100%',
                wordBreak: 'break-word',
                overflow: 'visible',
              }}
            >
              <div style={{ whiteSpace: 'nowrap', overflow: 'visible' }}>craftolearn.in/verify/</div>
              <div style={{ fontWeight: 700, overflow: 'visible' }}>
                {resolved.certificateId}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM EDGE SECURITY MICRO-TEXT STRIP (Safely inside 794px canvas below 774px frame) */}
      <div
        style={{
          position: 'absolute',
          bottom: '4px',
          left: '24px',
          right: '24px',
          height: '20px',
          zIndex: 3,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          paddingBottom: '4px',
          boxSizing: 'border-box',
          textAlign: 'center',
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: '8px',
          fontWeight: 600,
          color: CERT_PALETTE.royalPurple,
          letterSpacing: '0.05em',
          textTransform: 'uppercase',
          lineHeight: 1.3,
          whiteSpace: 'nowrap',
          overflow: 'visible',
        }}
      >
        {`CRAFTOLEARN BY ORIGLENA • OFFICIAL ACHIEVEMENT REGISTRY • VERIFIABLE CREDENTIAL ID: ${resolved.certificateId} • AUTHENTICATED HARDWARE PROJECT COMPLETION`}
      </div>
    </div>
  );
};
