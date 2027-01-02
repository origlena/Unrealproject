import { Certificate, CertificateSettings, CertificateSignatory } from '../types';

const DEFAULT_BRAND_NAME = 'CraftoLearn';

export const CERT_CANVAS_WIDTH = 1123;
export const CERT_CANVAS_HEIGHT = 794;
export const CERT_FRAME_HEIGHT = 774;

export const CERT_PALETTE = {
  royalPurple: '#2B1454',
  deepViolet: '#1F1638',
  bodyInk: '#2B233D',
  mutedInk: '#3D3252',
  verifyInk: '#4A3E66',
  lavender: '#7B68B8',
  periwinkle: '#A697D8',
  softLavender: '#B5A8E0',
  hairlineLavender: '#C9BFE6',
  boxBorder: '#C6BCE4',
  diamondCenter: '#5B4B9A',
  gold: '#C8A24A',
  goldHighlight: '#E5CA78',
  goldDeep: '#9E7828',
  goldShadow: '#B88E34',
  verifiedEmerald: '#2E9E5B',
  verifiedEmeraldDark: '#1E7E45',
  revokedCrimson: '#DC2626',
  revokedCrimsonDark: '#991B1B',
  qrDark: '#1A0D33',
  paper: '#FFFFFF',
} as const;

export interface GuillocheBorderGeometry {
  purpleWaves: string[];
  goldWaves: string[];
  sideLobesPurple: string[];
  sideLobesGold: string[];
  cornerRosettes: string[];
}

/**
 * Generates woven horizontal, vertical, corner rosette, and mid-edge scalloped
 * guilloché security border paths matching a 1123×794 A4 Landscape certificate.
 */
