import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Award,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Lock,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShoppingBag,
  Upload,
  X,
  XCircle,
  BookOpen,
  ListChecks,
  Cpu,
} from 'lucide-react';
import { buildLearnPreviewState } from '../../utils/v76Guardrails';
import {
  formatPhotoCountdown,
  GuideChecklistStep,
  GuideCodeStep,
  GuideDiagramStep,
  GuideIntroStep,
  GuideStep,
  GuideSubmitStep,
  sanitizeStudentProse,
} from '../../utils/guideSteps';
import { learningService } from '../../services/learningService';
import { GuideLanguageToggle } from './GuideLanguageToggle';

interface GuideSubmissionInfo {
  id?: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired' | 'changes_requested';
  buildNote?: string;
  reviewNote?: string;
  submittedAt?: string;
  photoExpiresAt?: string | null;
  photoPurgedAt?: string | null;
  hoursRemaining?: number | null;
  photoUrl?: string | null;
  photoSignedUrl?: string | null;
  photoExpired?: boolean;
  certificateId?: string | null;
}

interface GuideStepPlayerProps {
  projectSlug: string;
  projectTitle: string;
  guideSteps: GuideStep[];
  initialSubmission: GuideSubmissionInfo | null;
  initialCertificate: Record<string, any> | null;
  navigate: (path: string) => void;
  onSubmissionUpdated?: (sub: GuideSubmissionInfo | null) => void;
  isPreviewOnly?: boolean;
  isSignedIn?: boolean;
  onBuyKit?: () => void;
  onSignIn?: () => void;
}

const STEP_META: Array<{ label: string; shortLabel: string; icon: any }> = [
  { label: 'Intro', shortLabel: 'Intro', icon: BookOpen },
  { label: 'Component Checklist', shortLabel: 'Checklist', icon: ListChecks },
  { label: 'Code', shortLabel: 'Code', icon: Code2 },
  { label: 'Diagram', shortLabel: 'Diagram', icon: ImageIcon },
  { label: 'Submit', shortLabel: 'Submit', icon: Camera },
];

function getChecklistStorageKey(slug: string) {
  return `cl_checklist_${slug}`;
}

function getCompletedStepsKey(slug: string) {
  return `cl_guide_done_${slug}`;
}

async function compressBuildPhoto(file: File): Promise<{ base64: string; contentType: string; sizeKb: number }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Selected file is not a valid image.'));
    image.src = dataUrl;
  });

  const maxDim = 1280;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas unavailable for image compression.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const tryFormats: Array<{ mime: string; quality: number }> = [
    { mime: 'image/webp', quality: 0.8 },
    { mime: 'image/webp', quality: 0.65 },
    { mime: 'image/jpeg', quality: 0.72 },
    { mime: 'image/jpeg', quality: 0.55 },
  ];

  const targetMaxBytes = 350 * 1024;
  let bestUrl = canvas.toDataURL('image/jpeg', 0.55);
  let bestMime = 'image/jpeg';

  for (const fmt of tryFormats) {
    const candidate = canvas.toDataURL(fmt.mime, fmt.quality);
    if (!candidate.startsWith(`data:${fmt.mime}`)) continue;
    const base64Body = candidate.split(',')[1] || '';
    const approxBytes = Math.floor((base64Body.length * 3) / 4);
    bestUrl = candidate;
    bestMime = fmt.mime;
    if (approxBytes <= targetMaxBytes) break;
  }

  const base64Body = bestUrl.split(',')[1] || '';
  const sizeKb = Math.max(1, Math.round((base64Body.length * 3) / 4 / 1024));
  return { base64: bestUrl, contentType: bestMime, sizeKb };
}

