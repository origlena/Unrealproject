import { ApiError, apiRequest } from '../lib/api';
import { storeGet, storeList, storeSet } from '../lib/supabaseStore';
import { Certificate, PublicCertificateVerification, CertificateSettings } from '../types';

const CERTIFICATES_COLLECTION = 'certificates';
const SETTINGS_COLLECTION = 'site_content';
const CERT_SETTINGS_DOC = 'certificate_config';

export const DEFAULT_CERTIFICATE_SETTINGS: CertificateSettings = {
  signatory1: {
    id: 'signatory_1',
    name: 'P. Sengupta',
    designation: 'Lead Hardware Mentor',
    organization: 'CraftoLearn STEM Labs',
    signatureUrl: '',
    enabled: true,
  },
  signatory2: {
    id: 'signatory_2',
    name: 'Dr. A. Sharma',
    designation: 'Academic Director',
    organization: 'Technical Evaluation Board',
    signatureUrl: '',
    enabled: true,
  },
};

/**
 * Generates an authentic, secure Certificate ID in format: CL-CERT-YYYY-XXXXXX
 * e.g., CL-CERT-2026-N8P4K2
 */
export function generateCertificateId(year: number = new Date().getFullYear()): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let randomPart = '';
  for (let i = 0; i < 6; i++) {
    const randIndex = Math.floor(Math.random() * chars.length);
    randomPart += chars[randIndex];
  }
  return `CL-CERT-${year}-${randomPart}`;
}

