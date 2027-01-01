import React, { Suspense, lazy, useState, useEffect, useCallback } from 'react';
import { Project, Certificate } from '../types';
import { projectService } from '../services/projectService';
import { learningService } from '../services/learningService';
import { orderService } from '../services/orderService';
import { certificateService } from '../services/certificateService';
import { useAuth } from '../context/AuthContext';
import { GuideStepPlayer } from '../components/learning/GuideStepPlayer';
const CertificateModal = lazy(() =>
  import('../components/certificate/CertificateModal').then((m) => ({
    default: m.CertificateModal,
  }))
);
import { EmptyState } from '../components/common/EmptyState';
import { GuideStep, normalizeGuideSteps } from '../utils/guideSteps';
import { isOrderItemPureSparePart } from '../utils/orderLab';
import { loadMonoFont } from '../utils/lazyFonts';
import { doesRowMatchSlug } from '../config/slugAliases';
import {
  Lock,
  BookOpen,
  ArrowRight,
  ArrowLeft,
  Clock,
  ShoppingBag,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Cpu,
} from 'lucide-react';

interface LearnPageProps {
  slug?: string;
  navigate: (path: string) => void;
}

const KNOWN_ACRONYMS: Record<string, string> = {
  esp32: 'ESP32',
  esp8266: 'ESP8266',
  wifi: 'WiFi',
  'wi-fi': 'Wi-Fi',
  '2wd': '2WD',
  '4wd': '4WD',
  iot: 'IoT',
  diy: 'DIY',
  stem: 'STEM',
  led: 'LED',
  lcd: 'LCD',
  oled: 'OLED',
  ir: 'IR',
  rfid: 'RFID',
  gps: 'GPS',
  gsm: 'GSM',
  pwm: 'PWM',
  usb: 'USB',
  i2c: 'I2C',
  spi: 'SPI',
  dc: 'DC',
  ac: 'AC',
  ic: 'IC',
  pcb: 'PCB',
};