export const GuideStepPlayer: React.FC<GuideStepPlayerProps> = ({
  projectSlug,
  projectTitle,
  guideSteps,
  initialSubmission,
  initialCertificate,
  navigate,
  onSubmissionUpdated,
  isPreviewOnly = false,
  isSignedIn = false,
  onBuyKit,
  onSignIn,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const initialStepIndex = useMemo(() => {
    if (typeof window === 'undefined') return 0;
    const params = new URLSearchParams(window.location.search);
    const raw = Number(params.get('step'));
    if (Number.isFinite(raw) && raw >= 1 && raw <= 5) {
      return raw - 1;
    }
    return 0;
  }, [projectSlug]);

  const [activeIndex, setActiveIndex] = useState<number>(initialStepIndex);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = window.localStorage.getItem(getCompletedStepsKey(projectSlug));
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((n) => typeof n === 'number')) : new Set();
    } catch {
      return new Set();
    }
  });

  // Checklist saved in localStorage
  const [checkedItems, setCheckedItems] = useState<Set<number>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = window.localStorage.getItem(getChecklistStorageKey(projectSlug));
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((n) => typeof n === 'number')) : new Set();
    } catch {
      return new Set();
    }
  });

  // Code step state
  const [copiedCode, setCopiedCode] = useState(false);
  const [showOptionalCode, setShowOptionalCode] = useState(false);

  // Diagram & submitted photo lightbox state
  const [zoomOpen, setZoomOpen] = useState(false);
  const [photoLightboxUrl, setPhotoLightboxUrl] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ dragging: boolean; startX: number; startY: number; origX: number; origY: number }>({
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  // Submit step state
  const [submission, setSubmission] = useState<GuideSubmissionInfo | null>(initialSubmission);
  const [replaceMode, setReplaceMode] = useState(false);
  const [selectedFileUrl, setSelectedFileUrl] = useState<string | null>(null);
  const [selectedFileMime, setSelectedFileMime] = useState<string>('image/webp');
  const [selectedFileSizeKb, setSelectedFileSizeKb] = useState<number>(0);
  const [buildNote, setBuildNote] = useState('');
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSubmission(initialSubmission);
  }, [initialSubmission]);

  useEffect(() => {
    try {
      window.localStorage.setItem(getCompletedStepsKey(projectSlug), JSON.stringify(Array.from(completedSteps)));
    } catch {
      // Ignore storage errors
    }
  }, [completedSteps, projectSlug]);

  useEffect(() => {
    try {
      window.localStorage.setItem(getChecklistStorageKey(projectSlug), JSON.stringify(Array.from(checkedItems)));
    } catch {
      // Ignore storage errors
    }
  }, [checkedItems, projectSlug]);

  const markCompleted = (idx: number) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      next.add(idx);
      return next;
    });
  };

  const goToStep = (idx: number, markCurrentDone = false) => {
    if (markCurrentDone) markCompleted(activeIndex);
    const clamped = Math.max(0, Math.min(guideSteps.length - 1, idx));
    setActiveIndex(clamped);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('step', String(clamped + 1));
      window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    }
    containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const currentStep = guideSteps[activeIndex] || guideSteps[0];

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleDownloadCode = (code: string, language: string) => {
    const ext = language === 'micropython' ? 'py' : language === 'cpp' ? 'cpp' : 'ino';
    const filename = `${projectSlug.replace(/[^a-z0-9-_]/gi, '_') || 'craftolearn_kit'}.${ext}`;
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePickPhoto = async (file: File | null | undefined) => {
    if (!file) return;
    setSubmitError(null);
    setSubmitSuccess(null);
    if (!file.type.startsWith('image/')) {
      setSubmitError('Please pick a JPEG, PNG, or WebP image.');
      return;
    }
    try {
      setCompressing(true);
      const compressed = await compressBuildPhoto(file);
      setSelectedFileUrl(compressed.base64);
      setSelectedFileMime(compressed.contentType);
      setSelectedFileSizeKb(compressed.sizeKb);
    } catch (err: any) {
      setSubmitError(err?.message || 'Unable to process image.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmitBuild = async () => {
    if (!selectedFileUrl) {
      setSubmitError('Please select or capture a build photo first.');
      return;
    }
    try {
      setSubmitting(true);
      setSubmitError(null);
      setSubmitSuccess(null);
      const res = await learningService.submitBuildPhoto(projectSlug, {
        fileBase64: selectedFileUrl,
        contentType: selectedFileMime,
        buildNote: buildNote.trim(),
      });
      const updated: GuideSubmissionInfo = {
        id: res.id,
        status: 'pending',
        buildNote: res.buildNote || buildNote.trim(),
        reviewNote: '',
        submittedAt: res.submittedAt || new Date().toISOString(),
        photoExpiresAt: res.photoExpiresAt,
        hoursRemaining: res.hoursRemaining ?? 120,
        photoUrl: selectedFileUrl,
        photoSignedUrl: selectedFileUrl,
        photoExpired: false,
      };
      setSubmission(updated);
      onSubmissionUpdated?.(updated);
      setReplaceMode(false);
      setSelectedFileUrl(null);
      setBuildNote('');
      markCompleted(4);
      setSubmitSuccess('Submitted for review! Our team will verify your build shortly.');
    } catch (err: any) {
      setSubmitError(err?.message || 'Upload failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetZoom = () => {
    setZoomScale(1);
    setPan({ x: 0, y: 0 });
  };

  const certificateId =
    initialCertificate?.certificateId ||
    initialCertificate?.id ||
    submission?.certificateId ||
    null;

  const isApproved = submission?.status === 'approved' || Boolean(certificateId);
  const isPending = submission?.status === 'pending' && !isApproved;
  const isRejectedOrExpired =
    !isApproved &&
    (submission?.status === 'rejected' ||
      submission?.status === 'expired' ||
      submission?.status === 'changes_requested');
  const showUploadForm = !isApproved && (!isPending || replaceMode);

  const renderIntro = (step: GuideIntroStep) => (
    <div className="space-y-5">
      {step.coverImageUrl && (
        <div className="rounded-2xl overflow-hidden border border-[#E4EBE6] bg-[#F4F7F5] aspect-video">
          <img
            src={step.coverImageUrl}
            alt={projectTitle}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {step.difficulty && (
          <span className="px-3 py-1 rounded-full bg-[#EFF6FF] text-[#2563EB] border border-[#C6E6D0] text-xs font-bold">
            {step.difficulty}
          </span>
        )}
        {step.buildTime && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-stone-100 text-stone-700 text-xs font-semibold">
            <Clock className="w-3.5 h-3.5" />
            {step.buildTime}
          </span>
        )}
      </div>

      <div className="space-y-2">
        <h2 className="text-xl sm:text-2xl font-extrabold text-stone-900 tracking-tight">
          {step.title || 'Introduction'}
        </h2>
        <p className="text-sm sm:text-[15px] text-stone-600 leading-relaxed whitespace-pre-line">
          {step.overview}
        </p>
      </div>

      {step.outcomes && step.outcomes.length > 0 && (
        <div className="rounded-2xl bg-[#F4F8F4] border border-[#DCE8DE] p-4 space-y-2.5">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#2563EB]">
            What You&apos;ll Build &amp; Learn
          </p>
          <ul className="space-y-2">
            {step.outcomes.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-sm text-stone-700">
                <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  const renderChecklist = (step: GuideChecklistStep) => {
    const items = step.items || [];
    const checkedCount = items.reduce((acc, _it, idx) => acc + (checkedItems.has(idx) ? 1 : 0), 0);

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold text-stone-900">{step.title || 'Component Checklist'}</h2>
            <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
              Tap each item as you unpack it from your kit box.
            </p>
          </div>
          <span className="inline-flex items-center self-start px-3 py-1.5 rounded-full bg-[#EFF6FF] border border-[#C6E6D0] text-[#2563EB] text-xs font-extrabold font-mono">
            {checkedCount} of {items.length} parts ready
          </span>
        </div>

        {items.length === 0 ? (
          <div className="p-8 rounded-2xl border border-dashed border-stone-300 bg-stone-50 text-center space-y-1">
            <p className="text-sm font-bold text-stone-800">Checklist is being updated</p>
            <p className="text-xs text-stone-500">You can move ahead to the next step anytime.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item, idx) => {
              const checked = checkedItems.has(idx);
              const rawName = String(item.name || '').trim();
              const qtyMatch = rawName.match(/^(\d+)\s*[x×]\s+(.+)$/i);
              const displayName = qtyMatch ? qtyMatch[2].trim() : rawName;
              const displayQty =
                qtyMatch && (item.qty === 1 || item.qty === '1' || item.qty == null || item.qty === '')
                  ? Number(qtyMatch[1])
                  : item.qty ?? 1;
              return (
                <button
                  key={`${displayName}-${idx}`}
                  type="button"
                  onClick={() => {
                    setCheckedItems((prev) => {
                      const next = new Set(prev);
                      if (next.has(idx)) next.delete(idx);
                      else next.add(idx);
                      return next;
                    });
                  }}
                  className={`w-full flex items-center gap-3.5 p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    checked
                      ? 'bg-[#EFF6FF] border-[#86C89A] text-stone-900'
                      : 'bg-white border-stone-200 hover:border-[#2563EB]/40 text-stone-900'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border-2 transition-colors ${
                      checked
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'border-stone-300 bg-white'
                    }`}
                  >
                    {checked && <Check className="w-4 h-4 stroke-[3]" />}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-bold leading-snug ${
                        checked ? 'line-through text-stone-500' : 'text-stone-900'
                      }`}
                    >
                      {displayName}
                    </p>
                    {item.note && (
                      <p className="text-xs text-stone-500 mt-0.5">{item.note}</p>
                    )}
                  </div>

                  <span className="px-2.5 py-1 rounded-lg bg-stone-100 text-stone-700 text-xs font-mono font-bold shrink-0">
                    x{displayQty}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderCode = (step: GuideCodeStep) => {
    const hasCode = Boolean(step.codeSnippet && step.codeSnippet.trim());
    const lines = hasCode ? step.codeSnippet.replace(/\r\n/g, '\n').split('\n') : [];
    const extLabel = step.language === 'micropython' ? '.py' : step.language === 'cpp' ? '.cpp' : '.ino';

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-stone-900">
            {step.title || (step.isNoCode ? 'Setup & Calibration' : 'Code & Upload')}
          </h2>
          {step.instructions && (
            <p className="text-sm text-stone-600 leading-relaxed whitespace-pre-line mt-1.5">
              {step.instructions}
            </p>
          )}
        </div>

        {step.isNoCode && (
          <div className="rounded-2xl bg-[#EFF6FF] border border-[#C6E6D0] p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#0B5D2A]">No coding needed for this kit</p>
              <p className="text-xs text-stone-700">
                Simply connect the components using the Diagram in Step 4 and power it on.
              </p>
            </div>
          </div>
        )}

        {step.isNoCode && hasCode && (
          <button
            type="button"
            onClick={() => setShowOptionalCode((v) => !v)}
            className="text-xs font-bold text-[#2563EB] underline cursor-pointer"
          >
            {showOptionalCode ? 'Hide optional upgrade code' : 'Show optional upgrade code'}
          </button>
        )}

        {hasCode && (!step.isNoCode || showOptionalCode) && (
          <div className="rounded-2xl overflow-hidden border border-stone-800 bg-[#0F1712] text-stone-100">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#16221A] border-b border-stone-800">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-300">
                {step.language || 'arduino'} · {lines.length} lines
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyCode(step.codeSnippet)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#0A4A1C] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadCode(step.codeSnippet, step.language)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-100 text-xs font-bold cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download {extLabel}</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[420px] overflow-y-auto p-4 font-mono text-xs leading-relaxed">
              <table className="w-full border-collapse">
                <tbody>
                  {lines.map((line, i) => (
                    <tr key={i}>
                      <td className="select-none pr-4 text-right text-stone-500 align-top w-8">
                        {i + 1}
                      </td>
                      <td className="whitespace-pre text-emerald-50">{line || ' '}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!step.isNoCode && !hasCode && (
          <div className="p-8 rounded-2xl border border-dashed border-stone-300 bg-stone-50 text-center space-y-1">
            <Code2 className="w-6 h-6 mx-auto text-stone-400" />
            <p className="text-sm font-bold text-stone-800">Code snippet coming soon</p>
            <p className="text-xs text-stone-500">Check back shortly or proceed to the Diagram step.</p>
          </div>
        )}
      </div>
    );
  };

  const renderDiagram = (step: GuideDiagramStep) => {
    const cleanCaption = sanitizeStudentProse(step.caption, { stripListMarkers: true });
    const cleanSafetyNote = sanitizeStudentProse(step.safetyNote, { stripListMarkers: true });

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-stone-900">{step.title || 'Circuit & Wiring Diagram'}</h2>
          {cleanCaption && (
            <p className="text-sm text-stone-600 mt-1 whitespace-pre-line">{cleanCaption}</p>
          )}
        </div>

        {step.diagramImageUrl ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                resetZoom();
                setZoomOpen(true);
              }}
              className="group relative block w-full rounded-2xl overflow-hidden border border-stone-200 bg-white cursor-zoom-in"
            >
              <img
                src={step.diagramImageUrl}
                alt={`${projectTitle} circuit diagram`}
                className="w-full max-h-[520px] object-contain bg-white"
              />
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-900/80 text-white text-xs font-bold absolute bottom-3 right-3 shadow-sm group-hover:bg-[#2563EB] transition-colors">
                <Maximize2 className="w-3.5 h-3.5" />
                Tap to Zoom / Fullscreen
              </span>
            </button>
          </div>
        ) : (
          <div className="p-12 rounded-2xl border border-dashed border-stone-300 bg-stone-50 text-center space-y-2">
            <ImageIcon className="w-8 h-8 mx-auto text-stone-400" />
            <p className="text-sm font-bold text-stone-800">Diagram image coming soon</p>
            <p className="text-xs text-stone-500">
              Use the wiring reference notes below if listed while our team uploads the high-res diagram.
            </p>
          </div>
        )}

        {cleanSafetyNote && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900">Safety Check</p>
              <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">{cleanSafetyNote}</p>
            </div>
          </div>
        )}

        {step.wiringNotes && step.wiringNotes.length > 0 && (
          <div className="rounded-2xl border border-stone-200 bg-stone-50/70 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-stone-200 bg-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#2563EB]" />
              <span className="text-xs font-extrabold text-stone-900">Quick Wiring Reference</span>
            </div>
            <div className="divide-y divide-stone-200">
              {step.wiringNotes.map((w, idx) => (
                <div key={idx} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                  <div className="font-mono font-bold text-stone-900">
                    {w.from} <span className="text-[#2563EB] mx-1">→</span> {w.to}
                  </div>
                  {w.note && <span className="text-stone-600">{w.note}</span>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderSubmit = (step: GuideSubmitStep) => {
    const activePhotoUrl = submission?.photoUrl || submission?.photoSignedUrl || null;
    const expiryLabel = formatPhotoCountdown(submission?.hoursRemaining, submission?.photoExpiresAt);

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-stone-900">{step.title || 'Submit & Get Certificate'}</h2>
          <p className="text-sm text-stone-600 mt-1">{step.submissionPrompt}</p>
        </div>

        {/* 1-line privacy note */}
        <p className="text-xs text-stone-600 bg-[#F4F8F4] border border-[#DCE8DE] rounded-xl px-3.5 py-2.5 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#2563EB] shrink-0" />
          <span>Your build photo is kept privately for 5 days for verification and auto-deleted afterward.</span>
        </p>

        {submitSuccess && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{submitSuccess}</span>
          </div>
        )}

        {submitError && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
            <XCircle className="w-4 h-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Approved */}
        {isApproved && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center mx-auto">
              <Award className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-extrabold text-emerald-950">Verified! Certificate Ready</h3>
              <p className="text-xs sm:text-sm text-emerald-800">
                Your project build passed verification. View, share, or order a printed copy of your official CraftoLearn certificate.
              </p>
            </div>
            {certificateId && (
              <button
                type="button"
                onClick={() => navigate(`/certificate/${certificateId}`)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold cursor-pointer transition-colors"
              >
                <Award className="w-4 h-4" />
                <span>View Certificate</span>
                <ExternalLink className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Pending Verification */}
        {isPending && !replaceMode && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
                <Clock className="w-3.5 h-3.5" />
                Pending Admin Verification
              </span>
              <span className="text-xs font-mono font-bold text-amber-900">{expiryLabel}</span>
            </div>

            {activePhotoUrl && (
              <button
                type="button"
                onClick={() => setPhotoLightboxUrl(activePhotoUrl)}
                className="group relative block w-full aspect-16/10 max-h-72 rounded-2xl overflow-hidden border border-amber-200 bg-stone-100 cursor-zoom-in"
              >
                <img
                  src={activePhotoUrl}
                  alt="Your submitted build"
                  className="w-full h-full object-cover"
                />
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-stone-900/80 text-white text-xs font-bold absolute bottom-3 right-3 shadow-sm group-hover:bg-[#2563EB] transition-colors">
                  <Maximize2 className="w-3.5 h-3.5" />
                  Tap to View Full Photo
                </span>
              </button>
            )}

            {submission?.buildNote && (
              <p className="text-xs text-stone-700 bg-white border border-amber-100 rounded-xl px-3 py-2 italic">
                &ldquo;{submission.buildNote}&rdquo;
              </p>
            )}

            <button
              type="button"
              onClick={() => setReplaceMode(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Replace photo
            </button>
          </div>
        )}

        {/* Rejected / Expired Alert */}
        {isRejectedOrExpired && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 space-y-1.5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-rose-800 flex items-center gap-1.5">
              <XCircle className="w-4 h-4" />
              {submission?.status === 'expired' ? 'Photo Expired — Upload New Photo' : 'Action Needed — Upload New Photo'}
            </p>
            <p className="text-sm text-rose-900">
              {submission?.reviewNote || 'Please upload a clearer photo of your completed build.'}
            </p>
          </div>
        )}

        {/* Upload Form */}
        {showUploadForm && (
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handlePickPhoto(e.target.files?.[0])}
              className="hidden"
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void handlePickPhoto(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center cursor-pointer transition-colors ${
                dragActive
                  ? 'border-[#2563EB] bg-[#EFF6FF]'
                  : selectedFileUrl
                    ? 'border-[#86C89A] bg-[#F4F8F4]'
                    : 'border-stone-300 bg-stone-50 hover:border-[#2563EB]/60'
              }`}
            >
              {compressing ? (
                <div className="space-y-2 py-4">
                  <Loader2 className="w-7 h-7 animate-spin text-[#2563EB] mx-auto" />
                  <p className="text-xs font-bold text-stone-700">Optimizing photo for fast upload...</p>
                </div>
              ) : selectedFileUrl ? (
                <div className="space-y-3">
                  <img
                    src={selectedFileUrl}
                    alt="Selected build preview"
                    className="max-h-64 mx-auto rounded-xl border border-stone-200 object-contain bg-white"
                  />
                  <p className="text-xs font-semibold text-[#2563EB]">
                    Ready to submit ({selectedFileSizeKb} KB) · Tap to change photo
                  </p>
                </div>
              ) : (
                <div className="space-y-2 py-2">
                  <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto">
                    <Upload className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-stone-900">
                    Tap to take a photo or upload from gallery
                  </p>
                  <p className="text-xs text-stone-500">
                    JPEG, PNG, or WebP · Auto-compressed under 350 KB
                  </p>
                </div>
              )}
            </div>

            {step.tips && step.tips.length > 0 && (
              <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {step.tips.map((tip, i) => (
                  <li key={i} className="text-[11px] text-stone-600 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2">
                    {tip}
                  </li>
                ))}
              </ul>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700">Optional note for reviewer</label>
              <textarea
                rows={2}
                maxLength={300}
                value={buildNote}
                onChange={(e) => setBuildNote(e.target.value)}
                placeholder="e.g., Tested with 5V USB and LED blinks cleanly!"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl bg-white focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!selectedFileUrl || submitting || compressing}
                onClick={() => void handleSubmitBuild()}
                className="flex-1 min-w-[200px] py-3.5 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-colors"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4" />
                    <span>Submit for Verification</span>
                  </>
                )}
              </button>
              {replaceMode && (
                <button
                  type="button"
                  onClick={() => {
                    setReplaceMode(false);
                    setSelectedFileUrl(null);
                  }}
                  className="py-3.5 px-4 rounded-xl border border-stone-200 text-stone-700 text-xs font-bold cursor-pointer hover:bg-stone-50"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const previewState = buildLearnPreviewState(guideSteps, !isPreviewOnly);
  const currentLocked = previewState.isStepLocked(activeIndex);

  return (
    <div ref={containerRef} className="space-y-5 pb-40 md:pb-24 scroll-mt-20">
      {/* Compact 5-Step Linear Stepper */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {STEP_META.map((meta, idx) => {
          const isActive = idx === activeIndex;
          const isLocked = previewState.isStepLocked(idx);
          const isDone = !isLocked && (completedSteps.has(idx) || (idx === 4 && isApproved));
          const Icon = isLocked ? Lock : meta.icon;
          return (
            <button
              key={meta.shortLabel}
              type="button"
              onClick={() => goToStep(idx)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-xs'
                  : isLocked
                    ? 'bg-stone-50 border-stone-200 text-stone-500 hover:border-stone-300'
                    : isDone
                      ? 'bg-[#EFF6FF] border-[#86C89A] text-[#2563EB]'
                      : 'bg-white border-stone-200 text-stone-600 hover:border-stone-300'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : isDone
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-stone-100 text-stone-600'
                }`}
              >
                {isLocked ? (
                  <Lock className="w-2.5 h-2.5" />
                ) : isDone && !isActive ? (
                  <Check className="w-3 h-3 stroke-[3]" />
                ) : (
                  idx + 1
                )}
              </span>
              <Icon className="w-3.5 h-3.5 hidden sm:inline" />
              <span>{meta.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Optional English / Hinglish Safety & Quick-Start Toggle */}
      <GuideLanguageToggle />

      {/* Single Focused Card Per Step */}
      <div className="rounded-3xl bg-white border border-[#E4EBE6] p-5 sm:p-7 shadow-xs">
        {currentLocked ? (
          <div className="py-10 px-4 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[11px] font-bold">
                Step {activeIndex + 1} of {guideSteps.length} · Locked
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">
                Purchase the Project Kit to Unlock {STEP_META[activeIndex]?.label || 'This Step'}
              </h2>
              <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                Steps 1–{previewState.freeStepCount} are free to preview. Full firmware code, circuit diagrams, and certificate submission unlock automatically after buying the physical Project Kit.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => (onBuyKit ? onBuyKit() : navigate(`/order-kit/${projectSlug}`))}
                className="h-10 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Buy Project Kit</span>
              </button>
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={() =>
                    onSignIn ? onSignIn() : navigate(`/login?redirect=/learn/${projectSlug}`)
                  }
                  className="h-10 px-4 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                >
                  Already own it? Sign In
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            {currentStep.stepType === 'intro' && renderIntro(currentStep)}
            {currentStep.stepType === 'checklist' && renderChecklist(currentStep)}
            {currentStep.stepType === 'code' && renderCode(currentStep)}
            {currentStep.stepType === 'diagram' && renderDiagram(currentStep)}
            {currentStep.stepType === 'submit' && renderSubmit(currentStep)}
          </>
        )}
      </div>

      {/* Sticky Bottom Navigation Bar (sits cleanly above MobileBottomNav on mobile) */}
      <div className="fixed bottom-[calc(64px+env(safe-area-inset-bottom))] md:bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-sm border-t border-stone-200 px-4 py-3 md:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          {activeIndex > 0 ? (
            <button
              type="button"
              onClick={() => goToStep(activeIndex - 1)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-stone-800 text-xs sm:text-sm font-bold cursor-pointer hover:bg-stone-50"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          ) : (
            <div className="w-[84px]" aria-hidden="true" />
          )}

          <span className="text-xs font-mono font-bold text-stone-500">
            Step {activeIndex + 1} of {guideSteps.length}
          </span>

          {activeIndex < guideSteps.length - 1 ? (
            <button
              type="button"
              onClick={() => goToStep(activeIndex + 1, true)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              <span>Next</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/learn')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#C6E6D0] text-[#2563EB] text-xs sm:text-sm font-bold cursor-pointer hover:bg-[#DFF0DC]"
            >
              <span>All Guides</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Fullscreen Zoomable Diagram Lightbox */}
      {zoomOpen && currentStep.stepType === 'diagram' && currentStep.diagramImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col"
          onClick={() => setZoomOpen(false)}
        >
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 text-white border-b border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs sm:text-sm font-bold truncate">{projectTitle} · Diagram</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.max(1, Math.round((s - 0.5) * 10) / 10))}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                aria-label="Zoom out"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono font-bold w-12 text-center">
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoomScale((s) => Math.min(4, Math.round((s + 0.5) * 10) / 10))}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                aria-label="Zoom in"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={resetZoom}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="p-2 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                aria-label="Close diagram"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 overflow-hidden flex items-center justify-center p-4 touch-none"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => {
              if (zoomScale <= 1) return;
              dragRef.current = {
                dragging: true,
                startX: e.clientX,
                startY: e.clientY,
                origX: pan.x,
                origY: pan.y,
              };
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.dragging) return;
              setPan({
                x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
                y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
              });
            }}
            onPointerUp={() => {
              dragRef.current.dragging = false;
            }}
            onPointerLeave={() => {
              dragRef.current.dragging = false;
            }}
          >
            <img
              src={currentStep.diagramImageUrl}
              alt={`${projectTitle} circuit diagram zoomed`}
              draggable={false}
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoomScale})`,
                transition: dragRef.current.dragging ? 'none' : 'transform 150ms ease-out',
              }}
              className="max-w-full max-h-full object-contain select-none"
            />
          </div>
        </div>
      )}

      {/* Fullscreen Submitted Build Photo Lightbox */}
      {photoLightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex flex-col"
          onClick={() => setPhotoLightboxUrl(null)}
        >
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 text-white border-b border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-xs sm:text-sm font-bold truncate">
              {projectTitle} · Submitted Build Photo
            </span>
            <button
              type="button"
              onClick={() => setPhotoLightboxUrl(null)}
              className="p-2 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
              aria-label="Close photo"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="flex-1 overflow-auto flex items-center justify-center p-4"
            onClick={() => setPhotoLightboxUrl(null)}
          >
            <img
              src={photoLightboxUrl}
              alt="Full submitted build"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-full object-contain rounded-xl select-none"
            />
          </div>
        </div>
      )}
    </div>
  );
};
