import React, { useState } from 'react';
import { Mail, Phone, MapPin, Send, MessageSquare, Clock, CheckCircle2, MessageCircle, AlertCircle } from 'lucide-react';
import { feedbackService } from '../services/feedbackService';
import { BRAND, getPublicSocialLinks, getSupportEmailHref, getSupportPhoneHref, getWhatsAppHref } from '../config/brand';

interface ContactPageProps {
  navigate: (path: string) => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({ navigate }) => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    inquiryType: 'general',
    subject: '',
    message: '',
  });

  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedTicket, setSubmittedTicket] = useState<{ id: string; time: string } | null>(null);

  const isEmailPlaceholder = BRAND.isPlaceholderContact(BRAND.supportEmail);
  const isPhonePlaceholder = BRAND.isPlaceholderContact(BRAND.supportPhone);
  const isAddressPlaceholder = BRAND.isPlaceholderContact(BRAND.address);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim() || !formData.message.trim()) {
      setError('Please fill in all required fields.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const result = await feedbackService.submitInquiry({
        name: formData.name,
        email: formData.email,
        inquiryType: formData.inquiryType,
        subject: formData.subject || 'General Inquiry',
        message: formData.message,
      });

      setSubmittedTicket({
        id: result.id,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
      setSubmitted(true);
      setFormData({ name: '', email: '', inquiryType: 'general', subject: '', message: '' });
    } catch (err: any) {
      console.error('Error submitting inquiry:', err);
      setError('Failed to send inquiry. Please try again shortly.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6">
      {/* Compact Header */}
      <div className="space-y-1.5 pb-4 border-b border-[#E5E7EB]">
        <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[#2563EB]">
          Support
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
          Contact {BRAND.name}
        </h1>
        <p className="text-xs sm:text-sm text-[#334155] max-w-2xl">
          Questions about a kit, wiring issue, order status, or institutional bulk order? Reach our hardware team below.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Deep Emerald Direct Contact Card */}
        <div className="bg-gradient-to-br from-[#0F172A] to-[#0E4D24] text-white p-6 rounded-2xl border border-[#145C2E] space-y-6 h-fit shadow-xs">
          <h2 className="text-base font-bold text-white tracking-tight">
            Direct Contact Channels
          </h2>

          <div className="space-y-4 text-xs">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-white/10 rounded-lg text-[#86EFAC] shrink-0 border border-white/15">
                <Mail className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="font-semibold text-white">Email Support</h3>
                {getSupportEmailHref() && !isEmailPlaceholder ? (
                  <a
                    href={getSupportEmailHref()!}
                    className="text-[#DCEBE2] hover:text-white font-mono mt-0.5 block break-all underline"
                  >
                    {BRAND.supportEmail}
                  </a>
                ) : (
                  <span className="text-[#B8D4C2] mt-0.5 block">Use the inquiry form</span>
                )}
                <p className="text-[#B8D4C2]/80 text-[11px] mt-0.5">Orders &amp; general inquiries</p>
              </div>
            </div>

            {getSupportPhoneHref() && !isPhonePlaceholder && (
              <div className="flex items-start gap-3">
                <div className="p-2 bg-white/10 rounded-lg text-[#86EFAC] shrink-0 border border-white/15">
                  <Phone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold text-white">
                    {getWhatsAppHref() ? 'Phone & WhatsApp' : 'Phone Support'}
                  </h3>
                  <a
                    href={getSupportPhoneHref()!}
                    className="text-[#DCEBE2] hover:text-white font-mono mt-0.5 block underline"
                  >
                    {BRAND.supportPhone}
                  </a>
                  {getWhatsAppHref() && (
                    <a
                      href={getWhatsAppHref()!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#86EFAC] hover:text-white mt-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Chat on WhatsApp</span>
                    </a>
                  )}
                </div>
              </div>
            )}

            <div className="flex items-start gap-3">
              <div className="p-2 bg-white/10 rounded-lg text-[#86EFAC] shrink-0 border border-white/15">
                <MapPin className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="font-semibold text-white">{isAddressPlaceholder ? 'Dispatch Region' : 'Address'}</h3>
                <p className="text-[#DCEBE2] mt-0.5 leading-relaxed">
                  {BRAND.displayBrand}
                  <br />
                  {isAddressPlaceholder ? 'West Bengal, India' : BRAND.address}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="p-2 bg-white/10 rounded-lg text-[#86EFAC] shrink-0 border border-white/15">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-semibold text-white">Support Channel</h3>
                <p className="text-[#B8D4C2] mt-0.5">
                  Reach us via email, phone, or the inquiry form for orders, kit wiring, and 7-day DOA support.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/15 space-y-2.5">
            {getPublicSocialLinks().length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {getPublicSocialLinks().map((social) => (
                  <a
                    key={social.id}
                    href={social.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 bg-white/10 hover:bg-white/15 border border-white/20 text-[#86EFAC] hover:text-white text-xs font-semibold rounded-lg transition-colors"
                  >
                    {social.label}
                  </a>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => navigate('/faq')}
              className="w-full h-9 px-3 bg-white/10 hover:bg-white/15 border border-white/20 text-white text-xs font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#86EFAC]" />
              <span>View FAQ</span>
            </button>
          </div>
        </div>

        {/* Contact Form */}
        <div className="lg:col-span-2 bg-white p-5 sm:p-6 rounded-xl border border-[#E5E7EB]">
          {submitted ? (
            <div className="text-center py-10 space-y-4">
              <div className="w-12 h-12 bg-[#DBEAFE] border border-[#C6E6D0] text-[#2563EB] rounded-xl flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-[#0F172A]">Inquiry Received</h3>
                <p className="text-xs text-[#334155] max-w-md mx-auto leading-relaxed">
                  Your message has been logged. Our support team will respond to your email shortly.
                </p>
                {submittedTicket && (
                  <div className="inline-block bg-[#F1F5F9] border border-[#E5E7EB] px-3 py-1.5 rounded-lg text-xs text-[#334155] mt-2 font-mono">
                    Ticket: <span className="font-bold text-[#0F172A]">{submittedTicket.id}</span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="h-9 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Send Another
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/projects')}
                  className="h-9 px-4 bg-white border border-[#E5E7EB] hover:border-[#2563EB]/40 text-[#0F172A] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Explore Kits
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 bg-white border border-rose-300 rounded-lg text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-mono font-semibold text-[#0F172A] uppercase tracking-wider mb-1.5">
                    Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Rahul Sharma"
                    className="w-full h-10 px-3 bg-[#F7F8FA] border border-[#E5E7EB] rounded-lg text-sm focus:outline-hidden focus:border-[#2563EB] focus:bg-white transition-colors text-[#0F172A]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono font-semibold text-[#0F172A] uppercase tracking-wider mb-1.5">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="rahul@example.com"
                    className="w-full h-10 px-3 bg-[#F7F8FA] border border-[#E5E7EB] rounded-lg text-sm focus:outline-hidden focus:border-[#2563EB] focus:bg-white transition-colors text-[#0F172A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-mono font-semibold text-[#0F172A] uppercase tracking-wider mb-1.5">
                    Category
                  </label>
                  <select
                    value={formData.inquiryType}
                    onChange={(e) => setFormData({ ...formData, inquiryType: e.target.value })}
                    className="w-full h-10 px-3 bg-[#F7F8FA] border border-[#E5E7EB] rounded-lg text-sm focus:outline-hidden focus:border-[#2563EB] focus:bg-white transition-colors text-[#0F172A]"
                  >
                    <option value="general">General Support</option>
                    <option value="kit">Kit Technical Help &amp; Wiring</option>
                    <option value="order">Order &amp; Delivery Tracking</option>
                    <option value="school">School / Institution Bulk Orders</option>
                    <option value="custom">Custom 3D Parts / Spares</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-mono font-semibold text-[#0F172A] uppercase tracking-wider mb-1.5">
                    Subject *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    placeholder="Brief topic"
                    className="w-full h-10 px-3 bg-[#F7F8FA] border border-[#E5E7EB] rounded-lg text-sm focus:outline-hidden focus:border-[#2563EB] focus:bg-white transition-colors text-[#0F172A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono font-semibold text-[#0F172A] uppercase tracking-wider mb-1.5">
                  Message *
                </label>
                <textarea
                  rows={5}
                  required
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  placeholder="Describe your question, order ID, or kit issue..."
                  className="w-full p-3 bg-[#F7F8FA] border border-[#E5E7EB] rounded-lg text-sm focus:outline-hidden focus:border-[#2563EB] focus:bg-white transition-colors text-[#0F172A]"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-6 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? (
                    <span>Sending...</span>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5 text-white" />
                      <span>Send Inquiry</span>
                    </>
                  )}
                </button>
                {getSupportPhoneHref() && !isPhonePlaceholder && (
                  <p className="text-[11px] font-mono text-[#334155]">
                    Phone:{' '}
                    <a
                      href={getSupportPhoneHref()!}
                      className="font-semibold text-[#0F172A] underline hover:text-[#2563EB]"
                    >
                      {BRAND.supportPhone}
                    </a>
                  </p>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