function formatKitTitle(raw?: string): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return 'Project Kit';
  const letters = cleaned.replace(/[^A-Za-z]/g, '');
  const isAllCaps = letters.length > 3 && letters === letters.toUpperCase();
  if (!isAllCaps) return cleaned;
  return cleaned
    .toLowerCase()
    .split(/\s+/)
    .map((word) => {
      const lower = word.toLowerCase();
      if (KNOWN_ACRONYMS[lower]) return KNOWN_ACRONYMS[lower];
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function getLocalCompletedStepCount(slug: string): number {
  try {
    const raw = window.localStorage.getItem(`cl_guide_done_${slug}`);
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return Math.min(5, new Set(parsed.filter((n) => Number(n) >= 1 && Number(n) <= 5)).size);
    }
    return 0;
  } catch {
    return 0;
  }
}

export const LearnPage: React.FC<LearnPageProps> = ({ slug, navigate }) => {
  const { currentUser, loading: authLoading } = useAuth();

  useEffect(() => {
    loadMonoFont();
  }, []);

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [purchasedIdentifiers, setPurchasedIdentifiers] = useState<Set<string>>(new Set());
  const [userCertificatesMap, setUserCertificatesMap] = useState<Record<string, Certificate>>({});
  const [userSubmissionsMap, setUserSubmissionsMap] = useState<Record<string, any>>({});
  const [activeCertForModal, setActiveCertForModal] = useState<Certificate | null>(null);

  // Single guide view (/learn/:slug)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [singleProjectAccess, setSingleProjectAccess] = useState<boolean | null>(null);
  const [guideSteps, setGuideSteps] = useState<GuideStep[]>([]);
  const [guideSubmission, setGuideSubmission] = useState<any | null>(null);
  const [guideCertificate, setGuideCertificate] = useState<Record<string, any> | null>(null);
  const [projectOrderStatus, setProjectOrderStatus] = useState<{
    isVerificationPending: boolean;
    isRejected: boolean;
    isPendingPayment: boolean;
    orderId?: string;
    rejectionReason?: string;
  } | null>(null);

  const loadLearnData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const allProjects = await projectService.getPublishedProjects();
      setProjects(allProjects);

      if (currentUser) {
        const [hubPayload, purchasedIds, userCerts, userSubs] = await Promise.all([
          learningService.fetchStudentLearnHub().catch(() => null),
          learningService.getPurchasedProjectIdentifiers(currentUser.uid),
          certificateService.getUserCertificates(currentUser.uid).catch(() => []),
          learningService.getUserSubmissions(currentUser.uid).catch(() => []),
        ]);

        const mergedIds = new Set<string>();
        purchasedIds.forEach((id) => mergedIds.add(String(id).toLowerCase()));
        if (hubPayload?.unlockedSlugs) {
          hubPayload.unlockedSlugs.forEach((s) => mergedIds.add(String(s).toLowerCase()));
        }
        if (Array.isArray(hubPayload?.kits)) {
          hubPayload.kits.forEach((k) => {
            if (k.unlocked) {
              mergedIds.add(String(k.id).toLowerCase());
              mergedIds.add(String(k.slug).toLowerCase());
              if (k.productId) mergedIds.add(String(k.productId).toLowerCase());
            }
          });
        }
        setPurchasedIdentifiers(mergedIds);

        const certMap: Record<string, Certificate> = {};
        userCerts.forEach((c) => {
          if (c.projectId) certMap[c.projectId] = c;
          if (c.projectSlug) certMap[c.projectSlug] = c;
        });
        setUserCertificatesMap(certMap);

        const subMap: Record<string, any> = {};
        userSubs.forEach((s) => {
          const key = s.projectSlug || s.projectId;
          if (key && !subMap[key]) subMap[key] = s;
        });
        setUserSubmissionsMap(subMap);
      } else {
        setPurchasedIdentifiers(new Set());
        setUserCertificatesMap({});
        setUserSubmissionsMap({});
      }

      if (slug) {
        let currentTarget = allProjects.find((p) => doesRowMatchSlug('project', p as any, slug));
        if (!currentTarget) {
          currentTarget = (await projectService.getProjectBySlug(slug)) || undefined;
        }

        if (currentTarget) {
          setSelectedProject(currentTarget);

          if (currentUser) {
            // Authoritative server payload (includes 5-step guideSteps, submission w/ 30-min signed URL, certificate)
            let serverUnlocked: boolean | null = null;
            try {
              const payload = await learningService.fetchStudentLearnLab(slug);
              serverUnlocked = Boolean(payload?.isUnlocked);
              const resolvedSteps =
                Array.isArray(payload?.guideSteps) && payload.guideSteps.length === 5
                  ? payload.guideSteps
                  : normalizeGuideSteps({
                      ...currentTarget,
                      ...(payload?.project || {}),
                      curriculumSteps: payload?.curriculumSteps || currentTarget.curriculumSteps,
                    });
              setGuideSteps(resolvedSteps);
              setGuideSubmission(payload?.submission || null);
              setGuideCertificate(payload?.certificate || null);
            } catch (apiErr) {
              console.warn('Falling back to client entitlement check for guide:', apiErr);
              setGuideSteps(normalizeGuideSteps(currentTarget));
              setGuideSubmission(null);
              setGuideCertificate(null);
            }

            const hasAccess =
              serverUnlocked !== null
                ? serverUnlocked
                : await learningService.verifyProjectAccess(currentUser.uid, currentTarget);
            setSingleProjectAccess(hasAccess);

            if (!hasAccess) {
              try {
                const orders = await orderService.getUserOrders(currentUser.uid);
                const related = orders.filter(
                  (ord) =>
                    ord.orderStatus !== 'cancelled' &&
                    ord.items.some((item) => {
                      if (isOrderItemPureSparePart(item)) return false;
                      return (
                        item.productId === currentTarget?.productId ||
                        item.product_id === currentTarget?.productId ||
                        item.productId === currentTarget?.id ||
                        item.product_id === currentTarget?.id ||
                        item.projectId === currentTarget?.id ||
                        item.project_id === currentTarget?.id ||
                        item.productSlug === currentTarget?.slug ||
                        item.projectSlug === currentTarget?.slug ||
                        item.project_slug === currentTarget?.slug ||
                        item.linkedProjectSlug === currentTarget?.slug
                      );
                    })
                );

                const pendingVerif = related.find((o) => o.paymentStatus === 'verification_pending');
                const rejected = related.find((o) => o.paymentStatus === 'rejected');
                const pendingPay = related.find((o) => o.paymentStatus === 'pending');

                if (pendingVerif) {
                  setProjectOrderStatus({
                    isVerificationPending: true,
                    isRejected: false,
                    isPendingPayment: false,
                    orderId: pendingVerif.id,
                  });
                } else if (rejected) {
                  setProjectOrderStatus({
                    isVerificationPending: false,
                    isRejected: true,
                    isPendingPayment: false,
                    orderId: rejected.id,
                    rejectionReason: rejected.paymentRejectionReason,
                  });
                } else if (pendingPay) {
                  setProjectOrderStatus({
                    isVerificationPending: false,
                    isRejected: false,
                    isPendingPayment: true,
                    orderId: pendingPay.id,
                  });
                } else {
                  setProjectOrderStatus(null);
                }
              } catch {
                setProjectOrderStatus(null);
              }
            } else {
              setProjectOrderStatus(null);
            }
          } else {
            setSingleProjectAccess(false);
            setGuideSteps(normalizeGuideSteps(currentTarget));
            setGuideSubmission(null);
            setGuideCertificate(null);
            setProjectOrderStatus(null);
          }
        } else {
          setSelectedProject(null);
          setSingleProjectAccess(null);
          setGuideSteps([]);
          setGuideSubmission(null);
          setGuideCertificate(null);
          setProjectOrderStatus(null);
        }
      } else {
        setSelectedProject(null);
        setSingleProjectAccess(null);
        setGuideSteps([]);
        setGuideSubmission(null);
        setGuideCertificate(null);
        setProjectOrderStatus(null);
      }
    } catch (err) {
      console.error('Error loading Learn guides:', err);
      setError('Unable to load your guides. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [slug, currentUser]);

  useEffect(() => {
    if (authLoading) return;
    void loadLearnData();
  }, [authLoading, loadLearnData]);

  if (authLoading || loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6 skeleton-shimmer">
        <div className="h-9 w-40 bg-[#EAECEB] rounded-lg" />
        <div className="h-4 w-72 bg-[#F5F6F5] rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pt-4">
          <div className="h-64 bg-[#F5F6F5] rounded-2xl border border-[#EAECEB]" />
          <div className="h-64 bg-[#F5F6F5] rounded-2xl border border-[#EAECEB]" />
          <div className="h-64 bg-[#F5F6F5] rounded-2xl border border-[#EAECEB]" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <EmptyState
          title="Could Not Load Guides"
          description={error}
          actionText="Retry"
          onAction={() => void loadLearnData()}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW B: 5-STEP LINEAR PROJECT GUIDE (/learn/:slug)
  // =========================================================================
  if (slug) {
    if (!selectedProject) {
      return (
        <div className="max-w-3xl mx-auto px-4 py-16">
          <EmptyState
            title="Project Guide Not Found"
            description="This project guide does not exist or is not published yet."
            actionText="Back to Learn"
            onAction={() => navigate('/learn')}
          />
        </div>
      );
    }

    const displayTitle = formatKitTitle(selectedProject.title);

    if (singleProjectAccess === false) {
      const hasOrderBanner = Boolean(
        projectOrderStatus?.isVerificationPending ||
          projectOrderStatus?.isRejected ||
          projectOrderStatus?.isPendingPayment
      );
      return (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-5">
          <button
            type="button"
            onClick={() => navigate('/learn')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#647068] hover:text-[#111613] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Learn</span>
          </button>

          <div
            className={
              hasOrderBanner
                ? 'bg-white border border-[#EAECEB] rounded-2xl p-7 sm:p-10 text-center space-y-5'
                : 'space-y-5'
            }
          >
            {projectOrderStatus?.isVerificationPending ? (
              <>
                <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">
                    Payment Verification Pending
                  </span>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#111613] tracking-tight">
                    {displayTitle} Unlocks Soon
                  </h1>
                  <p className="text-xs sm:text-sm text-[#647068] leading-relaxed">
                    Your UPI payment is being verified. As soon as it is confirmed, all 5 steps of this project guide will unlock automatically.
                  </p>
                </div>
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        projectOrderStatus.orderId
                          ? `/orders/${projectOrderStatus.orderId}`
                          : '/account/orders'
                      )
                    }
                    className="w-full sm:w-auto h-10 px-6 bg-[#0B5D2A] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    Check Order Status
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/account/orders')}
                    className="w-full sm:w-auto h-10 px-5 border border-[#EAECEB] bg-white hover:bg-[#F5F6F5] text-[#111613] rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    My Orders
                  </button>
                </div>
              </>
            ) : projectOrderStatus?.isRejected ? (
              <>
                <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mx-auto">
                  <XCircle className="w-5 h-5" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold">
                    Payment Incomplete
                  </span>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#111613] tracking-tight">
                    Payment Could Not Be Confirmed
                  </h1>
                  <p className="text-xs sm:text-sm text-[#647068] leading-relaxed">
                    {projectOrderStatus.rejectionReason
                      ? `Reason: ${projectOrderStatus.rejectionReason}`
                      : 'Please complete your UPI payment to unlock this 5-step project guide.'}
                  </p>
                </div>
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        projectOrderStatus.orderId
                          ? `/orders/${projectOrderStatus.orderId}`
                          : '/account/orders'
                      )
                    }
                    className="w-full sm:w-auto h-10 px-6 bg-[#0B5D2A] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    View Order &amp; Pay
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/contact')}
                    className="w-full sm:w-auto h-10 px-5 border border-[#EAECEB] bg-white hover:bg-[#F5F6F5] text-[#111613] rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    Contact Support
                  </button>
                </div>
              </>
            ) : projectOrderStatus?.isPendingPayment ? (
              <>
                <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">
                    Payment Pending
                  </span>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#111613] tracking-tight">
                    Finish Payment to Unlock Guide
                  </h1>
                  <p className="text-xs sm:text-sm text-[#647068] leading-relaxed">
                    Complete your UPI order payment to unlock the checklist, firmware code, diagram, and certificate submission.
                  </p>
                </div>
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        projectOrderStatus.orderId
                          ? `/orders/${projectOrderStatus.orderId}`
                          : '/account/orders'
                      )
                    }
                    className="w-full sm:w-auto h-10 px-6 bg-[#0B5D2A] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    Complete Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${selectedProject.slug}`)}
                    className="w-full sm:w-auto h-10 px-5 border border-[#EAECEB] bg-white hover:bg-[#F5F6F5] text-[#111613] rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    View Kit Details
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2563EB]">
                      <Lock className="w-3.5 h-3.5" />
                      Free Preview (Steps 1–2 of 5)
                    </span>
                    <h1 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                      {displayTitle}
                    </h1>
                    <p className="text-xs text-[#334155]">
                      Preview the Intro and Component Checklist free. Purchase the Project Kit to unlock firmware code, wiring diagram, and certificate submission.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate(`/order-kit/${selectedProject.slug}`)}
                      className="h-9 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Buy Kit to Unlock</span>
                    </button>
                    {!currentUser && (
                      <button
                        type="button"
                        onClick={() => navigate(`/login?redirect=/learn/${selectedProject.slug}`)}
                        className="h-9 px-3.5 border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] rounded-xl text-xs font-bold cursor-pointer transition-colors"
                      >
                        Sign In
                      </button>
                    )}
                  </div>
                </div>

                <GuideStepPlayer
                  projectSlug={selectedProject.slug}
                  projectTitle={displayTitle}
                  guideSteps={guideSteps.length === 5 ? guideSteps : normalizeGuideSteps(selectedProject)}
                  initialSubmission={null}
                  initialCertificate={null}
                  navigate={navigate}
                  isPreviewOnly={true}
                  isSignedIn={Boolean(currentUser)}
                  onBuyKit={() => navigate(`/order-kit/${selectedProject.slug}`)}
                  onSignIn={() => navigate(`/login?redirect=/learn/${selectedProject.slug}`)}
                />
              </>
            )}
          </div>
        </div>
      );
    }

    const activeSteps = guideSteps.length === 5 ? guideSteps : normalizeGuideSteps(selectedProject);

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-28 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/learn')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#647068] hover:text-[#111613] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Guides</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(`/projects/${selectedProject.slug}`)}
            className="text-xs font-semibold text-[#647068] hover:text-[#0B5D2A] transition-colors cursor-pointer"
          >
            Kit Details →
          </button>
        </div>

        <GuideStepPlayer
          projectSlug={selectedProject.slug}
          projectTitle={displayTitle}
          guideSteps={activeSteps}
          initialSubmission={guideSubmission}
          initialCertificate={guideCertificate}
          navigate={navigate}
          onSubmissionUpdated={(sub) => setGuideSubmission(sub)}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW A: CLEAN LEARN HUB (/learn)
  // =========================================================================
  const isProjectUnlocked = (p: Project): boolean => {
    if (!currentUser) return false;
    return (
      purchasedIdentifiers.has(String(p.id).toLowerCase()) ||
      purchasedIdentifiers.has(String(p.slug).toLowerCase()) ||
      (!!p.productId && purchasedIdentifiers.has(String(p.productId).toLowerCase()))
    );
  };

  const unlockedProjects = projects.filter(isProjectUnlocked);
  const lockedProjects = projects.filter((p) => !isProjectUnlocked(p));

  const getKitStatusBadge = (proj: Project) => {
    const cert = userCertificatesMap[proj.id] || userCertificatesMap[proj.slug];
    const sub = userSubmissionsMap[proj.slug] || userSubmissionsMap[proj.id];

    if (cert || sub?.status === 'approved') {
      return {
        label: 'Verified ✓',
        className: 'bg-[#EFF6FF] text-[#0B5D2A] border-[#C6E6D0]',
        icon: CheckCircle2,
      };
    }
    if (sub?.status === 'pending') {
      return {
        label: 'Under Review',
        className: 'bg-amber-50 text-amber-800 border-amber-200',
        icon: Clock,
      };
    }
    if (sub?.status === 'rejected' || sub?.status === 'changes_requested' || sub?.status === 'expired') {
      return {
        label: 'Action Needed',
        className: 'bg-rose-50 text-rose-700 border-rose-200',
        icon: AlertCircle,
      };
    }
    return {
      label: 'Continue',
      className: 'bg-[#F5F6F5] text-[#111613] border-[#EAECEB]',
      icon: BookOpen,
    };
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      {/* Clean Header */}
      <header className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111613] tracking-tight">
          Learn
        </h1>
        <p className="text-sm text-[#647068]">
          Follow step-by-step guides for your CraftoLearn kits
        </p>
      </header>

      {/* Section 1: Your Unlocked Kits */}
      <section className="space-y-4">
        <div className="flex items-center justify-between border-b border-[#EAECEB] pb-2.5">
          <h2 className="text-sm sm:text-base font-extrabold text-[#111613] tracking-tight">
            Your Unlocked Kits
          </h2>
          {currentUser && unlockedProjects.length > 0 && (
            <span className="text-xs font-mono font-bold text-[#0B5D2A]">
              {unlockedProjects.length} {unlockedProjects.length === 1 ? 'kit' : 'kits'}
            </span>
          )}
        </div>

        {currentUser ? (
          unlockedProjects.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {unlockedProjects.map((proj) => {
                const displayTitle = formatKitTitle(proj.title);
                const status = getKitStatusBadge(proj);
                const StatusIcon = status.icon;
                const cert = userCertificatesMap[proj.id] || userCertificatesMap[proj.slug];
                const completedCount = cert ? 5 : getLocalCompletedStepCount(proj.slug);
                const progressPct = Math.round((completedCount / 5) * 100);
                const hasStarted = completedCount > 0 || Boolean(cert);

                return (
                  <div
                    key={proj.id}
                    className="bg-white border border-[#EAECEB] rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[#0B5D2A]/40 transition-colors"
                  >
                    <div>
                      <div className="aspect-16/9 bg-[#F5F6F5] relative overflow-hidden">
                        {proj.coverImage || proj.thumbnail ? (
                          <img
                            src={proj.coverImage || proj.thumbnail}
                            alt={displayTitle}
                            width={400}
                            height={300}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#647068]">
                            <Cpu className="w-7 h-7 opacity-40" />
                          </div>
                        )}
                      </div>

                      <div className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-extrabold text-[#111613] leading-snug line-clamp-2">
                            {displayTitle}
                          </h3>
                          <span
                            className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${status.className}`}
                          >
                            <StatusIcon className="w-3 h-3" />
                            <span>{status.label}</span>
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] font-mono text-[#647068]">
                            <span>Step {completedCount} of 5</span>
                            <span>{progressPct}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-[#EAECEB] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#0B5D2A] rounded-full transition-all duration-300"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="px-4 pb-4 pt-1 space-y-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/learn/${proj.slug}`)}
                        className="w-full h-10 bg-[#0B5D2A] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span>{hasStarted ? 'Continue Learning' : 'Start Guide'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      {cert && (
                        <button
                          type="button"
                          onClick={() => setActiveCertForModal(cert)}
                          className="w-full h-8 text-[11px] font-bold text-[#0B5D2A] hover:underline cursor-pointer"
                        >
                          View Certificate
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-[#F5F6F5] border border-[#EAECEB] rounded-2xl p-8 text-center space-y-3">
              <div className="w-11 h-11 rounded-xl bg-white border border-[#EAECEB] text-[#647068] flex items-center justify-center mx-auto">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-sm mx-auto">
                <h3 className="text-sm font-extrabold text-[#111613]">No unlocked guides yet</h3>
                <p className="text-xs text-[#647068] leading-relaxed">
                  Buy any Complete Project Kit to unlock its 5-step guide — Intro, Checklist, Code, Diagram, and Certificate.
                </p>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/kits')}
                  className="h-10 px-6 bg-[#0B5D2A] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Browse Kits
                </button>
              </div>
            </div>
          )
        ) : (
          <div className="bg-[#F5F6F5] border border-[#EAECEB] rounded-2xl p-8 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-white border border-[#EAECEB] text-[#647068] flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <h3 className="text-sm font-extrabold text-[#111613]">Sign in to open your guides</h3>
              <p className="text-xs text-[#647068] leading-relaxed">
                Access your purchased kit checklists, code sketches, diagrams, and verified certificates.
              </p>
            </div>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/login?redirect=/learn')}
                className="h-10 px-6 bg-[#0B5D2A] hover:bg-[#1D4ED8] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => navigate('/kits')}
                className="h-10 px-5 border border-[#EAECEB] bg-white hover:bg-[#F5F6F5] text-[#111613] rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Browse Kits
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Explore More Kits (Locked) */}
      {lockedProjects.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#EAECEB] pb-2.5">
            <h2 className="text-sm sm:text-base font-extrabold text-[#111613] tracking-tight">
              Explore More Kits
            </h2>
            <span className="text-xs text-[#647068]">5-step guide included with kit</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {lockedProjects.map((proj) => {
              const displayTitle = formatKitTitle(proj.title);
              return (
                <div
                  key={proj.id}
                  className="bg-white border border-[#EAECEB] rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-16/9 bg-[#F5F6F5] relative overflow-hidden">
                      {proj.coverImage || proj.thumbnail ? (
                        <img
                          src={proj.coverImage || proj.thumbnail}
                          alt={displayTitle}
                          width={400}
                          height={300}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[#647068]">
                          <Cpu className="w-7 h-7 opacity-35" />
                        </div>
                      )}
                      <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/95 border border-[#EAECEB] text-[#111613] text-[10px] font-bold">
                        <Lock className="w-2.5 h-2.5 text-[#647068]" />
                        <span>Locked</span>
                      </span>
                    </div>

                    <div className="p-4 space-y-1.5">
                      <h3 className="text-sm font-extrabold text-[#111613] leading-snug line-clamp-1">
                        {displayTitle}
                      </h3>
                      <p className="text-xs text-[#647068] line-clamp-2 leading-relaxed">
                        {proj.shortDescription || proj.description || 'Complete hardware kit with 5-step project guide.'}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 pb-4">
                    <button
                      type="button"
                      onClick={() => navigate(`/projects/${proj.slug}`)}
                      className="w-full h-9 border border-[#EAECEB] bg-[#F5F6F5] hover:bg-[#EAECEB] text-[#111613] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                    >
                      <span>View Kit</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeCertForModal && (
        <Suspense fallback={null}>
          <CertificateModal
            isOpen={!!activeCertForModal}
            onClose={() => setActiveCertForModal(null)}
            certificate={activeCertForModal}
            navigate={navigate}
          />
        </Suspense>
      )}
    </div>
  );
};
