import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CurriculumStep,
  CurriculumStepType,
  Project,
  Certificate,
} from '../../types';
import { learningService } from '../../services/learningService';
import { useAuth } from '../../context/AuthContext';
import {
  Award,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  AlertTriangle,
  HelpCircle,
  Loader2,
  ShieldCheck,
  Sun,
  Upload,
  XCircle,
  RefreshCw,
} from 'lucide-react';

const MAX_UPLOAD_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB
const MAX_NOTE_LENGTH = 300;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const STEP_META: Record<
  CurriculumStepType,
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  intro: {
    label: 'Intro & BOM',
    badgeClass: 'bg-[#EEF6EC] text-[#0D5C23] border-[#C6E6D0]',
    icon: BookOpen,
  },
  pin_config: {
    label: 'Pin Config & Wiring',
    badgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
    icon: Cpu,
  },
  code: {
    label: 'Code & Firmware',
    badgeClass: 'bg-stone-900 text-emerald-300 border-stone-800',
    icon: Code2,
  },
  testing_viva: {
    label: 'Testing & Viva',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    icon: HelpCircle,
  },
  submission: {
    label: 'Build Photo Submission',
    badgeClass: 'bg-emerald-50 text-[#0D5C23] border-emerald-200',
    icon: Camera,
  },
};

function formatCountdown(hoursRemaining?: number | null, expiresAt?: string | null): string | null {
  let hrs = typeof hoursRemaining === 'number' ? hoursRemaining : null;
  if (hrs === null && expiresAt) {
    const diff = Date.parse(expiresAt) - Date.now();
    if (!Number.isFinite(diff)) return null;
    hrs = Math.max(0, diff / (60 * 60 * 1000));
  }
  if (hrs === null) return null;
  if (hrs <= 0) return 'Expiring soon';
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    const remHrs = Math.floor(hrs % 24);
    return `${days}d ${remHrs}h left`;
  }
  return `${Math.ceil(hrs)}h left`;
}

async function compressImageToWebP(
  file: File
): Promise<{ dataUrl: string; contentType: string; sizeBytes: number }> {
  if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
    throw new Error('Please choose a JPEG, PNG, or WebP photo.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected image.'));
      el.src = bitmapUrl;
    });

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image compression is unavailable in this browser.');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    // Attempt WebP first, fall back to JPEG if browser encodes WebP as PNG
    let targetMime = 'image/webp';
    let dataUrl = '';
    const qualities = [0.85, 0.72, 0.6, 0.48, 0.36];
    for (const q of qualities) {
      const candidate = canvas.toDataURL(targetMime, q);
      if (q === 0.85 && !candidate.startsWith('data:image/webp')) {
        targetMime = 'image/jpeg';
        dataUrl = canvas.toDataURL(targetMime, q);
      } else {
        dataUrl = candidate;
      }
      const approxBytes = Math.floor(((dataUrl.split(',')[1]?.length || 0) * 3) / 4);
      if (approxBytes <= MAX_UPLOAD_BYTES) {
        return { dataUrl, contentType: targetMime, sizeBytes: approxBytes };
      }
    }

    // If still above 1.5 MB, scale down dimensions further
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(canvas.width * 0.65));
    smallCanvas.height = Math.max(1, Math.round(canvas.height * 0.65));
    const sCtx = smallCanvas.getContext('2d');
    if (!sCtx) throw new Error('Unable to compress image below 1.5 MB.');
    sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
    dataUrl = smallCanvas.toDataURL('image/webp', 0.65);
    if (!dataUrl.startsWith('data:image/webp')) {
      targetMime = 'image/jpeg';
      dataUrl = smallCanvas.toDataURL(targetMime, 0.65);
    }
    const sizeBytes = Math.floor(((dataUrl.split(',')[1]?.length || 0) * 3) / 4);
    if (sizeBytes > MAX_UPLOAD_BYTES) {
      throw new Error('Image is still larger than 1.5 MB after compression. Please choose a smaller photo.');
    }
    return { dataUrl, contentType: targetMime, sizeBytes };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

interface CurriculumStepperViewProps {
  project: Project;
  steps: CurriculumStep[];
  initialSubmission?: any | null;
  initialCertificate?: Certificate | any | null;
  navigate: (path: string) => void;
  onSubmissionUpdated?: (submission: any) => void;
}

