import crypto from 'node:crypto';
import { requireSupabaseAdmin } from './supabaseAdmin.js';

export const DEFAULT_ISSUER_NAME = 'CraftoLearn by Origlena';
export const DEFAULT_ISSUER_TAGLINE = 'Hands-On STEM & DIY Electronics Lab';
export const DEFAULT_CERTIFICATE_PREFIX = 'CL-CERT';
export const DEFAULT_CERTIFICATE_TITLE = 'Certificate of Achievement';
export const DEFAULT_CERTIFICATE_BODY = 'successfully built and completed';
const CANONICAL_PUBLIC_ORIGIN = 'https://www.craftolearn.in';

export interface CertificateSignatorySnapshot {
  id: string;
  name: string;
  title: string;
  designation: string;
  organization?: string;
  signatureUrl: string;
  enabled: boolean;
}

export interface CertificateConfig {
  issuerName: string;
  issuerTagline: string;
  certificatePrefix: string;
  certificateTitle: string;
  bodyStatement: string;
  signatory1: CertificateSignatorySnapshot;
  signatory2: CertificateSignatorySnapshot;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_CERTIFICATE_CONFIG: CertificateConfig = {
  issuerName: DEFAULT_ISSUER_NAME,
  issuerTagline: DEFAULT_ISSUER_TAGLINE,
  certificatePrefix: DEFAULT_CERTIFICATE_PREFIX,
  certificateTitle: DEFAULT_CERTIFICATE_TITLE,
  bodyStatement: DEFAULT_CERTIFICATE_BODY,
  signatory1: {
    id: 'signatory_1',
    name: 'Jarjish Alam',
    title: 'Founder',
    designation: 'Founder',
    organization: 'CraftoLearn by Origlena',
    signatureUrl: '',
    enabled: true,
  },
  signatory2: {
    id: 'signatory_2',
    name: '',
    title: '',
    designation: '',
    organization: '',
    signatureUrl: '',
    enabled: false,
  },
};

function sanitizePrefix(raw?: unknown): string {
  const cleaned = String(raw || DEFAULT_CERTIFICATE_PREFIX)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .replace(/^-+|-+$/g, '')
    .slice(0, 16);
  return cleaned || DEFAULT_CERTIFICATE_PREFIX;
}

function sanitizeSafeUrl(raw?: unknown): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (val.startsWith('https://') || val.startsWith('http://') || val.startsWith('data:image/png;base64,')) {
    return val;
  }
  return '';
}

function normalizeSignatory(
  raw: any,
  fallback: CertificateSignatorySnapshot,
  id: 'signatory_1' | 'signatory_2'
): CertificateSignatorySnapshot {
  const title = raw?.title !== undefined || raw?.designation !== undefined
    ? String(raw?.title ?? raw?.designation ?? '').trim()
    : fallback.title;
  const name = raw?.name !== undefined ? String(raw.name).trim() : fallback.name;
  const organization = raw?.organization !== undefined
    ? String(raw.organization).trim()
    : String(fallback.organization || '').trim();
  const hasName = name.length > 0;
  return {
    id,
    name,
    title,
    designation: title,
    organization,
    signatureUrl: sanitizeSafeUrl(raw?.signatureUrl),
    enabled: raw?.enabled === undefined ? (fallback.enabled && hasName) : Boolean(raw.enabled) && hasName,
  };
}

