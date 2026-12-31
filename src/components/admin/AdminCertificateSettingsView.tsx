import React, { useState, useEffect } from 'react';
import {
  certificateService,
  DEFAULT_CERTIFICATE_SETTINGS,
} from '../../services/certificateService';
import { CertificateSettings, CertificateSignatory } from '../../types';
import { CertificateTemplate, ScaledCertificatePreview } from '../certificate/CertificateTemplate';
import { storageService } from '../../services/storageService';
import { useAuth } from '../../context/AuthContext';
import { loadCertificateFonts, loadMonoFont } from '../../utils/lazyFonts';
import {
  Award,
  Upload,
  Trash2,
  Save,
  CheckCircle2,
  Eye,
  AlertCircle,
  RefreshCw,
  FileCheck,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  Image as ImageIcon,
} from 'lucide-react';

export const AdminCertificateSettingsView: React.FC = () => {
  const { userProfile, currentUser } = useAuth();
  const [settings, setSettings] =
    useState<CertificateSettings>(DEFAULT_CERTIFICATE_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load current settings from Supabase
  useEffect(() => {
    loadCertificateFonts();
    loadMonoFont();
    const loadSettings = async () => {
      try {
        setLoading(true);
        const data = await certificateService.getCertificateSettings();
        setSettings(data);
      } catch (err) {
        console.warn('Error loading certificate settings:', err);
      } finally {
        setLoading(false);
      }
    };
    loadSettings();
  }, []);

  const handleSignatoryChange = (
    key: 'signatory1' | 'signatory2',
    field: keyof CertificateSignatory,
    value: any
  ) => {
    setSettings((prev) => ({
      ...prev,
      [key]: {
        ...prev[key],
        [field]: value,
      },
    }));
    setSaveSuccess(false);
  };

  const [uploadingSig, setUploadingSig] = useState<'signatory1' | 'signatory2' | null>(null);

  // Upload transparent PNG signatures to catalog-media/signatures/ via POST /api/admin/upload
  const handleSignatureUpload = async (
    key: 'signatory1' | 'signatory2',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/png', 'image/jpeg', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setErrorMessage('Please upload a transparent PNG, JPG, or WebP signature image.');
      return;
    }

    if (file.size > 1024 * 1024) {
      setErrorMessage('Signature image must be under 1MB in size.');
      return;
    }

    try {
      setUploadingSig(key);
      setErrorMessage(null);
      const uploadedUrl = await storageService.uploadImage(file, 'signatures');
      handleSignatoryChange(key, 'signatureUrl', uploadedUrl);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Signature upload failed. Please try again.');
    } finally {
      setUploadingSig(null);
      e.target.value = '';
    }
  };

  const handleRemoveSignature = (key: 'signatory1' | 'signatory2') => {
    handleSignatoryChange(key, 'signatureUrl', '');
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setErrorMessage(null);
      const adminEmail = userProfile?.email || currentUser?.email || 'Admin';
      const updated = await certificateService.saveCertificateSettings(
        settings,
        adminEmail
      );
      setSettings(updated);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (err: any) {
      console.error('Error saving certificate settings:', err);
      setErrorMessage(err.message || 'Failed to save certificate configuration.');
    } finally {
      setSaving(false);
    }
  };

  // Dummy certificate for live admin preview
  const dummyCertificate: any = {
    id: `${settings.certificatePrefix || 'CL-CERT'}-2026-PREVIEW`,
    certificateId: `${settings.certificatePrefix || 'CL-CERT'}-2026-PREVIEW`,
    userId: 'preview-user',
    userEmail: 'student@example.com',
    projectId: 'smart-plant-guardian',
    submissionId: 'preview-sub',
    studentNameSnapshot: 'Aarav Patel',
    projectNameSnapshot: 'Smart Plant Guardian with Soil Analytics',
    projectSlug: 'smart-plant-guardian',
    projectCategory: 'IoT & Automation',
    projectDifficulty: 'Beginner',
    issuedAt: new Date().toISOString(),
    approvedBy: settings.signatory1.name || 'CraftoLearn by Origlena',
    verificationId: `${settings.certificatePrefix || 'CL-CERT'}-2026-PREVIEW`,
    verificationUrl: `https://www.craftolearn.in/verify-certificate/${settings.certificatePrefix || 'CL-CERT'}-2026-PREVIEW`,
    issuerName: settings.issuerName || 'CraftoLearn (by Origlena)',
    issuerTagline: settings.issuerTagline || 'Hands-On STEM & DIY Electronics Lab',
    signatoriesSnapshot: [
      settings.signatory1.enabled ? settings.signatory1 : null,
      settings.signatory2.enabled ? settings.signatory2 : null,
    ].filter(Boolean),
    status: 'active',
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <RefreshCw className="w-8 h-8 text-stone-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-stone-200/90 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 bg-stone-100 text-stone-800 text-[11px] font-bold rounded-md font-mono">
              Certification Engine
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            Certificate & Signatory Settings
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Configure student completion credentials, digital signature seals, and verification standards.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-2.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          {saving ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4 text-orange-400" />
          )}
          <span>{saving ? 'Saving...' : 'Save Settings'}</span>
        </button>
      </div>

      {saveSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-bold flex items-center gap-2 shadow-2xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Certificate settings and signature graphics updated successfully!</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs font-bold flex items-center gap-2 shadow-2xs">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Settings Configuration Column */}
        <div className="space-y-6">
          {/* General Certificate Details */}
          <div className="p-6 bg-white border border-stone-200/90 rounded-2xl space-y-4 shadow-xs">
            <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-orange-500" /> General Certification Info
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-stone-900 mb-1">
                  Issuing Organization / Program
                </label>
                <input
                  type="text"
                  value={settings.issuerName || ''}
                  onChange={(e) => {
                    setSettings({ ...settings, issuerName: e.target.value });
                    setSaveSuccess(false);
                  }}
                  placeholder="CraftoLearn by Origlena"
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900 font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">
                  Certificate Prefix
                </label>
                <input
                  type="text"
                  value={settings.certificatePrefix || 'CL-CERT'}
                  onChange={(e) => {
                    setSettings({ ...settings, certificatePrefix: e.target.value.toUpperCase() });
                    setSaveSuccess(false);
                  }}
                  placeholder="CL-CERT"
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900 font-mono font-bold uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Issuer Tagline
              </label>
              <input
                type="text"
                value={settings.issuerTagline || ''}
                onChange={(e) => {
                  setSettings({ ...settings, issuerTagline: e.target.value });
                  setSaveSuccess(false);
                }}
                placeholder="Hands-On STEM & DIY Electronics Lab"
                className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Certificate Title / Heading
              </label>
              <input
                type="text"
                value={settings.certificateTitle || ''}
                onChange={(e) => {
                  setSettings({ ...settings, certificateTitle: e.target.value });
                  setSaveSuccess(false);
                }}
                className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900 font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Body Statement / Award Text
              </label>
              <textarea
                rows={3}
                value={settings.bodyStatement || ''}
                onChange={(e) => {
                  setSettings({ ...settings, bodyStatement: e.target.value });
                  setSaveSuccess(false);
                }}
                className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
              />
            </div>
          </div>

          {/* Primary Signatory */}
          <div className="p-6 bg-white border border-stone-200/90 rounded-2xl space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-orange-500" /> Signatory 1 (Lead Instructor)
              </h2>
              <label className="flex items-center gap-1.5 text-xs font-bold text-stone-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.signatory1.enabled}
                  onChange={(e) =>
                    handleSignatoryChange('signatory1', 'enabled', e.target.checked)
                  }
                  className="w-4 h-4 rounded text-stone-900"
                />
                <span>Enabled</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">Name</label>
                <input
                  type="text"
                  value={settings.signatory1.name}
                  onChange={(e) =>
                    handleSignatoryChange('signatory1', 'name', e.target.value)
                  }
                  className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">Title / Designation</label>
                <input
                  type="text"
                  value={settings.signatory1.designation}
                  onChange={(e) =>
                    handleSignatoryChange('signatory1', 'designation', e.target.value)
                  }
                  className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
                />
              </div>
            </div>

            {/* Signature Upload */}
            <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-xl space-y-2">
              <label className="block text-xs font-bold text-stone-900">
                Digital Signature Graphic (PNG with transparent background recommended)
              </label>
              {settings.signatory1.signatureUrl ? (
                <div className="flex items-center justify-between gap-3 bg-white p-3 rounded-xl border border-stone-200">
                  <img
                    src={settings.signatory1.signatureUrl}
                    alt="Signatory 1"
                    className="h-10 object-contain max-w-[160px]"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveSignature('signatory1')}
                    className="p-1.5 text-stone-400 hover:text-rose-600 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 p-3 bg-white border border-dashed border-stone-300 hover:border-stone-400 rounded-xl text-xs font-bold text-stone-600 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-[#2563EB]" />
                  <span>{uploadingSig === 'signatory1' ? 'Uploading...' : 'Upload Transparent PNG'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleSignatureUpload('signatory1', e)}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Secondary Signatory */}
          <div className="p-6 bg-white border border-stone-200/90 rounded-2xl space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-orange-500" /> Signatory 2 (Program Director)
              </h2>
              <label className="flex items-center gap-1.5 text-xs font-bold text-stone-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.signatory2.enabled}
                  onChange={(e) =>
                    handleSignatoryChange('signatory2', 'enabled', e.target.checked)
                  }
                  className="w-4 h-4 rounded text-stone-900"
                />
                <span>Enabled</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">Name</label>
                <input
                  type="text"
                  value={settings.signatory2.name}
                  onChange={(e) =>
                    handleSignatoryChange('signatory2', 'name', e.target.value)
                  }
                  className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">Title / Designation</label>
                <input
                  type="text"
                  value={settings.signatory2.designation}
                  onChange={(e) =>
                    handleSignatoryChange('signatory2', 'designation', e.target.value)
                  }
                  className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
                />
              </div>
            </div>

            {/* Signature Upload */}
            <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-xl space-y-2">
              <label className="block text-xs font-bold text-stone-900">
                Digital Signature Graphic
              </label>
              {settings.signatory2.signatureUrl ? (
                <div className="flex items-center justify-between gap-3 bg-white p-3 rounded-xl border border-stone-200">
                  <img
                    src={settings.signatory2.signatureUrl}
                    alt="Signatory 2"
                    className="h-10 object-contain max-w-[160px]"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveSignature('signatory2')}
                    className="p-1.5 text-stone-400 hover:text-rose-600 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 p-3 bg-white border border-dashed border-stone-300 hover:border-stone-400 rounded-xl text-xs font-bold text-stone-600 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-[#2563EB]" />
                  <span>{uploadingSig === 'signatory2' ? 'Uploading...' : 'Upload Transparent PNG'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleSignatureUpload('signatory2', e)}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Live Certificate Preview Column */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <Eye className="w-4 h-4 text-orange-500" /> Live Certificate Preview
            </h3>
            <span className="text-[11px] text-stone-400">
              Renders automatically as you edit
            </span>
          </div>

          <div className="p-3 bg-[#F4F2FA] border border-[#DDD6EE] rounded-xl overflow-hidden">
            <ScaledCertificatePreview>
              <CertificateTemplate
                elementId="certificate-preview-canvas"
                certificate={dummyCertificate}
                settings={settings}
                signatories={[
                  settings.signatory1.enabled ? settings.signatory1 : null,
                  settings.signatory2.enabled ? settings.signatory2 : null,
                ].filter(Boolean) as CertificateSignatory[]}
              />
            </ScaledCertificatePreview>
          </div>
        </div>
      </div>
    </div>
  );
};