export const CurriculumStepperView: React.FC<CurriculumStepperViewProps> = ({
  project,
  steps,
  initialSubmission = null,
  initialCertificate = null,
  navigate,
  onSubmissionUpdated,
}) => {
  const { currentUser } = useAuth();
  const sortedSteps = useMemo(
    () => [...steps].sort((a, b) => (a.order || 0) - (b.order || 0)),
    [steps]
  );

  const [activeIdx, setActiveIdx] = useState(0);
  const [completedStepIds, setCompletedStepIds] = useState<Set<string>>(new Set());
  const [checkedBom, setCheckedBom] = useState<Record<string, boolean>>({});
  const [checkedPins, setCheckedPins] = useState<Record<string, boolean>>({});
  const [revealedViva, setRevealedViva] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Submission state
  const [submission, setSubmission] = useState<any | null>(initialSubmission);
  const [certificate, setCertificate] = useState<any | null>(initialCertificate);
  const [selectedFilePreview, setSelectedFilePreview] = useState<string>('');
  const [compressedPayload, setCompressedPayload] = useState<{
    dataUrl: string;
    contentType: string;
    sizeBytes: number;
  } | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [buildNote, setBuildNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Workbench Mode: Screen Wake Lock
  const wakeLockSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof (navigator as any).wakeLock?.request === 'function';
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<any>(null);

  useEffect(() => {
    setSubmission(initialSubmission);
  }, [initialSubmission]);

  useEffect(() => {
    setCertificate(initialCertificate);
  }, [initialCertificate]);

  useEffect(() => {
    const loadProgress = async () => {
      if (!currentUser) return;
      try {
        const progress = await learningService.getUserProgress(currentUser.uid, project.id);
        if (progress?.completedSteps?.length) {
          setCompletedStepIds(new Set(progress.completedSteps));
        }
      } catch {
        // Ignore progress read error
      }
    };
    void loadProgress();
  }, [currentUser, project.id]);

  useEffect(() => {
    return () => {
      const sentinel = wakeLockRef.current;
      wakeLockRef.current = null;
      if (sentinel && typeof sentinel.release === 'function') {
        sentinel.release().catch(() => {});
      }
    };
  }, []);

  const toggleWakeLock = async () => {
    if (!wakeLockSupported) return;
    if (wakeLockActive) {
      setWakeLockActive(false);
      const sentinel = wakeLockRef.current;
      wakeLockRef.current = null;
      if (sentinel?.release) await sentinel.release().catch(() => {});
      return;
    }
    try {
      const sentinel = await (navigator as any).wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
    } catch {
      setWakeLockActive(false);
    }
  };

  const toggleCompleteStep = async (stepId: string) => {
    const next = new Set(completedStepIds);
    if (next.has(stepId)) next.delete(stepId);
    else next.add(stepId);
    setCompletedStepIds(next);

    if (currentUser) {
      try {
        const arr: string[] = Array.from(next) as string[];
        const completedCount = sortedSteps.filter((s) => next.has(s.id)).length;
        await learningService.saveProgress(currentUser.uid, project.id, {
          completedSteps: arr,
          totalSteps: sortedSteps.length,
          isCompleted: sortedSteps.length > 0 && completedCount >= sortedSteps.length,
          projectSlug: project.slug,
        });
      } catch (err) {
        console.warn('Could not persist step progress:', err);
      }
    }
  };

  const activeStep = sortedSteps[Math.min(activeIdx, Math.max(0, sortedSteps.length - 1))];
  const completedCount = sortedSteps.filter((s) => completedStepIds.has(s.id)).length;
  const totalMinutes = sortedSteps.reduce((acc, s) => acc + (Number(s.estimatedMinutes) || 0), 0);
  const progressPct =
    sortedSteps.length > 0 ? Math.round((completedCount / sortedSteps.length) * 100) : 0;

  const handleCopyCode = (key: string, snippet: string) => {
    navigator.clipboard.writeText(snippet);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitBanner(null);
    setCompressing(true);
    try {
      const compressed = await compressImageToWebP(file);
      setCompressedPayload(compressed);
      setSelectedFilePreview(compressed.dataUrl);
    } catch (err: any) {
      setCompressedPayload(null);
      setSelectedFilePreview('');
      setSubmitBanner({
        type: 'err',
        text: err?.message || 'Unable to process selected photo.',
      });
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmitPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compressedPayload) {
      setSubmitBanner({ type: 'err', text: 'Please select a clear build photo first.' });
      return;
    }
    const cleanNote = buildNote.trim();
    if (cleanNote.length > MAX_NOTE_LENGTH) {
      setSubmitBanner({
        type: 'err',
        text: `Build note must be ${MAX_NOTE_LENGTH} characters or fewer.`,
      });
      return;
    }

    try {
      setSubmitting(true);
      setSubmitBanner(null);
      const res = await learningService.submitBuildPhoto(project.slug, {
        fileBase64: compressedPayload.dataUrl,
        contentType: compressedPayload.contentType,
        buildNote: cleanNote,
      });
      setSubmission(res);
      onSubmissionUpdated?.(res);
      setCompressedPayload(null);
      setSelectedFilePreview('');
      setBuildNote('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (activeStep) {
        const next = new Set(completedStepIds);
        next.add(activeStep.id);
        setCompletedStepIds(next);
      }
      setSubmitBanner({
        type: 'ok',
        text: 'Build photo uploaded securely! A CraftoLearn mentor will review it within 5 days.',
      });
    } catch (err: any) {
      setSubmitBanner({
        type: 'err',
        text: err?.message || 'Upload failed. Please check your connection and try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!activeStep) {
    return null;
  }

  const ActiveIcon = STEP_META[activeStep.stepType]?.icon || BookOpen;
  const subStatus = String(submission?.status || '').toLowerCase();
  const countdownText = formatCountdown(submission?.hoursRemaining, submission?.photoExpiresAt);
  const canUpload = !submission || subStatus === 'rejected' || subStatus === 'expired' || subStatus === 'changes_requested';
  const activeCertId = certificate?.certificateId || submission?.certificateId || null;

  return (
    <div className="space-y-6">
      {/* Top Progress & Workbench Bar */}
      <div className="bg-white border border-[#E1EAE1] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-extrabold uppercase tracking-wider text-[#0D5C23]">
              Digital Lab Progress
            </span>
            <span className="text-[#C8D4C9]">•</span>
            <span className="font-mono font-bold text-[#111C15]">
              {completedCount}/{sortedSteps.length} steps ({progressPct}%)
            </span>
            {totalMinutes > 0 && (
              <>
                <span className="text-[#C8D4C9]">•</span>
                <span className="inline-flex items-center gap-1 text-[#5B6B60] font-medium">
                  <Clock className="w-3.5 h-3.5" />~{totalMinutes} min total
                </span>
              </>
            )}
          </div>
          <div className="w-full sm:w-80 h-2 bg-[#EEF4EE] rounded-full overflow-hidden border border-[#E1EAE1]">
            <div
              className="h-full bg-[#0D5C23] rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {wakeLockSupported && (
            <button
              type="button"
              aria-pressed={wakeLockActive}
              onClick={() => void toggleWakeLock()}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                wakeLockActive
                  ? 'bg-[#EEF6EC] border-[#0D5C23] text-[#0D5C23]'
                  : 'bg-white border-[#E1EAE1] text-[#111C15] hover:border-[#0D5C23]/40'
              }`}
            >
              <Sun className={`w-3.5 h-3.5 ${wakeLockActive ? 'text-[#4E9E18]' : 'text-[#5B6B60]'}`} />
              <span>{wakeLockActive ? 'Screen Awake' : 'Workbench Mode'}</span>
            </button>
          )}

          {activeCertId && (
            <button
              type="button"
              onClick={() => navigate(`/certificate/${activeCertId}`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0D5C23] hover:bg-[#084218] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <Award className="w-3.5 h-3.5" />
              <span>View Certificate</span>
            </button>
          )}

          {!activeCertId && subStatus === 'pending' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-xs font-bold">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>Pending Review{countdownText ? ` • ${countdownText}` : ''}</span>
            </span>
          )}
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Step Navigation Sidebar */}
        <aside className="lg:col-span-4 bg-white border border-[#E1EAE1] rounded-2xl p-4 space-y-3 lg:sticky lg:top-24">
          <div className="px-2 pb-2 border-b border-[#EEF4EE] flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#5B6B60]">
              Lab Steps ({sortedSteps.length})
            </span>
            <span className="text-[11px] font-mono font-bold text-[#0D5C23]">{progressPct}%</span>
          </div>

          <div className="space-y-1.5">
            {sortedSteps.map((step, idx) => {
              const Icon = STEP_META[step.stepType]?.icon || BookOpen;
              const isActive = idx === activeIdx;
              const isDone = completedStepIds.has(step.id);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`w-full flex items-center justify-between gap-2.5 p-3 rounded-xl text-left transition-colors cursor-pointer border ${
                    isActive
                      ? 'bg-[#0D5C23] border-[#0D5C23] text-white'
                      : isDone
                      ? 'bg-[#EEF6EC] border-[#C6E6D0] text-[#111C15] hover:border-[#0D5C23]/40'
                      : 'bg-white border-transparent text-[#111C15] hover:bg-[#F7FAF6]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-mono font-bold shrink-0 ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : isDone
                          ? 'bg-[#4E9E18] text-white'
                          : 'bg-[#EEF4EE] text-[#0D5C23]'
                      }`}
                    >
                      {isDone && !isActive ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{step.title}</p>
                      <p
                        className={`text-[10px] flex items-center gap-1 ${
                          isActive ? 'text-emerald-100' : 'text-[#5B6B60]'
                        }`}
                      >
                        <Icon className="w-3 h-3 shrink-0" />
                        <span className="truncate">{STEP_META[step.stepType]?.label || step.stepType}</span>
                        {step.estimatedMinutes > 0 && <span>• {step.estimatedMinutes}m</span>}
                      </p>
                    </div>
                  </div>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#5B6B60]'}`}
                  />
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Step Content */}
        <div className="lg:col-span-8 bg-white border border-[#E1EAE1] rounded-2xl p-5 sm:p-7 space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#EEF4EE] pb-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#F7FAF6] border border-[#E1EAE1] text-[#111C15]">
                  Step {activeIdx + 1} of {sortedSteps.length}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    STEP_META[activeStep.stepType]?.badgeClass || 'bg-[#EEF6EC] text-[#0D5C23]'
                  }`}
                >
                  <ActiveIcon className="w-3 h-3" />
                  {STEP_META[activeStep.stepType]?.label || activeStep.stepType}
                </span>
                {activeStep.estimatedMinutes > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5B6B60]">
                    <Clock className="w-3 h-3" /> {activeStep.estimatedMinutes} min
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#111C15] tracking-tight">
                {activeStep.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => void toggleCompleteStep(activeStep.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                completedStepIds.has(activeStep.id)
                  ? 'bg-[#EEF6EC] border-[#4E9E18] text-[#0D5C23]'
                  : 'bg-white border-[#E1EAE1] text-[#111C15] hover:border-[#0D5C23]/40'
              }`}
            >
              <CheckCircle2
                className={`w-4 h-4 ${
                  completedStepIds.has(activeStep.id) ? 'text-[#4E9E18]' : 'text-[#5B6B60]'
                }`}
              />
              <span>{completedStepIds.has(activeStep.id) ? 'Completed' : 'Mark Complete'}</span>
            </button>
          </div>

          {/* Step Image */}
          {activeStep.imageUrl && (
            <div className="rounded-xl overflow-hidden border border-[#E1EAE1] bg-[#F7FAF6]">
              <img
                src={activeStep.imageUrl}
                alt={activeStep.title}
                className="w-full max-h-[420px] object-contain mx-auto"
                referrerPolicy="no-referrer"
              />
            </div>
          )}

          {/* Markdown / Text Content */}
          {activeStep.contentMarkdown && (
            <div className="text-sm text-[#1F2D24] leading-relaxed whitespace-pre-wrap">
              {activeStep.contentMarkdown}
            </div>
          )}

          {/* INTRO: BOM Checklist */}
          {activeStep.stepType === 'intro' &&
            activeStep.bomItems &&
            activeStep.bomItems.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0D5C23]">
                  Bill of Materials (Check off before wiring)
                </h3>
                <div className="divide-y divide-[#EEF4EE] border border-[#E1EAE1] rounded-xl overflow-hidden">
                  {activeStep.bomItems.map((item, i) => {
                    const key = `${activeStep.id}-bom-${i}`;
                    const checked = Boolean(checkedBom[key]);
                    return (
                      <div
                        key={key}
                        className={`flex items-center justify-between gap-3 p-3.5 transition-colors ${
                          checked ? 'bg-[#EEF6EC]/70' : 'bg-white'
                        }`}
                      >
                        <label className="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCheckedBom((prev) => ({ ...prev, [key]: !prev[key] }))
                            }
                            className="w-4 h-4 accent-[#0D5C23] rounded shrink-0"
                          />
                          <span
                            className={`text-xs sm:text-sm font-semibold truncate ${
                              checked ? 'line-through text-[#5B6B60]' : 'text-[#111C15]'
                            }`}
                          >
                            {item.partName}
                          </span>
                        </label>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-[#F7FAF6] border border-[#E1EAE1] text-[#111C15]">
                            ×{item.qty}
                          </span>
                          {item.linkedPartSlug && (
                            <button
                              type="button"
                              onClick={() => navigate(`/products/${item.linkedPartSlug}`)}
                              className="text-[11px] font-bold text-[#0D5C23] hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Part</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* PIN CONFIG: Wiring Table */}
          {activeStep.stepType === 'pin_config' &&
            activeStep.pinConfigs &&
            activeStep.pinConfigs.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0D5C23]">
                    Pin-to-Pin Connection Table
                  </h3>
                  <span className="text-[11px] font-mono text-[#5B6B60]">
                    {
                      activeStep.pinConfigs.filter(
                        (_, i) => checkedPins[`${activeStep.id}-pin-${i}`]
                      ).length
                    }
                    /{activeStep.pinConfigs.length} wired
                  </span>
                </div>

                <div className="overflow-x-auto border border-[#E1EAE1] rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#F7FAF6] border-b border-[#E1EAE1] text-[10px] uppercase tracking-wider text-[#5B6B60]">
                      <tr>
                        <th className="p-3 w-10">Done</th>
                        <th className="p-3">Component</th>
                        <th className="p-3">From Pin</th>
                        <th className="p-3">To Board</th>
                        <th className="p-3">To Pin</th>
                        <th className="p-3">Wire</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF4EE]">
                      {activeStep.pinConfigs.map((pin, i) => {
                        const key = `${activeStep.id}-pin-${i}`;
                        const checked = Boolean(checkedPins[key]);
                        return (
                          <React.Fragment key={key}>
                            <tr className={checked ? 'bg-[#EEF6EC]/60' : 'bg-white'}>
                              <td className="p-3">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setCheckedPins((prev) => ({ ...prev, [key]: !prev[key] }))
                                  }
                                  className="w-4 h-4 accent-[#0D5C23] rounded"
                                />
                              </td>
                              <td className="p-3 font-bold text-[#111C15]">{pin.fromComponent}</td>
                              <td className="p-3 font-mono font-bold text-[#0D5C23]">{pin.fromPin}</td>
                              <td className="p-3 text-[#5B6B60] font-medium">{pin.toBoard}</td>
                              <td className="p-3 font-mono font-bold text-sky-800">{pin.toPin}</td>
                              <td className="p-3">
                                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#111C15]">
                                  {pin.wireColor || 'Any'}
                                </span>
                              </td>
                            </tr>
                            {pin.voltageWarning && (
                              <tr className="bg-amber-50/70">
                                <td colSpan={6} className="px-3 py-2 text-[11px] font-semibold text-amber-900">
                                  <span className="inline-flex items-center gap-1.5">
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                    {pin.voltageWarning}
                                  </span>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

          {/* CODE: Firmware Snippet */}
          {activeStep.stepType === 'code' && activeStep.codeSnippet && (
            <div className="rounded-xl overflow-hidden border border-stone-800 bg-[#0E1712]">
              <div className="flex items-center justify-between px-4 py-2.5 bg-[#15241B] border-b border-stone-800">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-300">
                  {activeStep.codeLanguage || 'arduino'}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyCode(activeStep.id, activeStep.codeSnippet || '')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold transition-colors cursor-pointer"
                >
                  {copiedKey === activeStep.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Code</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 overflow-x-auto text-xs font-mono text-emerald-50 leading-relaxed">
                <code>{activeStep.codeSnippet}</code>
              </pre>
            </div>
          )}

          {/* TESTING & VIVA */}
          {activeStep.stepType === 'testing_viva' &&
            activeStep.vivaQuestions &&
            activeStep.vivaQuestions.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0D5C23]">
                  Viva & Self-Check Questions
                </h3>
                <div className="space-y-2.5">
                  {activeStep.vivaQuestions.map((vq, idx) => {
                    const key = `${activeStep.id}-viva-${idx}`;
                    const open = Boolean(revealedViva[key]);
                    return (
                      <div
                        key={key}
                        className="border border-[#E1EAE1] rounded-xl overflow-hidden bg-[#F7FAF6]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedViva((prev) => ({ ...prev, [key]: !prev[key] }))
                          }
                          className="w-full p-3.5 flex items-start justify-between gap-3 text-left cursor-pointer hover:bg-[#EEF4EE] transition-colors"
                        >
                          <div className="space-y-1">
                            <p className="text-xs sm:text-sm font-bold text-[#111C15]">
                              Q{idx + 1}. {vq.question}
                            </p>
                            {vq.concept && (
                              <span className="inline-block text-[10px] font-bold text-[#0D5C23] bg-[#EEF6EC] px-2 py-0.5 rounded-full">
                                {vq.concept}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-bold text-[#0D5C23] shrink-0 mt-0.5">
                            {open ? 'Hide' : 'Reveal Answer'}
                          </span>
                        </button>
                        {open && (
                          <div className="px-4 py-3 bg-white border-t border-[#E1EAE1] text-xs sm:text-sm text-[#1F2D24] leading-relaxed">
                            {vq.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* SUBMISSION: Expiring Build Photo Upload */}
          {activeStep.stepType === 'submission' && (
            <div className="space-y-5">
              {activeStep.submissionPrompt && (
                <div className="p-4 bg-[#EEF6EC] border border-[#C6E6D0] rounded-xl text-xs sm:text-sm text-[#111C15] leading-relaxed">
                  {activeStep.submissionPrompt}
                </div>
              )}

              {/* 5-Day Retention Privacy Notice */}
              <div className="p-3.5 bg-[#F7FAF6] border border-[#E1EAE1] rounded-xl flex items-start gap-2.5 text-xs text-[#5B6B60]">
                <ShieldCheck className="w-4 h-4 text-[#0D5C23] shrink-0 mt-0.5" />
                <span>
                  <strong className="text-[#111C15]">5-Day Private Photo Storage:</strong> Uploaded build photos are stored privately for mentor review and automatically deleted 5 days after upload. Your issued certificate remains permanently verifiable.
                </span>
              </div>

              {/* Current Status Banner */}
              {submission && subStatus === 'approved' && (
                <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                      <Award className="w-4 h-4" />
                      Build Approved &amp; Certified
                    </span>
                    <p className="text-xs text-emerald-900/90">
                      Congratulations! Your dual-signature certificate is ready to download and share on LinkedIn.
                    </p>
                    {activeCertId && (
                      <p className="font-mono text-[11px] font-bold text-[#0D5C23]">
                        ID: {activeCertId}
                      </p>
                    )}
                  </div>
                  {activeCertId && (
                    <button
                      type="button"
                      onClick={() => navigate(`/certificate/${activeCertId}`)}
                      className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#0D5C23] hover:bg-[#084218] text-white text-xs font-bold rounded-xl cursor-pointer"
                    >
                      <Award className="w-4 h-4" />
                      <span>Open Certificate</span>
                    </button>
                  )}
                </div>
              )}

              {submission && subStatus === 'pending' && (
                <div className="p-5 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-900">
                      <Clock className="w-4 h-4 text-amber-600" />
                      Submitted — Pending Mentor Review
                    </span>
                    {countdownText && (
                      <span className="font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-amber-300 text-amber-900">
                        {countdownText}
                      </span>
                    )}
                  </div>
                  {submission.photoSignedUrl && (
                    <img
                      src={submission.photoSignedUrl}
                      alt="Your submitted build"
                      className="max-h-56 rounded-xl border border-amber-200 object-contain bg-white"
                    />
                  )}
                  {submission.buildNote && (
                    <p className="text-xs text-amber-950/90">
                      <strong>Your note:</strong> {submission.buildNote}
                    </p>
                  )}
                  <p className="text-[11px] text-amber-800">
                    Need to submit a clearer angle? You can replace your photo once a mentor requests changes or if the 5-day review window expires.
                  </p>
                </div>
              )}

              {submission && (subStatus === 'rejected' || subStatus === 'changes_requested') && (
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-rose-900">
                      Mentor Requested a Fresh Photo
                    </p>
                    <p className="text-xs text-rose-800 leading-relaxed">
                      {submission.reviewNote || submission.feedback || 'Please upload a clearer photo showing the complete wiring and powered-on project.'}
                    </p>
                  </div>
                </div>
              )}

              {submission && subStatus === 'expired' && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold text-amber-900">
                      Previous Photo Expired (5-Day Auto-Purge)
                    </p>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      {submission.reviewNote ||
                        'Your previous build photo expired after 5 days and was automatically deleted. Upload a fresh photo to continue review.'}
                    </p>
                  </div>
                </div>
              )}

              {submitBanner && (
                <div
                  className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                    submitBanner.type === 'ok'
                      ? 'bg-[#EEF6EC] border-[#C6E6D0] text-[#0D5C23]'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {submitBanner.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{submitBanner.text}</span>
                </div>
              )}

              {canUpload && (
                <form onSubmit={handleSubmitPhoto} className="space-y-4 p-5 border border-[#E1EAE1] rounded-2xl bg-[#F7FAF6]">
                  <div className="space-y-1">
                    <label className="text-xs font-extrabold text-[#111C15] block">
                      {submission ? 'Upload Fresh Build Photo' : 'Upload Build Photo'}
                    </label>
                    <p className="text-[11px] text-[#5B6B60]">
                      JPEG, PNG, or WebP • Automatically compressed client-side to WebP (&le; 1.5 MB)
                    </p>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />

                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <button
                      type="button"
                      disabled={compressing || submitting}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-[#0D5C23]/40 hover:border-[#0D5C23] text-[#0D5C23] rounded-xl text-xs font-bold cursor-pointer transition-colors disabled:opacity-50"
                    >
                      {compressing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Compressing...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-4 h-4" />
                          <span>{compressedPayload ? 'Change Photo' : 'Select Build Photo'}</span>
                        </>
                      )}
                    </button>

                    {compressedPayload && (
                      <span className="text-[11px] font-mono font-bold text-[#0D5C23]">
                        Ready: {(compressedPayload.sizeBytes / 1024).toFixed(0)} KB ({compressedPayload.contentType.replace('image/', '').toUpperCase()})
                      </span>
                    )}
                  </div>

                  {selectedFilePreview && (
                    <div className="rounded-xl overflow-hidden border border-[#C6E6D0] bg-white p-2 max-w-sm">
                      <img
                        src={selectedFilePreview}
                        alt="Compressed build preview"
                        className="w-full max-h-56 object-contain rounded-lg"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label htmlFor="v9-build-note" className="text-xs font-bold text-[#111C15]">
                        Short Build Note (optional)
                      </label>
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          buildNote.length > MAX_NOTE_LENGTH ? 'text-rose-600' : 'text-[#5B6B60]'
                        }`}
                      >
                        {buildNote.length}/{MAX_NOTE_LENGTH}
                      </span>
                    </div>
                    <textarea
                      id="v9-build-note"
                      rows={3}
                      maxLength={MAX_NOTE_LENGTH}
                      value={buildNote}
                      onChange={(e) => setBuildNote(e.target.value)}
                      placeholder="e.g., Wired HC-SR04 with 5V VCC, uploaded firmware, servo sweeps cleanly at 15 cm threshold."
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E1EAE1] rounded-xl text-xs text-[#111C15] focus:outline-hidden focus:border-[#0D5C23]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || compressing || !compressedPayload}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#0D5C23] hover:bg-[#084218] disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Uploading Build...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-4 h-4" />
                        <span>Submit Build for Certification</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Bottom Prev / Next Controls */}
          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#EEF4EE]">
            <button
              type="button"
              disabled={activeIdx <= 0}
              onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#E1EAE1] bg-white hover:bg-[#F7FAF6] disabled:opacity-40 text-[#111C15] rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous Step</span>
            </button>

            <button
              type="button"
              disabled={activeIdx >= sortedSteps.length - 1}
              onClick={() => {
                if (!completedStepIds.has(activeStep.id)) {
                  void toggleCompleteStep(activeStep.id);
                }
                setActiveIdx((i) => Math.min(sortedSteps.length - 1, i + 1));
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0D5C23] hover:bg-[#084218] disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <span>Next Step</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