export const certificateService = {
  /**
   * Fetches certificate configuration and active signatories from Supabase.
   */
  async getCertificateSettings(): Promise<CertificateSettings> {
    try {
      const data = await storeGet<any>(SETTINGS_COLLECTION, CERT_SETTINGS_DOC);
      if (data) {
        return {
          signatory1: {
            id: 'signatory_1',
            name: data.signatory1?.name || DEFAULT_CERTIFICATE_SETTINGS.signatory1.name,
            designation: data.signatory1?.designation || DEFAULT_CERTIFICATE_SETTINGS.signatory1.designation,
            organization: data.signatory1?.organization || DEFAULT_CERTIFICATE_SETTINGS.signatory1.organization,
            signatureUrl: data.signatory1?.signatureUrl || '',
            enabled: data.signatory1?.enabled ?? true,
          },
          signatory2: {
            id: 'signatory_2',
            name: data.signatory2?.name || DEFAULT_CERTIFICATE_SETTINGS.signatory2.name,
            designation: data.signatory2?.designation || DEFAULT_CERTIFICATE_SETTINGS.signatory2.designation,
            organization: data.signatory2?.organization || DEFAULT_CERTIFICATE_SETTINGS.signatory2.organization,
            signatureUrl: data.signatory2?.signatureUrl || '',
            enabled: data.signatory2?.enabled ?? true,
          },
          updatedAt: data.updatedAt || undefined,
          updatedBy: data.updatedBy || undefined,
        };
      }
      return DEFAULT_CERTIFICATE_SETTINGS;
    } catch (err) {
      console.warn('Error fetching certificate settings, using defaults:', err);
      return DEFAULT_CERTIFICATE_SETTINGS;
    }
  },

  /**
   * Saves updated certificate signatories and configuration to Supabase.
   */
  async saveCertificateSettings(
    settings: CertificateSettings,
    adminEmail?: string
  ): Promise<CertificateSettings> {
    const nowIso = new Date().toISOString();
    const payload = {
      signatory1: {
        id: 'signatory_1',
        name: (settings.signatory1.name || '').trim(),
        designation: (settings.signatory1.designation || '').trim(),
        organization: (settings.signatory1.organization || '').trim(),
        signatureUrl: settings.signatory1.signatureUrl || '',
        enabled: Boolean(settings.signatory1.enabled),
      },
      signatory2: {
        id: 'signatory_2',
        name: (settings.signatory2.name || '').trim(),
        designation: (settings.signatory2.designation || '').trim(),
        organization: (settings.signatory2.organization || '').trim(),
        signatureUrl: settings.signatory2.signatureUrl || '',
        enabled: Boolean(settings.signatory2.enabled),
      },
      updatedAt: nowIso,
      updatedBy: adminEmail || 'Admin',
    };

    await storeSet(SETTINGS_COLLECTION, CERT_SETTINGS_DOC, payload, true);
    return {
      ...settings,
      updatedAt: nowIso,
      updatedBy: adminEmail || 'Admin',
    };
  },

  /**
   * Issues or retrieves an official CraftoLearn Certificate upon Admin approval.
   * Uses the dedicated server-authoritative issuance endpoint.
   */
  async issueCertificate(params: {
    userId: string;
    userEmail: string;
    userName: string;
    projectId: string;
    projectTitle: string;
    projectSlug: string;
    projectCategory?: string;
    projectDifficulty?: string;
    projectDescription?: string;
    projectSkills?: string[];
    projectKitComponents?: string[];
    hoursEstimate?: string;
    submissionId: string;
    approvedBy: string;
  }): Promise<Certificate> {
    if (!params.userId || !params.projectId) {
      throw new Error('Missing required user or project ID for certificate issuance.');
    }

    const res = await apiRequest<{ certificate: any }>('/api/admin/certificates/issue', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify({
        studentId: params.userId,
        studentName: params.userName,
        studentEmail: params.userEmail,
        projectId: params.projectId,
        projectTitle: params.projectTitle,
        category: params.projectCategory,
        submissionId: params.submissionId,
        instructorName: params.approvedBy,
      }),
    });

    const created = res.certificate;
    return this.mapDocToCertificate(created.certificateId || created.id, {
      ...created,
      studentNameSnapshot: created.studentName || params.userName,
      projectNameSnapshot: created.projectTitle || params.projectTitle,
      projectSlug: params.projectSlug,
      projectCategory: created.category || params.projectCategory,
      projectDifficulty: params.projectDifficulty,
      projectDescription: params.projectDescription,
      projectSkills: params.projectSkills,
      projectKitComponents: params.projectKitComponents,
      hoursEstimate: params.hoursEstimate,
      issuedAt: created.issueDate || created.createdAt,
      approvedBy: params.approvedBy,
      status: created.status === 'revoked' ? 'revoked' : 'active',
    });
  },

  async revokeCertificate(certificateId: string, reason: string): Promise<void> {
    await apiRequest('/api/admin/certificates/revoke', {
      method: 'POST',
      authRequired: true,
      body: JSON.stringify({ certificateId, reason }),
    });
  },

  /**
   * Retrieves an issued certificate for a specific user and project.
   */
  async getProjectCertificate(userId: string, projectId: string): Promise<Certificate | null> {
    if (!userId || !projectId) return null;
    try {
      const items = await storeList<any>(CERTIFICATES_COLLECTION, { authRequired: true });
      const found = items.find(
        (c) =>
          (c.userId === userId || c.studentId === userId) &&
          c.projectId === projectId
      );
      return found ? this.mapDocToCertificate(found.id, found) : null;
    } catch (error) {
      console.error('Error fetching project certificate:', error);
      return null;
    }
  },

  /**
   * Retrieves all certificates issued to a specific authenticated user.
   */
  async getUserCertificates(userId: string): Promise<Certificate[]> {
    if (!userId) return [];
    try {
      const items = await storeList<any>(CERTIFICATES_COLLECTION, { authRequired: true });
      return items
        .filter((d) => d.userId === userId || d.studentId === userId)
        .map((d) => this.mapDocToCertificate(d.id, d))
        .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
    } catch (error) {
      console.error('Error fetching user certificates:', error);
      return [];
    }
  },

  /**
   * Retrieves a certificate record by its unique Certificate ID (ORI-CERT-* or legacy CL-CERT-*).
   */
  async getCertificateByCertificateId(certificateId: string): Promise<Certificate | null> {
    if (!certificateId) return null;
    const cleanId = certificateId.trim().toUpperCase();
    try {
      const res = await apiRequest<{ certificate: any }>(
        `/api/certificates/verify/${encodeURIComponent(cleanId)}`
      );
      if (res?.certificate) {
        return this.mapDocToCertificate(res.certificate.id || cleanId, {
          ...res.certificate,
          studentNameSnapshot: res.certificate.studentName,
          projectNameSnapshot: res.certificate.projectTitle,
          projectCategory: res.certificate.category,
          issuedAt: res.certificate.issueDate,
          status: res.certificate.status === 'revoked' ? 'revoked' : 'active',
        });
      }
      return null;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null;
      }
      console.error('Error fetching certificate by ID:', error);
      throw error;
    }
  },

  /**
   * Public Certificate Verification.
   * Returns ONLY non-sensitive, verified credential data.
   */
  async verifyCertificate(certificateId: string): Promise<PublicCertificateVerification> {
    const verifiedAt = new Date().toISOString();
    if (!certificateId || !certificateId.trim()) {
      return {
        isValid: false,
        status: 'NOT_FOUND',
        verifiedAt,
        message: 'Please provide a valid Certificate ID to verify.',
      };
    }

    const cleanId = certificateId.trim().toUpperCase();

    try {
      const cert = await this.getCertificateByCertificateId(cleanId);
      if (!cert) {
        return {
          isValid: false,
          status: 'NOT_FOUND',
          verifiedAt,
          message: `Certificate "${cleanId}" was not found in the CraftoLearn credential registry.`,
        };
      }

      if (cert.status === 'revoked') {
        return {
          isValid: false,
          certificateId: cert.certificateId,
          studentName: cert.studentNameSnapshot,
          projectName: cert.projectNameSnapshot,
          projectCategory: cert.projectCategory,
          projectDifficulty: cert.projectDifficulty,
          projectSkills: cert.projectSkills,
          projectDescription: cert.projectDescription,
          issuedAt: cert.issuedAt,
          status: 'REVOKED',
          projectSlug: cert.projectSlug,
          verifiedAt,
          message: 'This certificate was previously issued but has since been revoked.',
        };
      }

      return {
        isValid: true,
        certificateId: cert.certificateId,
        studentName: cert.studentNameSnapshot,
        projectName: cert.projectNameSnapshot,
        projectCategory: cert.projectCategory,
        projectDifficulty: cert.projectDifficulty,
        projectSkills: cert.projectSkills,
        projectDescription: cert.projectDescription,
        issuedAt: cert.issuedAt,
        status: 'VERIFIED',
        projectSlug: cert.projectSlug,
        verifiedAt,
        message: 'This is an authentic, verified CraftoLearn STEM Achievement Certificate.',
      };
    } catch (error) {
      console.error('Error verifying certificate:', error);
      return {
        isValid: false,
        status: 'ERROR',
        verifiedAt,
        message: 'The credential registry is temporarily unavailable. Please try again later.',
      };
    }
  },

  /**
   * Retrieves all certificates for Admin oversight.
   */
  async getAllCertificates(): Promise<Certificate[]> {
    try {
      const items = await storeList<any>(CERTIFICATES_COLLECTION, { authRequired: true });
      return items
        .map((d) => this.mapDocToCertificate(d.id, d))
        .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
    } catch (error) {
      console.error('Error fetching all certificates:', error);
      return [];
    }
  },

  /**
   * Helper to safely map a stored certificate record to a Certificate interface.
   */
  mapDocToCertificate(id: string, data: any): Certificate {
    return {
      id,
      certificateId: data.certificateId || id,
      userId: data.userId || data.studentId || '',
      userEmail: data.userEmail || data.studentEmail || '',
      projectId: data.projectId || '',
      submissionId: data.submissionId || '',
      studentNameSnapshot: data.studentNameSnapshot || data.studentName || data.userName || 'Student Maker',
      projectNameSnapshot: data.projectNameSnapshot || data.projectTitle || 'STEM Project',
      projectSlug: data.projectSlug || '',
      projectCategory: data.projectCategory || data.category || '',
      projectDifficulty: data.projectDifficulty || '',
      projectDescription: data.projectDescription || '',
      projectSkills: Array.isArray(data.projectSkills) ? data.projectSkills : undefined,
      projectKitComponents: Array.isArray(data.projectKitComponents) ? data.projectKitComponents : undefined,
      hoursEstimate: data.hoursEstimate || undefined,
      issuedAt: data.issuedAt || data.issueDate || new Date().toISOString(),
      approvedBy: data.approvedBy || data.instructorName || 'CraftoLearn Academic Review Board',
      verificationId: data.verificationId || data.certificateId || id,
      status: data.status === 'revoked' ? 'revoked' : 'active',
      signatoriesSnapshot: Array.isArray(data.signatoriesSnapshot) ? data.signatoriesSnapshot : undefined,
      createdAt: data.createdAt || new Date().toISOString(),
      updatedAt: data.updatedAt || new Date().toISOString(),
    };
  },
};
