import crypto from 'node:crypto';
import { requireSupabaseAdmin } from './supabaseAdmin.js';

export function generateCertificateId(): string {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `ORI-CERT-${year}-${suffix}`;
}

export function sanitizePublicCertificate(certId: string, data: Record<string, any>) {
  return {
    id: certId,
    certificateId: data.certificateId || certId,
    studentName: data.studentName || 'Student',
    projectTitle: data.projectTitle || 'STEM Project',
    projectId: data.projectId || '',
    category: data.category || '',
    issueDate: data.issueDate || data.createdAt || '',
    status: data.status || 'issued',
    instructorName: data.instructorName || '',
    organizationName: data.organizationName || 'CraftoLearn',
    revokedAt: data.revokedAt || null,
    revocationReason: data.status === 'revoked' ? data.revocationReason || null : null,
  };
}

export async function issueCertificateServer(params: {
  issuedByUid: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  projectId: string;
  projectTitle: string;
  category?: string;
  instructorName?: string;
  organizationName?: string;
  submissionId?: string;
}) {
  const supabase = requireSupabaseAdmin();

  if (!params.studentId || !params.studentName || !params.projectId || !params.projectTitle) {
    throw Object.assign(
      new Error('studentId, studentName, projectId, and projectTitle are required.'),
      { status: 400 }
    );
  }

  const certificateId = generateCertificateId();
  const nowIso = new Date().toISOString();

  const record = {
    id: certificateId,
    certificateId,
    userId: params.studentId,
    studentId: params.studentId,
    studentName: params.studentName.trim(),
    studentEmail: (params.studentEmail || '').trim().toLowerCase(),
    projectId: params.projectId.trim(),
    projectTitle: params.projectTitle.trim(),
    category: (params.category || 'STEM & Robotics').trim(),
    submissionId: params.submissionId || null,
    instructorName: (params.instructorName || '').trim(),
    organizationName: (params.organizationName || 'CraftoLearn').trim(),
    issueDate: nowIso,
    status: 'issued',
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
    status: 'issued',
    data: record,
  });

  if (error) throw error;
  return record;
}

export async function revokeCertificateServer(params: {
  certificateId: string;
  revokedByUid: string;
  reason?: string;
}) {
  const supabase = requireSupabaseAdmin();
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

export async function verifyCertificateServer(certificateId: string) {
  const supabase = requireSupabaseAdmin();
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