export function normalizeCertificateConfig(raw: any): CertificateConfig {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_CERTIFICATE_CONFIG;
  }
  const source = raw.data && typeof raw.data === 'object' ? raw.data : raw;
  return {
    issuerName: String(source.issuerName || DEFAULT_ISSUER_NAME)
      .replace(/Origlena Labs/gi, 'Origlena')
      .trim() || DEFAULT_ISSUER_NAME,
    issuerTagline: String(source.issuerTagline || DEFAULT_ISSUER_TAGLINE).trim(),
    certificatePrefix: sanitizePrefix(source.certificatePrefix),
    certificateTitle: String(source.certificateTitle || DEFAULT_CERTIFICATE_TITLE).trim() || DEFAULT_CERTIFICATE_TITLE,
    bodyStatement: String(source.bodyStatement || DEFAULT_CERTIFICATE_BODY).trim() || DEFAULT_CERTIFICATE_BODY,
    signatory1: normalizeSignatory(source.signatory1, DEFAULT_CERTIFICATE_CONFIG.signatory1, 'signatory_1'),
    signatory2: normalizeSignatory(source.signatory2, DEFAULT_CERTIFICATE_CONFIG.signatory2, 'signatory_2'),
    updatedAt: typeof source.updatedAt === 'string' ? source.updatedAt : undefined,
    updatedBy: typeof source.updatedBy === 'string' ? source.updatedBy : undefined,
  };
}

export async function loadCertificateConfig(supabaseOverride?: any): Promise<CertificateConfig> {
  try {
    const supabase = supabaseOverride || requireSupabaseAdmin();
    const { data, error } = await supabase
      .from('site_content')
      .select('id, data')
      .eq('id', 'certificate_config')
      .maybeSingle();
    if (error || !data) {
      return DEFAULT_CERTIFICATE_CONFIG;
    }
    return normalizeCertificateConfig(data.data || data);
  } catch {
    return DEFAULT_CERTIFICATE_CONFIG;
  }
}

export function generateCertificateId(prefix: string = DEFAULT_CERTIFICATE_PREFIX): string {
  const safePrefix = sanitizePrefix(prefix);
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `${safePrefix}-${year}-${suffix}`;
}

export function sanitizePublicCertificate(certId: string, data: Record<string, any>) {
  const safeCertId = String(data.certificateId || certId).trim().toUpperCase();
  const statusRaw = String(data.status || 'active').toLowerCase();
  const normalizedStatus = statusRaw === 'revoked' ? 'revoked' : statusRaw === 'issued' ? 'issued' : 'active';

  const sig1 = data.signatory1
    ? normalizeSignatory(data.signatory1, DEFAULT_CERTIFICATE_CONFIG.signatory1, 'signatory_1')
    : Array.isArray(data.signatoriesSnapshot) && data.signatoriesSnapshot[0]
      ? normalizeSignatory(data.signatoriesSnapshot[0], DEFAULT_CERTIFICATE_CONFIG.signatory1, 'signatory_1')
      : undefined;

  const sig2 = data.signatory2
    ? normalizeSignatory(data.signatory2, DEFAULT_CERTIFICATE_CONFIG.signatory2, 'signatory_2')
    : Array.isArray(data.signatoriesSnapshot) && data.signatoriesSnapshot[1]
      ? normalizeSignatory(data.signatoriesSnapshot[1], DEFAULT_CERTIFICATE_CONFIG.signatory2, 'signatory_2')
      : undefined;

  const signatoriesSnapshot = [sig1, sig2].filter(Boolean) as CertificateSignatorySnapshot[];

  const skills = Array.isArray(data.skills)
    ? data.skills.map((s: unknown) => String(s || '').trim()).filter(Boolean)
    : Array.isArray(data.projectSkills)
      ? data.projectSkills.map((s: unknown) => String(s || '').trim()).filter(Boolean)
      : [];

  const issuerName = String(data.issuerName || data.organizationName || DEFAULT_ISSUER_NAME)
    .replace(/Origlena Labs/gi, 'Origlena')
    .trim();

  const rawStudentName = String(data.recipientName || data.studentName || data.studentNameSnapshot || 'Student Maker').trim();
  const safeStudentName = rawStudentName.includes('@') ? 'Student Maker' : rawStudentName || 'Student Maker';

  // Strictly NO private recipient email, phone, address, or raw userId leaked publicly
  return {
    id: safeCertId,
    certificateId: safeCertId,
    studentName: safeStudentName,
    recipientName: safeStudentName,
    projectTitle: String(data.projectTitle || data.projectNameSnapshot || 'STEM Hardware Project').trim(),
    projectId: String(data.projectId || '').trim(),
    projectSlug: String(data.projectSlug || '').trim(),
    category: String(data.category || data.projectCategory || '').trim(),
    projectDifficulty: String(data.projectDifficulty || '').trim(),
    projectDescription: String(data.projectDescription || '').trim(),
    skills,
    projectSkills: skills,
    issueDate: String(data.issuedAt || data.issueDate || data.createdAt || ''),
    issuedAt: String(data.issuedAt || data.issueDate || data.createdAt || ''),
    status: normalizedStatus,
    instructorName: String(data.instructorName || sig1?.name || '').trim(),
    organizationName: issuerName,
    issuerName,
    issuerTagline: String(data.issuerTagline || DEFAULT_ISSUER_TAGLINE).trim(),
    certificateTitle: String(data.certificateTitle || DEFAULT_CERTIFICATE_TITLE).trim() || DEFAULT_CERTIFICATE_TITLE,
    bodyStatement: String(data.bodyStatement || DEFAULT_CERTIFICATE_BODY).trim() || DEFAULT_CERTIFICATE_BODY,
    verificationUrl: String(
      data.verificationUrl || `${CANONICAL_PUBLIC_ORIGIN}/verify-certificate/${safeCertId}`
    ).trim(),
    ...(sig1 ? { signatory1: sig1 } : {}),
    ...(sig2 ? { signatory2: sig2 } : {}),
    ...(signatoriesSnapshot.length > 0 ? { signatoriesSnapshot } : {}),
    revokedAt: data.revokedAt || null,
    revocationReason: normalizedStatus === 'revoked' ? data.revocationReason || null : null,
  };
}