export function buildGuillocheFramePaths(
  width = CERT_CANVAS_WIDTH,
  height = CERT_FRAME_HEIGHT
): GuillocheBorderGeometry {
  const outerPad = 14;
  const bandCenterOffset = 25; // distance from canvas edge to center of the 22px guilloché ribbon
  const topY = bandCenterOffset;
  const botY = height - bandCenterOffset;
  const leftX = bandCenterOffset;
  const rightX = width - bandCenterOffset;
  const amp = 8.8;

  const hStartX = bandCenterOffset + 12;
  const hEndX = width - bandCenterOffset - 12;
  const hCount = 120;

  const buildHorizWave = (yCenter: number, freq: number, phase: number, amplitude: number): string => {
    const pts: string[] = [];
    for (let i = 0; i <= hCount; i++) {
      const t = i / hCount;
      const x = hStartX + (hEndX - hStartX) * t;
      const y = yCenter + Math.sin(t * Math.PI * freq + phase) * amplitude;
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const vStartY = bandCenterOffset + 12;
  const vEndY = height - bandCenterOffset - 12;
  const vCount = 86;

  const buildVertWave = (xCenter: number, freq: number, phase: number, amplitude: number): string => {
    const pts: string[] = [];
    for (let i = 0; i <= vCount; i++) {
      const t = i / vCount;
      const y = vStartY + (vEndY - vStartY) * t;
      const x = xCenter + Math.sin(t * Math.PI * freq + phase) * amplitude;
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const purpleWaves: string[] = [];
  const goldWaves: string[] = [];

  // Interlocking top & bottom braided guilloché curves
  const hFreq = 46;
  const phasesPurple = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
  const phasesGold = [Math.PI / 3, Math.PI];

  for (const ph of phasesPurple) {
    purpleWaves.push(buildHorizWave(topY, hFreq, ph, amp));
    purpleWaves.push(buildHorizWave(botY, hFreq, ph + 0.4, amp));
  }
  for (const ph of phasesGold) {
    goldWaves.push(buildHorizWave(topY, hFreq, ph, amp * 0.88));
    goldWaves.push(buildHorizWave(botY, hFreq, ph + 0.4, amp * 0.88));
  }

  // Interlocking left & right vertical braided guilloché curves
  const vFreq = 32;
  for (const ph of phasesPurple) {
    purpleWaves.push(buildVertWave(leftX, vFreq, ph, amp));
    purpleWaves.push(buildVertWave(rightX, vFreq, ph + 0.4, amp));
  }
  for (const ph of phasesGold) {
    goldWaves.push(buildVertWave(leftX, vFreq, ph, amp * 0.88));
    goldWaves.push(buildVertWave(rightX, vFreq, ph + 0.4, amp * 0.88));
  }

  // Mid-edge scalloped rosette wave lobes protruding gracefully inward at left & right center
  const sideLobesPurple: string[] = [];
  const sideLobesGold: string[] = [];
  const midY = height / 2;

  const buildSideLobe = (cx: number, inwardSign: 1 | -1, scaleR: number, petals: number, phase: number): string => {
    const pts: string[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = -Math.PI / 2 + t * Math.PI; // -90deg .. +90deg semi-rosette facing inward
      const ripple = 1 + 0.16 * Math.sin(t * Math.PI * petals + phase);
      const rx = scaleR * 0.86 * ripple;
      const ry = scaleR * 1.48 * ripple;
      const x = cx + inwardSign * Math.cos(angle) * rx;
      const y = midY + Math.sin(angle) * ry;
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(' ');
  };

  for (const ring of [18, 28, 38, 48]) {
    sideLobesPurple.push(buildSideLobe(leftX + 10, 1, ring, 14, ring * 0.2));
    sideLobesPurple.push(buildSideLobe(rightX - 10, -1, ring, 14, ring * 0.2));
  }
  for (const ring of [23, 43, 53]) {
    sideLobesGold.push(buildSideLobe(leftX + 10, 1, ring, 12, 0.7));
    sideLobesGold.push(buildSideLobe(rightX - 10, -1, ring, 12, 0.7));
  }

  // 4 Corner Rosette Loops
  const cornerRosettes: string[] = [];
  const cornerCenters: Array<[number, number]> = [
    [outerPad + 11, outerPad + 11],
    [width - outerPad - 11, outerPad + 11],
    [outerPad + 11, height - outerPad - 11],
    [width - outerPad - 11, height - outerPad - 11],
  ];
  for (const [cx, cy] of cornerCenters) {
    cornerRosettes.push(buildRosetteLoopPath(cx, cy, 13.5, 9.2, 10));
    cornerRosettes.push(buildRosetteLoopPath(cx, cy, 8.2, 5.2, 8));
  }

  return {
    purpleWaves,
    goldWaves,
    sideLobesPurple,
    sideLobesGold,
    cornerRosettes,
  };
}

export function buildRosetteLoopPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  petals: number
): string {
  const steps = petals * 6;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = innerR + (outerR - innerR) * (0.5 + 0.5 * Math.cos(a * petals));
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
  }
  pts.push('Z');
  return pts.join(' ');
}

export function buildScallopedCirclePath(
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

/**
 * Generates ultra-faint concentric geometric guilloché medallion rings centered
 * behind the recipient and project text for authentic banknote-paper texture.
 */
export function buildCenterWatermarkRings(cx = 561.5, cy = 415): string[] {
  const paths: string[] = [];
  const radii = [110, 148, 186, 224, 262, 298];
  const steps = 120;

  radii.forEach((baseR, idx) => {
    const pts: string[] = [];
    const petals = 18 + idx * 2;
    const amp = 9 + idx * 1.6;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const r = baseR + Math.sin(a * petals + idx * 0.4) * amp;
      const x = cx + Math.cos(a) * (r * 1.06);
      const y = cy + Math.sin(a) * (r * 0.88);
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
    }
    pts.push('Z');
    paths.push(pts.join(' '));
  });

  return paths;
}

/**
 * Returns concentric 8-point geometric starburst polygon point strings for corners.
 */
export function buildStarburstRings(cx = 54, cy = 54): {
  outerGold: string;
  outerPurple: string;
  midLavender: string;
  innerGold: string;
  corePurple: string;
} {
  const makeStar = (outerR: number, innerR: number, rotOffset = 0): string => {
    const pts: string[] = [];
    for (let i = 0; i < 16; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / 8 - Math.PI / 2 + rotOffset;
      pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  return {
    outerGold: makeStar(48, 21, 0),
    outerPurple: makeStar(41, 18, 0),
    midLavender: makeStar(31, 13.5, Math.PI / 8),
    innerGold: makeStar(22, 9.5, 0),
    corePurple: makeStar(13, 5.5, 0),
  };
}

export function resolveRecipientFontSize(name: string): number {
  const len = String(name || '').trim().length;
  if (len <= 22) return 54;
  if (len <= 28) return 46;
  if (len <= 34) return 40;
  if (len <= 42) return 34;
  return 28;
}

export function formatCertificateIssueDate(rawDate?: string): string {
  const d = rawDate ? new Date(rawDate) : new Date();
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  return safeDate.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function resolveRegistryLabel(projectTitle: string, category?: string): string {
  const cleanTitle = String(projectTitle || '').trim();
  if (cleanTitle && cleanTitle.length <= 24) {
    return cleanTitle.toUpperCase();
  }
  const cleanCategory = String(category || '').trim();
  if (cleanCategory) {
    const upperCat = cleanCategory.toUpperCase();
    if (`${upperCat} REGISTRY`.length <= 25) {
      return `${upperCat} REGISTRY`;
    }
    if (upperCat.length <= 25) {
      return upperCat;
    }
  }
  return 'STEM HARDWARE REGISTRY';
}

export const DEFAULT_CERTIFICATE_TITLE = 'Certificate of Achievement';
export const DEFAULT_CERTIFICATE_BODY = 'successfully built and completed';

export function splitCertificateTitle(rawTitle?: string): {
  fullTitle: string;
  heading: string;
  subtitle: string;
} {
  const clean = String(rawTitle || '').replace(/\s+/g, ' ').trim();
  const fullTitle = clean || DEFAULT_CERTIFICATE_TITLE;
  const match = fullTitle.match(/^(certificate)\s+(.+)$/i);
  if (match) {
    return {
      fullTitle,
      heading: 'Certificate',
      subtitle: match[2].trim(),
    };
  }
  return {
    fullTitle,
    heading: fullTitle,
    subtitle: '',
  };
}

export function composeCertificateBodyClause(rawBody?: string): string {
  let text = String(rawBody || '').replace(/\s+/g, ' ').trim();
  if (!text) return DEFAULT_CERTIFICATE_BODY;
  text = text.replace(/^this is to certify that\s+/i, '');
  text = text.replace(/^has\s+been\s+awarded\s+this\s+certificate\s+in\s+recognition\s+of\s+/i, '');
  text = text
    .replace(/\s*\.+\s*$/, '')
    .replace(/\s*\[?(?:project|kit)\s*name\]?\s*$/i, '')
    .replace(/\s*\.+\s*$/, '')
    .trim();
  return text || DEFAULT_CERTIFICATE_BODY;
}

export interface ResolvedCertificateDisplay {
  certificateId: string;
  certificateTitle: string;
  titleHeading: string;
  titleSubtitle: string;
  bodyStatement: string;
  recipientName: string;
  recipientFontSize: number;
  projectTitle: string;
  issuerName: string;
  formattedIssueDate: string;
  issueYear: number;
  registryLabel: string;
  verificationUrl: string;
  microVerifyUrl: string;
  isRevoked: boolean;
  skills: string[];
  signatories: CertificateSignatory[];
}

export function resolveCertificateDisplayFields(
  certificate: Partial<Certificate> & Record<string, any>,
  options: {
    verificationUrl?: string;
    overrideSignatories?: CertificateSignatory[];
    signatories?: CertificateSignatory[];
    settings?: CertificateSettings;
  } = {}
): ResolvedCertificateDisplay {
  const certificateId = String(certificate.certificateId || certificate.id || 'CL-CERT-2026-000000').trim();
  const rawTitle = String(
    options.settings?.certificateTitle ?? certificate.certificateTitle ?? ''
  ).trim();
  const titleParts = splitCertificateTitle(rawTitle);
  const rawBody = String(
    options.settings?.bodyStatement ?? certificate.bodyStatement ?? ''
  ).trim();
  const bodyStatement = composeCertificateBodyClause(rawBody);

  const recipientName = String(
    certificate.studentNameSnapshot ||
      certificate.recipientName ||
      certificate.studentName ||
      'Verified Student'
  ).trim();

  const projectTitle = String(
    certificate.projectNameSnapshot ||
      certificate.projectTitle ||
      'STEM Hardware Engineering Project'
  ).trim();

  const rawIssuer = String(
    certificate.issuerName ||
      options.settings?.issuerName ||
      `${DEFAULT_BRAND_NAME} (by Origlena)`
  )
    .replace(/Origlena Labs/gi, 'Origlena')
    .trim();
  const issuerName = rawIssuer || 'CraftoLearn (by Origlena)';

  const issuedDateObj = certificate.issuedAt ? new Date(certificate.issuedAt) : new Date();
  const safeIssuedDateObj = Number.isNaN(issuedDateObj.getTime()) ? new Date() : issuedDateObj;
  const issueYear = safeIssuedDateObj.getFullYear();
  const formattedIssueDate = formatCertificateIssueDate(safeIssuedDateObj.toISOString());

  const canonicalOrigin = 'https://www.craftolearn.in';
  const rawVerifyUrl = String(options.verificationUrl || certificate.verificationUrl || '').trim();
  const verificationUrl =
    rawVerifyUrl && rawVerifyUrl.startsWith('http')
      ? rawVerifyUrl
      : `${canonicalOrigin}/verify-certificate/${certificateId}`;

  const microVerifyUrl = `craftolearn.in/verify/${certificateId}`;
  const isRevoked = String(certificate.status || '').toLowerCase() === 'revoked';

  const registryLabel = resolveRegistryLabel(
    projectTitle,
    certificate.projectCategory || certificate.category
  );

  const rawSkills = Array.isArray(certificate.projectSkills)
    ? certificate.projectSkills
    : Array.isArray(certificate.skills)
      ? certificate.skills
      : [];
  const skills = rawSkills
    .map((s: unknown) => String(s || '').trim())
    .filter(Boolean)
    .slice(0, 4);

  const settingsSignatories = options.settings
    ? [options.settings.signatory1, options.settings.signatory2].filter(Boolean)
    : undefined;

  const certRecordSignatories = [certificate.signatory1, certificate.signatory2].filter(Boolean);

  const candidateSignatories: CertificateSignatory[] =
    options.overrideSignatories && options.overrideSignatories.length > 0
      ? options.overrideSignatories
      : options.signatories && options.signatories.length > 0
        ? options.signatories
        : settingsSignatories && settingsSignatories.length > 0
          ? settingsSignatories
          : Array.isArray(certificate.signatoriesSnapshot) && certificate.signatoriesSnapshot.length > 0
            ? certificate.signatoriesSnapshot
            : certRecordSignatories.length > 0
              ? certRecordSignatories
              : [
                  {
                    id: 'signatory_1',
                    name: String(certificate.approvedBy || 'Jarjish Alam').trim(),
                    designation: 'Founder',
                    title: 'Founder',
                    organization: DEFAULT_BRAND_NAME,
                    signatureUrl: '',
                    enabled: true,
                  },
                ];

  const activeSignatories = candidateSignatories
    .filter((s) => s && s.enabled !== false && String(s.name || '').trim().length > 0)
    .slice(0, 2);

  const finalSignatories =
    activeSignatories.length > 0
      ? activeSignatories
      : [
          {
            id: 'signatory_1',
            name: String(certificate.approvedBy || 'Jarjish Alam').trim(),
            designation: 'Founder',
            title: 'Founder',
            organization: DEFAULT_BRAND_NAME,
            signatureUrl: '',
            enabled: true,
          },
        ];

  return {
    certificateId,
    certificateTitle: titleParts.fullTitle,
    titleHeading: titleParts.heading,
    titleSubtitle: titleParts.subtitle,
    bodyStatement,
    recipientName,
    recipientFontSize: resolveRecipientFontSize(recipientName),
    projectTitle,
    issuerName,
    formattedIssueDate,
    issueYear,
    registryLabel,
    verificationUrl,
    microVerifyUrl,
    isRevoked,
    skills,
    signatories: finalSignatories,
  };
}
