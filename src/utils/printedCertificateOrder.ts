import { Certificate } from '../types';
import {
  PRINTED_CERTIFICATE_PRICE_INR,
  PRINTED_CERTIFICATE_PRICE_LABEL,
  getSupportWhatsAppHref,
} from '../config/brand';

export { PRINTED_CERTIFICATE_PRICE_INR, PRINTED_CERTIFICATE_PRICE_LABEL };

export interface PrintedCertificateOrderInput {
  fullName: string;
  address: string;
  phone: string;
  pincode: string;
}

export interface PrintedCertificateOrderErrors {
  fullName?: string;
  address?: string;
  phone?: string;
  pincode?: string;
}

export interface NormalizedPrintedCertificateOrder {
  fullName: string;
  address: string;
  phone: string;
  phoneNormalized: string;
  pincode: string;
}

const VALID_ISSUED_STATUSES = new Set(['active', 'issued', 'verified']);

/**
 * Returns true ONLY for a valid, non-revoked, issued certificate.
 * Missing, revoked, incomplete, or pending records must never show the order action.
 */
export function canOrderPrintedCertificate(
  certificate: Partial<Certificate> | null | undefined
): certificate is Certificate {
  if (!certificate) return false;
  const certId = String(certificate.certificateId || '').trim();
  if (!certId) return false;

  const status = String(certificate.status || '').trim().toLowerCase();
  if (!VALID_ISSUED_STATUSES.has(status)) return false;

  const issuedAt = String(
    certificate.issuedAt || (certificate as Record<string, any>).issueDate || ''
  ).trim();
  if (!issuedAt) return false;

  return true;
}

export function normalizeIndianPhone(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  // Allow optional +91 / 91 / 0 prefix and spaces/hyphens/parentheses
  const stripped = trimmed.replace(/[\s\-()]/g, '');
  const match = stripped.match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  if (!match) return null;
  return `+91 ${match[1]}`;
}

export function normalizeIndianPincode(raw: string): string | null {
  const digits = String(raw || '').replace(/\s+/g, '');
  if (!/^[1-9]\d{5}$/.test(digits)) return null;
  return digits;
}

export function validatePrintedCertificateOrder(
  input: PrintedCertificateOrderInput
): {
  valid: boolean;
  errors: PrintedCertificateOrderErrors;
  normalized?: NormalizedPrintedCertificateOrder;
} {
  const errors: PrintedCertificateOrderErrors = {};

  const fullName = String(input.fullName || '').replace(/\s+/g, ' ').trim();
  if (!fullName) {
    errors.fullName = 'Please enter the full name for delivery.';
  } else if (fullName.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }

  const address = String(input.address || '').replace(/\s+/g, ' ').trim();
  if (!address) {
    errors.address = 'Please enter the full delivery address.';
  } else if (address.length < 10) {
    errors.address = 'Please enter a complete address (house/street, area, city, state).';
  }

  const rawPhone = String(input.phone || '').trim();
  const phoneNormalized = normalizeIndianPhone(rawPhone);
  if (!rawPhone) {
    errors.phone = 'Please enter a 10-digit Indian mobile number.';
  } else if (!phoneNormalized) {
    errors.phone = 'Enter a valid 10-digit Indian phone number (optional +91 prefix).';
  }

  const rawPin = String(input.pincode || '').trim();
  const pincode = normalizeIndianPincode(rawPin);
  if (!rawPin) {
    errors.pincode = 'Please enter a 6-digit PIN code.';
  } else if (!pincode) {
    errors.pincode = 'Enter a valid 6-digit Indian PIN code.';
  }

  const valid = Object.keys(errors).length === 0 && Boolean(phoneNormalized) && Boolean(pincode);
  return {
    valid,
    errors,
    ...(valid
      ? {
          normalized: {
            fullName,
            address,
            phone: phoneNormalized!,
            phoneNormalized: phoneNormalized!.replace(/\D/g, ''),
            pincode: pincode!,
          },
        }
      : {}),
  };
}

export function buildPrintedCertificateWhatsAppMessage(
  certificate: Pick<Certificate, 'certificateId' | 'studentNameSnapshot' | 'projectNameSnapshot'> &
    Partial<Certificate>,
  order: Pick<NormalizedPrintedCertificateOrder, 'fullName' | 'address' | 'phone' | 'pincode'>
): string {
  const certId = String(certificate.certificateId || '').trim();
  const studentName = String(
    certificate.studentNameSnapshot ||
      (certificate as Record<string, any>).recipientName ||
      (certificate as Record<string, any>).studentName ||
      order.fullName
  ).trim();
  const projectTitle = String(
    certificate.projectNameSnapshot ||
      (certificate as Record<string, any>).projectTitle ||
      'STEM Hardware Project'
  ).trim();

  return [
    'Printed Certificate Order',
    `Certificate ID: ${certId}`,
    `Student Name: ${studentName}`,
    `Kit/Project: ${projectTitle}`,
    `Price: ${PRINTED_CERTIFICATE_PRICE_LABEL}`,
    '',
    'Delivery Details:',
    `Name: ${order.fullName}`,
    `Full Address: ${order.address}`,
    `PIN Code: ${order.pincode}`,
    `Phone: ${order.phone}`,
  ].join('\n');
}

export function buildPrintedCertificateWhatsAppHref(
  certificate: Pick<Certificate, 'certificateId' | 'studentNameSnapshot' | 'projectNameSnapshot'> &
    Partial<Certificate>,
  order: Pick<NormalizedPrintedCertificateOrder, 'fullName' | 'address' | 'phone' | 'pincode'>
): string | null {
  const message = buildPrintedCertificateWhatsAppMessage(certificate, order);
  return getSupportWhatsAppHref(message);
}
