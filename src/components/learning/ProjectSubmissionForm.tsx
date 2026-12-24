import React, { useState, useEffect } from 'react';
import { Project, ProjectSubmission, Certificate, LabEvidenceSnapshot } from '../../types';
import { learningService } from '../../services/learningService';
import { certificateService } from '../../services/certificateService';
import { useAuth } from '../../context/AuthContext';
import { CertificateModal } from '../certificate/CertificateModal';
import {
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Link as LinkIcon,
  Image as ImageIcon,
  Clock,
  Send,
  Award,
  X,
  FileText,
  ShieldCheck,
  Edit3,
  Cpu,
  Layers,
  ArrowUpRight,
} from 'lucide-react';

interface ProjectSubmissionFormProps {
  project: Project;
  existingSubmission: ProjectSubmission | null;
  onSubmissionSuccess: (submission: ProjectSubmission) => void;
  onClose?: () => void;
  navigate?: (path: string) => void;
}

export const ProjectSubmissionForm: React.FC<ProjectSubmissionFormProps> = ({
  project,
  existingSubmission,
  onSubmissionSuccess,
  onClose,
  navigate,
}) => {
  const { currentUser, userProfile } = useAuth();

  const [isEditingResubmission, setIsEditingResubmission] = useState(false);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>(
    existingSubmission?.photoUrls || []
  );
  const [videoUrl, setVideoUrl] = useState(existingSubmission?.videoUrl || '');
  const [description, setDescription] = useState(
    existingSubmission?.description || ''
  );
  const [codeUrl, setCodeUrl] = useState(existingSubmission?.codeUrl || '');
  const [reflection, setReflection] = useState(
    existingSubmission?.reflection || ''
  );
  const [labEvidence, setLabEvidence] = useState<LabEvidenceSnapshot | null>(
    existingSubmission?.labEvidence || null
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check for pending lab evidence from sessionStorage
  useEffect(() => {
    if (!labEvidence && project) {
      const stored = sessionStorage.getItem(`pending_lab_evidence_${project.id}`);
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          setLabEvidence(parsed);
          if (!description && parsed.studentReflection) {
            setDescription(`STEM Lab Verified: ${parsed.studentReflection}`);
          }
        } catch (e) {
          console.warn('Could not parse pending lab evidence:', e);
        }
      }
    }
  }, [project, labEvidence, description]);

  // Certificate state for approved submission
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [loadingCert, setLoadingCert] = useState(false);
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);

  useEffect(() => {
    if (existingSubmission?.status === 'approved' && currentUser) {
      const fetchCert = async () => {
        try {
          setLoadingCert(true);
          const cert = await certificateService.getProjectCertificate(currentUser.uid, project.id);
          if (cert) {
            setCertificate(cert);
          }
        } catch (err) {
          console.warn('Could not fetch certificate in submission form:', err);
        } finally {
          setLoadingCert(false);
        }
      };
      fetchCert();
    }
  }, [existingSubmission?.status, currentUser, project.id]);

  const handleAddPhoto = () => {
    if (!photoUrlInput.trim()) return;
    if (!photoUrlInput.startsWith('http://') && !photoUrlInput.startsWith('https://')) {
      setError('Please provide a valid image URL (https://...)');
      return;
    }
    setError(null);
    setPhotoUrls((prev) => [...prev, photoUrlInput.trim()]);
    setPhotoUrlInput('');
  };

  const handleRemovePhoto = (idx: number) => {
    setPhotoUrls((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setError('You must be logged in to submit your project.');
      return;
    }

    if (photoUrls.length === 0 && !videoUrl.trim()) {
      setError('Please provide at least one photo URL or a video demo URL of your completed build.');
      return;
    }

    if (!description.trim() || description.trim().length < 20) {
      setError('Please write a brief summary (at least 20 characters) describing your finished build.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      const submissionData = {
        userId: currentUser.uid,
        userEmail: currentUser.email || '',
        userName: userProfile?.name || currentUser.displayName || 'Maker',
        projectId: project.id,
        projectTitle: project.title,
        projectSlug: project.slug,
        photoUrls,
        videoUrl: videoUrl.trim(),
        description: description.trim(),
        codeUrl: codeUrl.trim(),
        reflection: reflection.trim(),
        labEvidence: labEvidence || undefined,
      };

      const docId = await learningService.submitProject(submissionData);

      // Clean up any pending lab evidence from session storage
      sessionStorage.removeItem(`pending_lab_evidence_${project.id}`);

      const created: ProjectSubmission = {
        ...submissionData,
        id: docId,
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setIsEditingResubmission(false);
      onSubmissionSuccess(created);
    } catch (err: any) {
      console.error('Error submitting project:', err);
      setError(err?.message || 'Failed to submit project. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (existingSubmission && !isEditingResubmission) {
    const isApproved = existingSubmission.status === 'approved';
    const isPending = existingSubmission.status === 'pending';
    const isChangesRequested = existingSubmission.status === 'changes_requested';

    return (
      <div className="space-y-4">
        <div
          className={`p-6 sm:p-8 rounded-2xl border ${
            isApproved
              ? 'border-emerald-300 bg-emerald-50/70'
              : isChangesRequested
              ? 'border-rose-200 bg-rose-50/70'
              : 'border-amber-200 bg-amber-50/70'
          } space-y-5`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                  isApproved
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : isChangesRequested
                    ? 'bg-rose-100 text-rose-800 border border-rose-300'
                    : 'bg-amber-100 text-amber-800 border border-amber-300'
                }`}
              >
                {isApproved ? (
                  <ShieldCheck className="w-6 h-6 text-emerald-700" />
                ) : isChangesRequested ? (
                  <AlertCircle className="w-6 h-6 text-rose-700" />
                ) : (
                  <Clock className="w-6 h-6 text-amber-700" />
                )}
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">
                  Project Submission Milestone
                </span>
                <h4 className="text-base font-extrabold text-stone-900">
                  {isApproved
                    ? 'Certificate Available & Verified'
                    : isChangesRequested
                    ? 'Changes Requested by Mentor'
                    : 'Certificate Pending Review'}
                </h4>
              </div>
            </div>

            <span
              className={`px-3.5 py-1 rounded-full text-xs font-bold self-start sm:self-auto border ${
                isApproved
                  ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                  : isChangesRequested
                  ? 'bg-rose-100 text-rose-900 border-rose-300'
                  : 'bg-amber-100 text-amber-900 border-amber-300'
              }`}
            >
              {isApproved
                ? 'Approved & Certified'
                : isChangesRequested
                ? 'Revision Requested'
                : 'Under Review'}
            </span>
          </div>

          <p className="text-xs text-stone-700 leading-relaxed font-medium">
            {isApproved
              ? 'Congratulations! Your hardware build and code demonstration have passed technical review. Your official CraftoLearn completion certificate is active and ready to view, print, or share.'
              : isChangesRequested
              ? 'The CraftoLearn evaluation team reviewed your build submission and requested some updates or additional evidence before issuing your certificate.'
              : 'Your project submission is currently queued for evaluation. Submitting a project does not automatically issue a certificate — a CraftoLearn mentor will inspect your hardware circuitry and firmware, then activate your certificate upon approval.'}
          </p>

          {existingSubmission.feedback && (
            <div className="p-4 bg-white rounded-xl border border-stone-200 space-y-1.5 shadow-2xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 block">
                Mentor Feedback & Review Notes:
              </span>
              <p className="text-xs text-stone-800 leading-relaxed">
                "{existingSubmission.feedback}"
              </p>
            </div>
          )}

          {/* Attached Digital Lab Evidence if present */}
          {existingSubmission.labEvidence && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-emerald-900">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>Verified Digital STEM Lab Evidence Included</span>
              </div>
              <p className="text-emerald-800 text-[11px]">
                Schematic Score: <strong>{existingSubmission.labEvidence.circuitSummary.validationScore}%</strong> • Firmware: <strong>{existingSubmission.labEvidence.codeSummary.syntaxStatus}</strong> • Pins Matched: <strong>{existingSubmission.labEvidence.correlationSummary.matchedCount}</strong> • Empirical Trials: <strong>{existingSubmission.labEvidence.experimentSummary.trialsCount}</strong>
              </p>
            </div>
          )}

          {/* Action Row */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-stone-200/70">
            <div className="text-xs text-stone-500 flex items-center gap-1.5 self-start sm:self-auto">
              <Clock className="w-3.5 h-3.5" />
              <span>
                Submitted on{' '}
                {new Date(existingSubmission.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              {isApproved && (
                <button
                  type="button"
                  onClick={() => setIsCertModalOpen(true)}
                  disabled={loadingCert}
                  className="w-full sm:w-auto px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs"
                >
                  <Award className="w-4 h-4 text-amber-300" />
                  <span>View Official Certificate</span>
                </button>
              )}

              {isChangesRequested && (
                <button
                  type="button"
                  onClick={() => setIsEditingResubmission(true)}
                  className="w-full sm:w-auto px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit & Resubmit Build</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Certificate Modal */}
        {isCertModalOpen && certificate && (
          <CertificateModal
            isOpen={isCertModalOpen}
            onClose={() => setIsCertModalOpen(false)}
            certificate={certificate}
            navigate={navigate}
          />
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold mb-2">
            <Award className="w-3.5 h-3.5" />
            Final Verification Step
          </div>
          <h3 className="text-xl font-bold text-stone-900 tracking-tight">
            Submit Your Completed Build
          </h3>
          <p className="text-xs text-stone-600 mt-1">
            Provide evidence of your physical hardware circuit and code to complete the project milestone.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Build Photos */}
      <div className="space-y-3">
        <label className="block text-xs font-bold uppercase tracking-wider text-stone-700">
          Build Photos / Evidence (Image URLs) <span className="text-rose-500">*</span>
        </label>
        <div className="flex gap-2">
          <input
            type="url"
            value={photoUrlInput}
            onChange={(e) => setPhotoUrlInput(e.target.value)}
            placeholder="https://images.unsplash.com/... or cloud image link"
            className="flex-1 px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:bg-white"
          />
          <button
            type="button"
            onClick={handleAddPhoto}
            className="px-4 py-2.5 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 transition-colors cursor-pointer shrink-0"
          >
            Add Image
          </button>
        </div>

        {photoUrls.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            {photoUrls.map((url, idx) => (
              <div
                key={idx}
                className="relative w-20 h-20 rounded-xl overflow-hidden border border-stone-200 bg-stone-100 group"
              >
                <img
                  src={url}
                  alt={`Proof ${idx + 1}`}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <button
                  type="button"
                  onClick={() => handleRemovePhoto(idx)}
                  className="absolute top-1 right-1 bg-stone-900/80 text-white p-1 rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Video Demonstration URL */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold uppercase tracking-wider text-stone-700">
          Video Demonstration Link (Optional)
        </label>
        <input
          type="url"
          value={videoUrl}
          onChange={(e) => setVideoUrl(e.target.value)}
          placeholder="https://youtube.com/watch?v=... or Google Drive link"
          className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:bg-white"
        />
      </div>

      {/* Build Description */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold uppercase tracking-wider text-stone-700">
          Build Summary & Outcome <span className="text-rose-500">*</span>
        </label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describe how your hardware performed, sensor readings observed, or any modifications you made..."
          className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:bg-white"
        />
      </div>

      {/* Code Repository / Gist URL */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold uppercase tracking-wider text-stone-700">
          Custom Code Link (GitHub / Gist / Paste)
        </label>
        <input
          type="url"
          value={codeUrl}
          onChange={(e) => setCodeUrl(e.target.value)}
          placeholder="https://github.com/username/project or gist link"
          className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:bg-white"
        />
      </div>

      {/* Reflection */}
      <div className="space-y-1.5">
        <label className="block text-xs font-bold uppercase tracking-wider text-stone-700">
          What was the most challenging part of this build?
        </label>
        <textarea
          rows={2}
          value={reflection}
          onChange={(e) => setReflection(e.target.value)}
          placeholder="E.g., Debugging the I2C address, wiring the pull-up resistor, or calibration..."
          className="w-full px-3.5 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-emerald-600 focus:bg-white"
        />
      </div>

      {/* Digital STEM Lab Evidence Section */}
      <div className="pt-2">
        {labEvidence ? (
          <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-emerald-700 text-white">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 block">
                    Verified STEM Lab Evidence Attached
                  </span>
                  <h5 className="text-xs font-bold text-stone-900">
                    Digital Lab Snapshot #{labEvidence.id.slice(0, 16)}
                  </h5>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLabEvidence(null)}
                className="text-[11px] text-stone-500 hover:text-red-600 cursor-pointer"
              >
                Remove Evidence
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2 bg-white rounded-xl border border-emerald-100">
                <span className="text-stone-400 block text-[10px]">Circuit Integrity</span>
                <strong className="text-emerald-800">{labEvidence.circuitSummary.validationScore}% ({labEvidence.circuitSummary.validationStatus})</strong>
              </div>
              <div className="p-2 bg-white rounded-xl border border-emerald-100">
                <span className="text-stone-400 block text-[10px]">Firmware Syntax</span>
                <strong className="text-stone-800">{labEvidence.codeSummary.syntaxStatus} ({labEvidence.codeSummary.language.toUpperCase()})</strong>
              </div>
              <div className="p-2 bg-white rounded-xl border border-emerald-100">
                <span className="text-stone-400 block text-[10px]">Pin Correlation</span>
                <strong className="text-stone-800">{labEvidence.correlationSummary.matchedCount} Matched</strong>
              </div>
              <div className="p-2 bg-white rounded-xl border border-emerald-100">
                <span className="text-stone-400 block text-[10px]">Empirical Trials</span>
                <strong className="text-stone-800">{labEvidence.experimentSummary.trialsCount} Logged</strong>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 font-bold text-stone-900">
                <Cpu className="w-4 h-4 text-emerald-700" />
                <span>Validate with Digital STEM Lab</span>
              </div>
              <p className="text-stone-500 text-[11px]">
                Test your circuit wiring, compile firmware, and record trials in the Digital Lab.
              </p>
            </div>

            {navigate && (
              <button
                type="button"
                onClick={() => navigate(`/learn/${project.slug}/lab`)}
                className="px-3.5 py-2 bg-white hover:bg-stone-100 text-stone-800 border border-stone-200 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
              >
                <span>Open Digital Lab</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-stone-500" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3.5 bg-emerald-700 text-white rounded-xl text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
        >
          {submitting ? (
            <span>Submitting Verification...</span>
          ) : (
            <>
              <Send className="w-4 h-4" />
              <span>Submit Project for Evaluation</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
};
