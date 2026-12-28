import { Certificate } from '../types';

export const CANONICAL_CERTIFICATE_ORIGIN = 'https://www.craftolearn.in';

export function buildCanonicalVerificationUrl(certificateId: string): string {
  return `${CANONICAL_CERTIFICATE_ORIGIN}/verify-certificate/${encodeURIComponent(
    certificateId.trim()
  )}`;
}

export function buildLinkedInPostUrl(certificate: Certificate): string {
  const verifyUrl =
    certificate.verificationUrl || buildCanonicalVerificationUrl(certificate.certificateId);
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(verifyUrl)}`;
}

export function buildLinkedInAddToProfileUrl(certificate: Certificate): string {
  const verifyUrl =
    certificate.verificationUrl || buildCanonicalVerificationUrl(certificate.certificateId);
  const issuedDate = certificate.issuedAt ? new Date(certificate.issuedAt) : new Date();
  const validDate = Number.isFinite(issuedDate.getTime()) ? issuedDate : new Date();
  const issueYear = String(validDate.getUTCFullYear());
  const issueMonth = String(validDate.getUTCMonth() + 1);
  const certName = certificate.projectNameSnapshot || 'CraftoLearn Hardware Engineering Kit';
  const orgName = certificate.issuerName || 'CraftoLearn by Origlena';

  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: certName,
    organizationName: orgName,
    issueYear,
    issueMonth,
    certUrl: verifyUrl,
    certId: certificate.certificateId,
  });

  return `https://www.linkedin.com/profile/add?${params.toString()}`;
}
