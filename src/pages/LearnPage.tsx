import React, { useState, useEffect } from 'react';
import { Project, UserProjectProgress, Certificate } from '../types';
import { projectService } from '../services/projectService';
import { learningService } from '../services/learningService';
import { orderService } from '../services/orderService';
import { certificateService } from '../services/certificateService';
import { useAuth } from '../context/AuthContext';
import { ProjectLessonViewer } from '../components/learning/ProjectLessonViewer';
import { CertificateModal } from '../components/certificate/CertificateModal';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import {
  getOfflineSavedLab,
  isLabSavedOffline,
  listOfflineSavedSlugs,
  removeOfflineSavedLab,
  saveLabForOffline,
} from '../utils/workbench';
import {
  Lock,
  Unlock,
  BookOpen,
  ArrowRight,
  ArrowLeft,
  Clock,
  Award,
  ShoppingBag,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Download,
  WifiOff,
} from 'lucide-react';

interface LearnPageProps {
  slug?: string;
  navigate: (path: string) => void;
}

export const LearnPage: React.FC<LearnPageProps> = ({ slug, navigate }) => {
  const { currentUser } = useAuth();

  // All published projects
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Purchased project identifiers for current user
  const [purchasedIdentifiers, setPurchasedIdentifiers] = useState<Set<string>>(new Set());
  const [userProgressMap, setUserProgressMap] = useState<Record<string, UserProjectProgress>>({});
  const [userCertificatesMap, setUserCertificatesMap] = useState<Record<string, Certificate>>({});
  const [activeCertForModal, setActiveCertForModal] = useState<Certificate | null>(null);

  // Single project view if slug is provided
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [singleProjectAccess, setSingleProjectAccess] = useState<boolean | null>(null);
  const [projectOrderStatus, setProjectOrderStatus] = useState<{
    isVerificationPending: boolean;
    isRejected: boolean;
    isPendingPayment: boolean;
    orderId?: string;
    rejectionReason?: string;
  } | null>(null);
  const [offlineSavedSlugs, setOfflineSavedSlugs] = useState<string[]>(() =>
    listOfflineSavedSlugs()
  );
  const [isUsingOfflineCopy, setIsUsingOfflineCopy] = useState(false);
  const [savingOffline, setSavingOffline] = useState(false);

  const handleToggleSaveOffline = async (project: Project) => {
    if (!project?.slug || savingOffline) return;
    if (isLabSavedOffline(project.slug)) {
      removeOfflineSavedLab(project.slug);
      setOfflineSavedSlugs(listOfflineSavedSlugs());
      return;
    }
    try {
      setSavingOffline(true);
      await saveLabForOffline(project);
      setOfflineSavedSlugs(listOfflineSavedSlugs());
    } finally {
      setSavingOffline(false);
    }
  };

  // Load all projects and user purchase permissions
  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        setError(null);
        setIsUsingOfflineCopy(false);

        // 1. Fetch published projects from Supabase
        const allProjects = await projectService.getPublishedProjects();
        setProjects(allProjects);

        // 2. Fetch user's purchase identifiers & progress if logged in
        if (currentUser) {
          const [purchasedIds, progressRecords, userCerts] = await Promise.all([
            learningService.getPurchasedProjectIdentifiers(currentUser.uid),
            learningService.getAllUserProgress(currentUser.uid),
            certificateService.getUserCertificates(currentUser.uid).catch(() => []),
          ]);
          setPurchasedIdentifiers(purchasedIds);
          setUserProgressMap(progressRecords);

          const certMap: Record<string, Certificate> = {};
          userCerts.forEach((c) => {
            certMap[c.projectId] = c;
          });
          setUserCertificatesMap(certMap);
        } else {
          setPurchasedIdentifiers(new Set());
          setUserProgressMap({});
          setUserCertificatesMap({});
        }

        // 3. If a specific slug is requested (/learn/:slug), locate and verify
        if (slug) {
          let currentTarget = allProjects.find((p) => p.slug === slug);
          if (!currentTarget) {
            currentTarget = (await projectService.getProjectBySlug(slug)) || undefined;
          }

          if (!currentTarget) {
            const offlineCopy = getOfflineSavedLab(slug);
            if (offlineCopy?.project) {
              setSelectedProject(offlineCopy.project);
              setSingleProjectAccess(true);
              setIsUsingOfflineCopy(true);
              setProjectOrderStatus(null);
              return;
            }
          }

          if (currentTarget) {
            setSelectedProject(currentTarget);
            if (currentUser) {
              const hasAccess = await learningService.verifyProjectAccess(currentUser.uid, currentTarget);
              setSingleProjectAccess(hasAccess);

              if (!hasAccess) {
                // Check if the user has an unverified or pending order
                try {
                  const orders = await orderService.getUserOrders(currentUser.uid);
                  const related = orders.filter(
                    (ord) =>
                      ord.orderStatus !== 'cancelled' &&
                      ord.items.some(
                        (item) =>
                          item.productId === currentTarget?.productId ||
                          item.productId === currentTarget?.id ||
                          item.productSlug === currentTarget?.slug
                      )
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
                } catch (ordErr) {
                  console.warn('Could not inspect user orders for lock message:', ordErr);
                  setProjectOrderStatus(null);
                }
              } else {
                setProjectOrderStatus(null);
              }
            } else {
              setSingleProjectAccess(false);
              setProjectOrderStatus(null);
            }
          } else {
            setSelectedProject(null);
            setSingleProjectAccess(null);
            setProjectOrderStatus(null);
          }
        } else {
          setSelectedProject(null);
          setSingleProjectAccess(null);
          setProjectOrderStatus(null);
        }
      } catch (err: any) {
        console.error('Error loading Learn data:', err);
        if (slug) {
          const offlineCopy = getOfflineSavedLab(slug);
          if (offlineCopy?.project) {
            setSelectedProject(offlineCopy.project);
            setSingleProjectAccess(true);
            setIsUsingOfflineCopy(true);
            setError(null);
            return;
          }
        } else {
          const savedSlugs = listOfflineSavedSlugs();
          const savedProjects = savedSlugs
            .map((s) => getOfflineSavedLab(s)?.project)
            .filter((p): p is Project => Boolean(p));
          if (savedProjects.length > 0) {
            setProjects(savedProjects);
            setPurchasedIdentifiers(new Set(savedProjects.map((p) => p.slug)));
            setIsUsingOfflineCopy(true);
            setError(null);
            return;
          }
        }
        setError('Unable to load learning projects. Please check your connection.');
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [slug, currentUser]);

  // Loading skeleton
  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 animate-pulse">
        <div className="h-10 w-48 bg-stone-200 rounded-xl" />
        <div className="h-4 w-96 bg-stone-200 rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-6">
          <div className="h-64 bg-stone-100 rounded-xl border border-stone-200" />
          <div className="h-64 bg-stone-100 rounded-xl border border-stone-200" />
          <div className="h-64 bg-stone-100 rounded-xl border border-stone-200" />
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <EmptyState
          title="Learning Portal Error"
          description={error}
          actionText="Reload Page"
          onAction={() => window.location.reload()}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW B: INDIVIDUAL PROJECT LEARNING GUIDE (/learn/:slug)
  // =========================================================================
  if (slug) {
    if (!selectedProject) {
      return (
        <div className="max-w-4xl mx-auto px-4 py-16">
          <EmptyState
            title="Project Guide Not Found"
            description="The requested project learning guide does not exist or is not published."
            actionText="Back to Learn Hub"
            onAction={() => navigate('/learn')}
          />
        </div>
      );
    }

    // CHECK SECURITY: LOCKED (Not purchased, not verified, or not logged in)
    if (singleProjectAccess === false) {
      return (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-8">
          <button
            type="button"
            onClick={() => navigate('/learn')}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Learn Hub
          </button>

          <div className="bg-white border-2 border-stone-200 rounded-xl p-8 sm:p-12 shadow-xs text-center space-y-6">
            {/* 1. Payment Confirmation In Progress */}
            {projectOrderStatus?.isVerificationPending ? (
              <>
                <div className="w-12 h-12 rounded-xl bg-[#EDF1EE] border border-[#E2E8E4] text-[#111814] flex items-center justify-center mx-auto">
                  <Clock className="w-5 h-5 text-amber-600" />
                </div>

                <div className="space-y-2 max-w-lg mx-auto">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EDF1EE] border border-[#E2E8E4] text-[#111814] text-[11px] font-mono font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    Payment Confirmation Pending
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#111814] tracking-tight">
                    {selectedProject.title} Access Pending
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5A655E] leading-relaxed">
                    Your order is awaiting final confirmation from Razorpay. Once confirmed, this interactive lab guide, pinout schematics, and firmware unlock automatically.
                  </p>
                </div>

                <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate(projectOrderStatus.orderId ? `/payment/confirmed/${projectOrderStatus.orderId}` : '/account/orders')}
                    className="w-full sm:w-auto h-10 px-6 bg-[#0B5D2A] hover:bg-[#07421D] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Check Order Status
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/account/orders')}
                    className="w-full sm:w-auto h-10 px-5 border border-[#E2E8E4] hover:border-[#C8C8C0] bg-white text-[#111814] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    View My Orders
                  </button>
                </div>
              </>
            ) : projectOrderStatus?.isRejected ? (
              /* 2. Online Payment Failed / Incomplete */
              <>
                <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mx-auto">
                  <XCircle className="w-5 h-5" />
                </div>

                <div className="space-y-2 max-w-lg mx-auto">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EDF1EE] border border-[#E2E8E4] text-[#111814] text-[11px] font-mono font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                    Payment Incomplete
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#111814] tracking-tight">
                    Payment Could Not Be Confirmed
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5A655E] leading-relaxed">
                    {projectOrderStatus.rejectionReason
                      ? `Reason: ${projectOrderStatus.rejectionReason}`
                      : 'The previous payment attempt could not be confirmed. Complete checkout securely via Razorpay to unlock this lab.'}
                  </p>
                </div>

                <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate(projectOrderStatus.orderId ? `/payment/${projectOrderStatus.orderId}` : '/account/orders')}
                    className="w-full sm:w-auto h-10 px-6 bg-[#0B5D2A] hover:bg-[#07421D] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Retry Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/contact')}
                    className="w-full sm:w-auto h-10 px-5 border border-[#E2E8E4] hover:border-[#C8C8C0] bg-white text-[#111814] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Contact Support
                  </button>
                </div>
              </>
            ) : projectOrderStatus?.isPendingPayment ? (
              /* 3. Order Placed but Payment Not Yet Completed */
              <>
                <div className="w-12 h-12 rounded-xl bg-[#EDF1EE] border border-[#E2E8E4] text-[#111814] flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>

                <div className="space-y-2 max-w-lg mx-auto">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EDF1EE] border border-[#E2E8E4] text-[#111814] text-[11px] font-mono font-semibold">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    Payment Pending
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#111814] tracking-tight">
                    Complete Payment to Unlock Lab
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5A655E] leading-relaxed">
                    You have an open order for this project kit. Complete checkout via Razorpay to unlock the interactive digital lab immediately.
                  </p>
                </div>

                <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => navigate(projectOrderStatus.orderId ? `/payment/${projectOrderStatus.orderId}` : '/account/orders')}
                    className="w-full sm:w-auto h-10 px-6 bg-[#0B5D2A] hover:bg-[#07421D] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Complete Payment
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${selectedProject.slug}`)}
                    className="w-full sm:w-auto h-10 px-5 border border-[#E2E8E4] hover:border-[#C8C8C0] bg-white text-[#111814] rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    View Project Details
                  </button>
                </div>
              </>
            ) : (
              /* 4. Default Locked State (Not Yet Ordered) */
              <>
                <div className="w-16 h-16 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
                  <Lock className="w-8 h-8" />
                </div>

                <div className="space-y-2 max-w-lg mx-auto">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                    <Lock className="w-3.5 h-3.5" /> Project Kit Purchase Required
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
                    {selectedProject.title} is Locked
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                    Step-by-step guided assembly, interactive diagnostics, wiring diagrams, code libraries, and project submission are included exclusively with the physical hardware kit.
                  </p>
                </div>

                {selectedProject.coverImage && (
                  <div className="max-w-md mx-auto aspect-16/10 rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
                    <img
                      src={selectedProject.coverImage}
                      alt={selectedProject.title}
                      className="w-full h-full object-cover opacity-90"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}

                <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => navigate(`/order-kit/${selectedProject.slug}`)}
                    className="w-full sm:w-auto px-8 py-3.5 bg-[#0B5D2A] text-white rounded-xl text-xs font-bold hover:bg-[#07421D] transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Buy Project Kit (Direct Order)
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${selectedProject.slug}`)}
                    className="w-full sm:w-auto px-6 py-3.5 border border-stone-300 bg-white text-stone-700 rounded-xl text-xs font-bold hover:bg-stone-50 transition-colors cursor-pointer"
                  >
                    View Project Details
                  </button>
                  {!currentUser && (
                    <button
                      type="button"
                      onClick={() => navigate('/login')}
                      className="w-full sm:w-auto px-6 py-3.5 border border-stone-300 text-stone-700 rounded-xl text-xs font-bold hover:bg-stone-50 transition-colors cursor-pointer"
                    >
                      Already purchased? Sign In
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      );
    }

    // UNLOCKED: Render full lesson and lab guide
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {/* Navigation & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-6">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => navigate('/learn')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-600 hover:text-stone-900 transition-colors cursor-pointer mb-1"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Learn Hub
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                <Unlock className="w-3.5 h-3.5" /> UNLOCKED
              </span>
              {offlineSavedSlugs.includes(selectedProject.slug) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EEF6F1] border border-[#C6E6D0] text-[#0B5D2A] text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#4D9A1D]" /> Offline Ready
                </span>
              )}
              {isUsingOfflineCopy && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                  <WifiOff className="w-3.5 h-3.5" /> Viewing Offline Copy
                </span>
              )}
              <Badge
                variant={
                  {
                    Beginner: 'emerald',
                    Intermediate: 'blue',
                    Advanced: 'amber',
                  }[selectedProject.difficulty || 'Beginner'] as 'emerald' | 'blue' | 'amber'
                }
                size="sm"
              >
                {selectedProject.difficulty}
              </Badge>
              {selectedProject.category && (
                <span className="text-xs font-bold text-stone-500 bg-stone-100 px-2.5 py-1 rounded-full">
                  {selectedProject.category}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-stone-900 tracking-tight">
              {selectedProject.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="save-lab-offline-btn"
              disabled={savingOffline}
              onClick={() => void handleToggleSaveOffline(selectedProject)}
              className={`px-4 py-2 border rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                offlineSavedSlugs.includes(selectedProject.slug)
                  ? 'bg-[#EEF6F1] border-[#0B5D2A]/40 text-[#0B5D2A] hover:bg-[#E1F0E7]'
                  : 'border-stone-200 text-stone-700 bg-white hover:bg-stone-50'
              }`}
            >
              {offlineSavedSlugs.includes(selectedProject.slug) ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#4D9A1D]" />
                  <span>Offline Ready</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-[#0B5D2A]" />
                  <span>{savingOffline ? 'Saving...' : 'Save Lab Offline'}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => navigate(`/projects/${selectedProject.slug}`)}
              className="px-4 py-2 border border-stone-200 text-stone-700 bg-white hover:bg-stone-50 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              View Kit Specifications
            </button>
          </div>
        </div>

        {/* Lesson & Lab Guide Component */}
        <ProjectLessonViewer project={selectedProject} navigate={navigate} />
      </div>
    );
  }

  // =========================================================================
  // VIEW A: LEARN LANDING PAGE (/learn)
  // =========================================================================

  // Partition projects into UNLOCKED and LOCKED
  const isProjectUnlocked = (p: Project): boolean => {
    if (!currentUser) return false;
    return (
      purchasedIdentifiers.has(p.id) ||
      purchasedIdentifiers.has(p.slug) ||
      (!!p.productId && purchasedIdentifiers.has(p.productId))
    );
  };

  const unlockedProjects = projects.filter(isProjectUnlocked);
  const lockedProjects = projects.filter((p) => !isProjectUnlocked(p));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-12">
      {/* Top Header */}
      <div className="space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold">
          <BookOpen className="w-3.5 h-3.5" />
          Interactive STEM Lab
        </div>
        <h1 className="text-3xl sm:text-5xl font-extrabold text-stone-900 tracking-tight">
          LEARN
        </h1>
        <p className="text-sm sm:text-base text-stone-600 max-w-2xl leading-relaxed font-normal">
          Hands-on guided assembly, circuit wiring diagrams, firmware code, and project milestone submissions for your physical STEM hardware kits.
        </p>
      </div>

      {/* ===================================================================== */}
      {/* SECTION 1: UNLOCKED PROJECTS */}
      {/* ===================================================================== */}
      <section className="space-y-6">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <div className="flex items-center gap-2">
            <Unlock className="w-5 h-5 text-emerald-700" />
            <h2 className="text-lg sm:text-xl font-bold text-stone-900 tracking-tight uppercase">
              UNLOCKED
            </h2>
          </div>
          {currentUser && unlockedProjects.length > 0 && (
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
              {unlockedProjects.length} {unlockedProjects.length === 1 ? 'Kit' : 'Kits'} Available
            </span>
          )}
        </div>

        {currentUser ? (
          unlockedProjects.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {unlockedProjects.map((proj) => {
                const progress = userProgressMap[proj.id];
                const completedStepsCount = progress?.completedSteps?.length || 0;
                const totalSteps = progress?.totalSteps || (proj.buildSteps?.length || 0);

                return (
                  <div
                    key={proj.id}
                    className="bg-white border-2 border-emerald-600/30 rounded-xl overflow-hidden shadow-xs hover:border-emerald-600 transition-all flex flex-col justify-between"
                  >
                    <div>
                      {/* Project Image */}
                      <div className="aspect-16/9 bg-stone-100 relative overflow-hidden">
                        {proj.coverImage || proj.thumbnail ? (
                          <img
                            src={proj.coverImage || proj.thumbnail}
                            alt={proj.title}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-stone-900 text-stone-400">
                            <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                              CraftoLearn Kit
                            </span>
                          </div>
                        )}
                        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-800/90 backdrop-blur-xs text-white text-[11px] font-bold shadow-xs">
                            <Unlock className="w-3 h-3 text-emerald-300" /> UNLOCKED
                          </span>
                          {offlineSavedSlugs.includes(proj.slug) && (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white/95 text-[#0B5D2A] text-[10px] font-bold shadow-xs">
                              <CheckCircle2 className="w-3 h-3 text-[#4D9A1D]" /> Offline Ready
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Content */}
                      <div className="p-5 space-y-3">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              {
                                Beginner: 'emerald',
                                Intermediate: 'blue',
                                Advanced: 'amber',
                              }[proj.difficulty || 'Beginner'] as 'emerald' | 'blue' | 'amber'
                            }
                            size="sm"
                          >
                            {proj.difficulty}
                          </Badge>
                          {(proj.estimatedBuildTime || proj.estimatedTime) && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500">
                              <Clock className="w-3 h-3 text-stone-400" />
                              {proj.estimatedBuildTime || proj.estimatedTime}
                            </span>
                          )}
                        </div>

                        <h3 className="text-lg font-bold text-stone-900 tracking-tight line-clamp-1">
                          {proj.title}
                        </h3>
                        <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed font-normal">
                          {proj.shortDescription || proj.description}
                        </p>

                        {/* Certificate status if certified */}
                        {userCertificatesMap[proj.id] && (
                          <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-between">
                            <span className="text-[11px] font-bold text-emerald-900 flex items-center gap-1.5">
                              <Award className="w-4 h-4 text-emerald-600" />
                              Official Certificate Issued
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveCertForModal(userCertificatesMap[proj.id]);
                              }}
                              className="text-[10px] font-extrabold text-emerald-800 hover:text-emerald-950 underline cursor-pointer"
                            >
                              View Credential
                            </button>
                          </div>
                        )}

                        {/* Real Progress (only if recorded) */}
                        {progress && totalSteps > 0 && (
                          <div className="pt-2 space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-bold text-stone-600">
                              <span>Progress</span>
                              <span>
                                {completedStepsCount} / {totalSteps} steps completed
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-stone-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 rounded-full"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.round((completedStepsCount / totalSteps) * 100)
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action */}
                    <div className="p-5 pt-0">
                      <button
                        type="button"
                        onClick={() => navigate(`/learn/${proj.slug}`)}
                        className="w-full py-3 bg-[#0B5D2A] text-white rounded-xl text-xs font-bold hover:bg-[#07421D] transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <span>Continue Learning</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-stone-50 border border-stone-200 rounded-xl p-8 sm:p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-white border border-stone-200 text-stone-400 flex items-center justify-center mx-auto">
                <BookOpen className="w-6 h-6 text-stone-500" />
              </div>
              <div className="space-y-1 max-w-sm mx-auto">
                <h3 className="text-base font-bold text-stone-900">No projects unlocked yet</h3>
                <p className="text-xs text-stone-600 leading-relaxed font-normal">
                  Your learning guides will automatically unlock here when you purchase any Complete Project Kit.
                </p>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/projects')}
                  className="px-6 py-2.5 bg-[#0B5D2A] text-white rounded-xl text-xs font-bold hover:bg-[#07421D] transition-colors cursor-pointer shadow-xs"
                >
                  Explore Projects →
                </button>
              </div>
            </div>
          )
        ) : (
          <div className="bg-stone-50 border border-stone-200 rounded-xl p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-white border border-stone-200 text-stone-400 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6 text-stone-500" />
            </div>
            <div className="space-y-1 max-w-sm mx-auto">
              <h3 className="text-base font-bold text-stone-900">
                Sign in to view your unlocked learning kits
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed font-normal">
                Access your step-by-step guides, code repositories, and project submission tracker.
              </p>
            </div>
            <div className="pt-2 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="px-6 py-2.5 bg-[#0B5D2A] text-white rounded-xl text-xs font-bold hover:bg-[#07421D] transition-colors cursor-pointer shadow-xs"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => navigate('/projects')}
                className="px-6 py-2.5 border border-stone-300 bg-white text-stone-700 rounded-xl text-xs font-bold hover:bg-stone-50 transition-colors cursor-pointer"
              >
                Explore Projects →
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ===================================================================== */}
      {/* SECTION 2: LOCKED PROJECTS */}
      {/* ===================================================================== */}
      {lockedProjects.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-center justify-between border-b border-stone-200 pb-3">
            <div className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-stone-400" />
              <h2 className="text-lg sm:text-xl font-bold text-stone-900 tracking-tight uppercase">
                LOCKED
              </h2>
            </div>
            <span className="text-xs text-stone-500 font-medium">
              Purchase Kit to Unlock Full Lab Guide
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {lockedProjects.map((proj) => (
              <div
                key={proj.id}
                className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-2xs hover:border-stone-300 transition-all flex flex-col justify-between opacity-95"
              >
                <div>
                  {/* Project Image Preview */}
                  <div className="aspect-16/9 bg-stone-100 relative overflow-hidden">
                    {proj.coverImage || proj.thumbnail ? (
                      <img
                        src={proj.coverImage || proj.thumbnail}
                        alt={proj.title}
                        className="w-full h-full object-cover filter grayscale-20"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-stone-900 text-stone-400">
                        <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                          CraftoLearn Kit
                        </span>
                      </div>
                    )}
                    <div className="absolute top-3 left-3">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-stone-900/80 backdrop-blur-xs text-white text-[11px] font-bold">
                        <Lock className="w-3 h-3 text-stone-300" /> LOCKED
                      </span>
                    </div>
                  </div>

                  {/* Preview Metadata */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          {
                            Beginner: 'emerald',
                            Intermediate: 'blue',
                            Advanced: 'amber',
                          }[proj.difficulty || 'Beginner'] as 'emerald' | 'blue' | 'amber'
                        }
                        size="sm"
                      >
                        {proj.difficulty}
                      </Badge>
                      {(proj.estimatedBuildTime || proj.estimatedTime) && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500">
                          <Clock className="w-3 h-3 text-stone-400" />
                          {proj.estimatedBuildTime || proj.estimatedTime}
                        </span>
                      )}
                    </div>

                    <h3 className="text-lg font-bold text-stone-900 tracking-tight line-clamp-1">
                      {proj.title}
                    </h3>
                    <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed font-normal">
                      {proj.shortDescription || proj.description}
                    </p>

                    <div className="pt-2 flex items-center gap-2 text-[11px] text-amber-800 font-medium bg-amber-50/80 p-2.5 rounded-xl border border-amber-100">
                      <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                      <span>Purchase Project Kit to unlock the full learning experience.</span>
                    </div>
                  </div>
                </div>

                {/* Buy Project Kit CTA */}
                <div className="p-5 pt-0 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${proj.slug}`)}
                    className="py-2.5 bg-stone-100 text-stone-700 rounded-xl text-xs font-bold hover:bg-stone-200 transition-colors flex items-center justify-center cursor-pointer"
                  >
                    View Details
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/order-kit/${proj.slug}`)}
                    className="py-2.5 bg-[#0B5D2A] text-white rounded-xl text-xs font-bold hover:bg-[#07421D] transition-colors flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Order Kit</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {/* Certificate Viewer Modal */}
      {activeCertForModal && (
        <CertificateModal
          isOpen={!!activeCertForModal}
          onClose={() => setActiveCertForModal(null)}
          certificate={activeCertForModal}
          navigate={navigate}
        />
      )}
    </div>
  );
};
