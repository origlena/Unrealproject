import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Package,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Certificate } from '../../types';
import {
  PRINTED_CERTIFICATE_PRICE_LABEL,
  buildPrintedCertificateWhatsAppHref,
  buildPrintedCertificateWhatsAppMessage,
  canOrderPrintedCertificate,
  NormalizedPrintedCertificateOrder,
  PrintedCertificateOrderErrors,
  validatePrintedCertificateOrder,
} from '../../utils/printedCertificateOrder';

interface OrderPrintedCertificateButtonProps {
  certificate: Certificate | null | undefined;
  defaultName?: string;
  defaultPhone?: string;
  className?: string;
}

export const OrderPrintedCertificateButton: React.FC<OrderPrintedCertificateButtonProps> = ({
  certificate,
  defaultName,
  defaultPhone,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);

  // Strict guard: only render for valid, non-revoked, issued certificates
  if (!canOrderPrintedCertificate(certificate)) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer shadow-xs ${className}`}
      >
        <Package className="w-4 h-4 shrink-0" />
        <span>Order Printed Certificate</span>
      </button>

      {isOpen && (
        <OrderPrintedCertificateModal
          certificate={certificate}
          defaultName={defaultName}
          defaultPhone={defaultPhone}
          onClose={() => setIsOpen(false)}
        />
      )}
    </>
  );
};

interface OrderPrintedCertificateModalProps {
  certificate: Certificate;
  defaultName?: string;
  defaultPhone?: string;
  onClose: () => void;
}

export const OrderPrintedCertificateModal: React.FC<OrderPrintedCertificateModalProps> = ({
  certificate,
  defaultName,
  defaultPhone,
  onClose,
}) => {
  const prefillName = String(
    certificate.studentNameSnapshot ||
      (certificate as Record<string, any>).recipientName ||
      (certificate as Record<string, any>).studentName ||
      defaultName ||
      ''
  ).trim();

  const [fullName, setFullName] = useState(prefillName);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState(String(defaultPhone || '').trim());
  const [pincode, setPincode] = useState('');
  const [errors, setErrors] = useState<PrintedCertificateOrderErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedOrder, setSubmittedOrder] = useState<{
    normalized: NormalizedPrintedCertificateOrder;
    whatsappUrl: string;
    message: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validation = validatePrintedCertificateOrder({
      fullName,
      address,
      phone,
      pincode,
    });

    if (!validation.valid || !validation.normalized) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    const message = buildPrintedCertificateWhatsAppMessage(certificate, validation.normalized);
    const whatsappUrl = buildPrintedCertificateWhatsAppHref(certificate, validation.normalized);

    if (!whatsappUrl) {
      setSubmitError(
        'WhatsApp ordering is temporarily unavailable. Please try again later.'
      );
      return;
    }

    // Open WhatsApp in a new tab using a user-gesture anchor click
    try {
      const link = document.createElement('a');
      link.href = whatsappUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Fallback link is shown immediately on the confirmation screen
    }

    setSubmittedOrder({
      normalized: validation.normalized,
      whatsappUrl,
      message,
    });
  };

  const handleCopyMessage = async () => {
    if (!submittedOrder) return;
    try {
      await navigator.clipboard.writeText(submittedOrder.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failure silently
    }
  };

  const projectTitle = String(
    certificate.projectNameSnapshot ||
      (certificate as Record<string, any>).projectTitle ||
      'STEM Hardware Project'
  ).trim();

  const studentName = String(
    certificate.studentNameSnapshot ||
      (certificate as Record<string, any>).recipientName ||
      (certificate as Record<string, any>).studentName ||
      prefillName
  ).trim();

  return (
    <div
      className="fixed inset-0 z-[60] overflow-y-auto bg-stone-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-printed-cert-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#E5E7EB] overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[#E5E7EB] bg-[#F7F8FA]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#2563EB]/10 border border-[#2563EB]/20 text-[#2563EB] flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="order-printed-cert-title"
                className="text-sm sm:text-base font-extrabold text-[#0F172A]"
              >
                Order Printed Certificate
              </h2>
              <p className="text-[11px] font-mono text-[#475569] truncate">
                {certificate.certificateId}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close order form"
            className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submittedOrder ? (
          <div className="p-4 sm:p-6 space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-900">
                <MessageCircle className="w-5 h-5 text-amber-700 shrink-0" />
                <h3 className="text-sm font-extrabold">
                  Order details prepared in WhatsApp
                </h3>
              </div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Status: Pending — press Send in WhatsApp
              </p>
              <p className="text-xs text-amber-950 leading-relaxed">
                Your order is <strong>not confirmed or paid yet</strong>. Please press{' '}
                <strong>Send</strong> in WhatsApp so our team receives your details. After
                you send the message, we will confirm your order, print your certificate,
                and send it to your address.
              </p>
            </div>

            <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-3.5 text-xs text-[#334155] space-y-1.5">
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Certificate ID</span>
                <span className="font-mono font-bold text-[#0F172A] text-right">
                  {certificate.certificateId}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Student</span>
                <span className="font-semibold text-[#0F172A] text-right">{studentName}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Kit/Project</span>
                <span className="font-semibold text-[#0F172A] text-right">{projectTitle}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#64748B]">Price</span>
                <span className="font-bold text-[#0F172A] text-right">
                  {PRINTED_CERTIFICATE_PRICE_LABEL}
                </span>
              </div>
              <div className="border-t border-[#E5E7EB] pt-1.5 mt-1.5 space-y-1">
                <p className="font-semibold text-[#0F172A]">
                  {submittedOrder.normalized.fullName}
                </p>
                <p className="text-[#334155] leading-snug">
                  {submittedOrder.normalized.address} — PIN {submittedOrder.normalized.pincode}
                </p>
                <p className="font-mono text-[#334155]">{submittedOrder.normalized.phone}</p>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <a
                href={submittedOrder.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#15803D] hover:bg-[#166534] text-white text-sm font-bold rounded-xl transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Open WhatsApp to Send Order</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#E5E7EB] hover:bg-[#F7F8FA] text-[#0F172A] text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#475569]" />
                      <span>Copy Details</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSubmittedOrder(null)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[#E5E7EB] hover:bg-[#F7F8FA] text-[#0F172A] text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#475569]" />
                  <span>Edit Details</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 text-xs font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="p-4 sm:p-6 space-y-4">
            {/* Price & Description */}
            <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-extrabold text-[#1E3A8A]">
                  {PRINTED_CERTIFICATE_PRICE_LABEL}
                </p>
                <p className="text-xs text-[#1E40AF]">
                  We will print your certificate and send it to your address.
                </p>
              </div>
              <ShieldCheck className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800"
              >
                {submitError}
              </div>
            )}

            {/* Full Name */}
            <div className="space-y-1">
              <label
                htmlFor="printed-cert-full-name"
                className="block text-xs font-bold text-[#0F172A]"
              >
                Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="printed-cert-full-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
                }}
                placeholder="Enter recipient's full name"
                aria-invalid={Boolean(errors.fullName)}
                aria-describedby={errors.fullName ? 'printed-cert-full-name-error' : undefined}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#0F172A] bg-white focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]/25 ${
                  errors.fullName ? 'border-rose-400' : 'border-[#CBD5E1] focus:border-[#2563EB]'
                }`}
              />
              {errors.fullName && (
                <p
                  id="printed-cert-full-name-error"
                  role="alert"
                  className="text-[11px] font-semibold text-rose-700"
                >
                  {errors.fullName}
                </p>
              )}
            </div>

            {/* Full Delivery Address */}
            <div className="space-y-1">
              <label
                htmlFor="printed-cert-address"
                className="block text-xs font-bold text-[#0F172A]"
              >
                Full Delivery Address <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="printed-cert-address"
                rows={3}
                autoComplete="street-address"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  if (errors.address) setErrors((prev) => ({ ...prev, address: undefined }));
                }}
                placeholder="House/Flat no., street, landmark, area, city, state"
                aria-invalid={Boolean(errors.address)}
                aria-describedby={errors.address ? 'printed-cert-address-error' : undefined}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#0F172A] bg-white focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]/25 resize-none ${
                  errors.address ? 'border-rose-400' : 'border-[#CBD5E1] focus:border-[#2563EB]'
                }`}
              />
              {errors.address && (
                <p
                  id="printed-cert-address-error"
                  role="alert"
                  className="text-[11px] font-semibold text-rose-700"
                >
                  {errors.address}
                </p>
              )}
            </div>

            {/* Phone + PIN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="printed-cert-phone"
                  className="block text-xs font-bold text-[#0F172A]"
                >
                  Phone Number <span className="text-rose-600">*</span>
                </label>
                <input
                  id="printed-cert-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                  }}
                  placeholder="+91 9876543210"
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? 'printed-cert-phone-error' : undefined}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-[#0F172A] bg-white focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]/25 ${
                    errors.phone ? 'border-rose-400' : 'border-[#CBD5E1] focus:border-[#2563EB]'
                  }`}
                />
                {errors.phone && (
                  <p
                    id="printed-cert-phone-error"
                    role="alert"
                    className="text-[11px] font-semibold text-rose-700"
                  >
                    {errors.phone}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="printed-cert-pincode"
                  className="block text-xs font-bold text-[#0F172A]"
                >
                  PIN Code <span className="text-rose-600">*</span>
                </label>
                <input
                  id="printed-cert-pincode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setPincode(digits);
                    if (errors.pincode) setErrors((prev) => ({ ...prev, pincode: undefined }));
                  }}
                  placeholder="6-digit PIN"
                  aria-invalid={Boolean(errors.pincode)}
                  aria-describedby={errors.pincode ? 'printed-cert-pincode-error' : undefined}
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono text-[#0F172A] bg-white focus:outline-hidden focus:ring-2 focus:ring-[#2563EB]/25 ${
                    errors.pincode ? 'border-rose-400' : 'border-[#CBD5E1] focus:border-[#2563EB]'
                  }`}
                />
                {errors.pincode && (
                  <p
                    id="printed-cert-pincode-error"
                    role="alert"
                    className="text-[11px] font-semibold text-rose-700"
                  >
                    {errors.pincode}
                  </p>
                )}
              </div>
            </div>

            <div className="pt-1 flex flex-col-reverse sm:flex-row sm:items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="sm:w-auto px-4 py-2.5 border border-[#E5E7EB] hover:bg-[#F7F8FA] text-[#475569] text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Order on WhatsApp — {PRINTED_CERTIFICATE_PRICE_LABEL}</span>
              </button>
            </div>
            <p className="text-[11px] text-[#64748B] text-center">
              Opens WhatsApp with your details prefilled. Our team confirms payment and dispatch after you send the message.
            </p>
          </form>
        )}
      </div>
    </div>
  );
};