export async function issueCertificateServer(params: {
  issuedByUid: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  projectId: string;
  projectTitle: string;
  projectSlug?: string;
  category?: string;
  projectDifficulty?: string;
  projectDescription?: string;
  skills?: string[];
  instructorName?: string;
  organizationName?: string;
  submissionId?: string;
  supabaseOverride?: any;
}) {
  const supabase = params.supabaseOverride || requireSupabaseAdmin();

  if (!params.studentId || !params.studentName || !params.projectId || !params.projectTitle) {
    throw Object.assign(
      new Error('studentId, studentName, projectId, and projectTitle are required.'),
      { status: 400 }
    );
  }

  const config = await loadCertificateConfig(supabase);
  const certificateId = generateCertificateId(config.certificatePrefix);
  const nowIso = new Date().toISOString();
  const verificationUrl = `${CANONICAL_PUBLIC_ORIGIN}/verify-certificate/${certificateId}`;
  const issuerName = (params.organizationName || config.issuerName || DEFAULT_ISSUER_NAME)
    .replace(/Origlena Labs/gi, 'Origlena')
    .trim();
  const skills = Array.isArray(params.skills) && params.skills.length > 0
    ? params.skills.map((s) => String(s || '').trim()).filter(Boolean)
    : ['Circuit Wiring & Pinout', 'Microcontroller Programming', 'Sensor Testing & Calibration', 'Hardware Build Verification'];

  const signatoriesSnapshot = [
    config.signatory1.enabled ? config.signatory1 : null,
    config.signatory2.enabled ? config.signatory2 : null,
  ].filter(Boolean) as CertificateSignatorySnapshot[];

  const record = {
    id: certificateId,
    certificateId,
    userId: params.studentId,
    studentId: params.studentId,
    studentName: params.studentName.trim(),
    recipientName: params.studentName.trim(),
    studentNameSnapshot: params.studentName.trim(),
    studentEmail: (params.studentEmail || '').trim().toLowerCase(),
    recipientEmail: (params.studentEmail || '').trim().toLowerCase(),
    projectId: params.projectId.trim(),
    projectSlug: (params.projectSlug || params.projectId || '').trim(),
    projectTitle: params.projectTitle.trim(),
    projectNameSnapshot: params.projectTitle.trim(),
    category: (params.category || 'STEM & Robotics').trim(),
    projectCategory: (params.category || 'STEM & Robotics').trim(),
    projectDifficulty: (params.projectDifficulty || '').trim(),
    projectDescription: (params.projectDescription || '').trim(),
    skills,
    projectSkills: skills,
    submissionId: params.submissionId || null,
    instructorName: (params.instructorName || config.signatory1.name || '').trim(),
    organizationName: issuerName,
    issuerName,
    issuerTagline: config.issuerTagline,
    certificateTitle: config.certificateTitle,
    bodyStatement: config.bodyStatement,
    signatory1: config.signatory1,
    signatory2: config.signatory2,
    signatoriesSnapshot,
    verificationUrl,
    issueDate: nowIso,
    issuedAt: nowIso,
    status: 'active',
    issuedBy: params.issuedByUid,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const { error } = await supabase.from('certificates').insert({
    id: certificateId,
    certificate_id: certificateId,
    user_id: params.studentId,
    project_id: params.projectId.trim(),
    submission_id: params.submissionId || null,
    status: 'active',
    data: record,
  });

  if (error) throw error;
  return record;
}

export async function revokeCertificateServer(params: {
  certificateId: string;
  revokedByUid: string;
  reason?: string;
  supabaseOverride?: any;
}) {
  const supabase = params.supabaseOverride || requireSupabaseAdmin();
  const cleanId = String(params.certificateId || '').trim().toUpperCase();
  if (!cleanId) {
    throw Object.assign(new Error('certificateId is required.'), { status: 400 });
  }

  let { data: row, error } = await supabase
    .from('certificates')
    .select('*')
    .eq('id', cleanId)
    .maybeSingle();

  if (error) throw error;
  if (!row) {
    const alt = await supabase
      .from('certificates')
      .select('*')
      .eq('certificate_id', cleanId)
      .maybeSingle();
    if (alt.error) throw alt.error;
    row = alt.data;
  }
  if (!row) {
    throw Object.assign(new Error('Certificate not found.'), { status: 404 });
  }

  const nowIso = new Date().toISOString();
  const nextData = {
    ...(row.data || {}),
    status: 'revoked',
    revokedAt: nowIso,
    revokedBy: params.revokedByUid,
    revocationReason: (params.reason || 'Revoked by administrator').trim(),
    updatedAt: nowIso,
  };

  const { error: updErr } = await supabase
    .from('certificates')
    .update({ status: 'revoked', data: nextData })
    .eq('id', row.id);
  if (updErr) throw updErr;

  return { id: row.id, ...nextData };
}

export async function verifyCertificateServer(certificateId: string, supabaseOverride?: any) {
  const supabase = supabaseOverride || requireSupabaseAdmin();
  const cleanId = String(certificateId || '').trim().toUpperCase();
  if (!cleanId) return null;

  let { data: row, error } = await supabase
    .from('certificates')
    .select('id, status, data')
    .eq('id', cleanId)
    .maybeSingle();

  if (error) throw error;
  if (!row) {
    const alt = await supabase
      .from('certificates')
      .select('id, status, data')
      .eq('certificate_id', cleanId)
      .maybeSingle();
    if (alt.error) throw alt.error;
    row = alt.data;
  }
  if (!row) return null;

  return sanitizePublicCertificate(row.id, { ...(row.data || {}), status: row.status });
}

export async function listUserCertificatesServer(userId: string, supabaseOverride?: any) {
  const supabase = supabaseOverride || requireSupabaseAdmin();
  const { data: rows, error } = await supabase
    .from('certificates')
    .select('id, certificate_id, user_id, project_id, submission_id, status, data, created_at, updated_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;

  return (rows || []).map((row: any) =>
    sanitizePublicCertificate(row.id, {
      ...(row.data || {}),
      id: row.id,
      certificateId: row.certificate_id || row.id,
      projectId: row.project_id || row.data?.projectId || '',
      status: row.status || row.data?.status || 'active',
      createdAt: row.created_at || row.data?.createdAt || '',
    })
  );
}
