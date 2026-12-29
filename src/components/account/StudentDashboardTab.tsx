import React, { useEffect, useState, useMemo } from 'react';
import {
  Sparkles,
  BookOpen,
  Award,
  CheckCircle2,
  Clock,
  ArrowRight,
  TrendingUp,
  Package,
  Layers,
  ChevronRight,
  ShieldCheck,
  Send,
  ExternalLink,
  Flame,
} from 'lucide-react';
import { UserProfile, Project, UserProjectProgress, Certificate, ProjectSubmission, Order } from '../../types';
import { projectService } from '../../services/projectService';
import { orderService } from '../../services/orderService';
import { learningService } from '../../services/learningService';
import { certificateService } from '../../services/certificateService';

interface StudentDashboardTabProps {
  userProfile: UserProfile;
  navigate: (path: string) => void;
  setActiveTab?: (tab: string) => void;
}

interface EnrolledProjectData {
  project: Project;
  progress: UserProjectProgress | null;
  certificate: Certificate | null;
  submission: ProjectSubmission | null;
  status: 'in_progress' | 'ready_to_start' | 'completed';
  percent: number;
}

interface ActivityItem {
  id: string;
  type: 'order' | 'progress' | 'submission' | 'certificate';
  title: string;
  description: string;
  timestamp: string;
  link?: string;
  badge: string;
}

export const StudentDashboardTab: React.FC<StudentDashboardTabProps> = ({
  userProfile,
  navigate,
  setActiveTab,
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [projects, setProjects] = useState<Project[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [allProgress, setAllProgress] = useState<Record<string, UserProjectProgress>>({});
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [submissions, setSubmissions] = useState<ProjectSubmission[]>([]);
  const [filterState, setFilterState] = useState<'all' | 'in_progress' | 'ready_to_start' | 'completed'>('all');

  useEffect(() => {
    let isMounted = true;
    const loadDashboardData = async () => {
      try {
        setIsLoading(true);
        const [
          allPublishedProjects,
          userOrders,
          progressMap,
          userCerts,
          userSubs,
        ] = await Promise.all([
          projectService.getPublishedProjects(),
          orderService.getUserOrders(userProfile.uid),
          learningService.getAllUserProgress(userProfile.uid),
          certificateService.getUserCertificates(userProfile.uid),
          learningService.getUserSubmissions(userProfile.uid),
        ]);

        if (isMounted) {
          setProjects(allPublishedProjects || []);
          setOrders(userOrders || []);
          setAllProgress(progressMap || {});
          setCertificates(userCerts || []);
          setSubmissions(userSubs || []);
        }
      } catch (err) {
        console.error('Error loading student dashboard data:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadDashboardData();
    return () => {
      isMounted = false;
    };
  }, [userProfile.uid]);

  // Determine which projects the user has purchased (verified orders only)
  const purchasedProjectIdentifiers = useMemo(() => {
    const idSet = new Set<string>();
    orders.forEach((ord) => {
      if (
        ord.orderStatus !== 'cancelled' &&
        (ord.paymentStatus === 'verified' || ord.paymentStatus === 'paid')
      ) {
        ord.items.forEach((item) => {
          if (item.productId) idSet.add(item.productId);
          if (item.productSlug) idSet.add(item.productSlug);
        });
      }
    });
    return idSet;
  }, [orders]);

  // Combine projects with their learning progress and certificates
  const enrolledProjects: EnrolledProjectData[] = useMemo(() => {
    const list: EnrolledProjectData[] = [];

    projects.forEach((proj) => {
      const isPurchased =
        purchasedProjectIdentifiers.has(proj.id) ||
        purchasedProjectIdentifiers.has(proj.slug) ||
        (proj.productId && purchasedProjectIdentifiers.has(proj.productId));

      // Also include if user has explicit progress or certificate
      const progress = allProgress[proj.id] || allProgress[proj.slug] || null;
      const cert = certificates.find(
        (c) => c.projectId === proj.id || c.projectSlug === proj.slug
      ) || null;
      const sub = submissions.find(
        (s) => s.projectId === proj.id || s.projectSlug === proj.slug
      ) || null;

      if (isPurchased || progress || cert || sub) {
        let percent = 0;
        const totalSteps = proj.buildSteps?.length || progress?.totalSteps || 5;
        const completedStepsCount = progress?.completedSteps?.length || 0;

        if (progress?.isCompleted || cert || sub?.status === 'approved') {
          percent = 100;
        } else if (totalSteps > 0 && completedStepsCount > 0) {
          percent = Math.min(95, Math.round((completedStepsCount / totalSteps) * 100));
        }

        let status: 'in_progress' | 'ready_to_start' | 'completed' = 'ready_to_start';
        if (percent === 100 || progress?.isCompleted || cert || sub?.status === 'approved') {
          status = 'completed';
        } else if (percent > 0) {
          status = 'in_progress';
        }

        list.push({
          project: proj,
          progress,
          certificate: cert,
          submission: sub,
          status,
          percent,
        });
      }
    });

    return list;
  }, [projects, purchasedProjectIdentifiers, allProgress, certificates, submissions]);

  // Separate sections
  const inProgressProjects = enrolledProjects.filter((p) => p.status === 'in_progress');
  const readyToStartProjects = enrolledProjects.filter((p) => p.status === 'ready_to_start');
  const completedProjects = enrolledProjects.filter((p) => p.status === 'completed');

  // Filtered list for the "My Projects" tab section
  const filteredProjects = useMemo(() => {
    if (filterState === 'all') return enrolledProjects;
    return enrolledProjects.filter((p) => p.status === filterState);
  }, [enrolledProjects, filterState]);

  // Compute authentic activity timeline
  const activityTimeline: ActivityItem[] = useMemo(() => {
    const items: ActivityItem[] = [];

    // 1. Certificates
    certificates.forEach((c) => {
      items.push({
        id: `cert_${c.id}`,
        type: 'certificate',
        title: `Official Certificate Earned`,
        description: `Verified completion of ${c.projectNameSnapshot || 'STEM Project'} (${c.certificateId})`,
        timestamp: c.issuedAt || c.createdAt,
        link: `/certificate/${c.certificateId}`,
        badge: 'Verified Credential',
      });
    });

    // 2. Submissions
    submissions.forEach((s) => {
      items.push({
        id: `sub_${s.id}`,
        type: 'submission',
        title: s.status === 'approved' ? `Project Review Approved` : `Project Submitted for Review`,
        description: `${s.projectTitle} - Status: ${s.status.toUpperCase()}`,
        timestamp: s.updatedAt || s.createdAt,
        link: `/projects/${s.projectSlug}`,
        badge: s.status === 'approved' ? 'Approved' : 'Under Review',
      });
    });

    // 3. Progress updates
    (Object.values(allProgress) as UserProjectProgress[]).forEach((prog) => {
      const proj = projects.find((p) => p.id === prog.projectId || p.slug === prog.projectSlug);
      const projTitle = proj?.title || prog.projectSlug || 'Project Lab';
      items.push({
        id: `prog_${prog.id || prog.projectId}`,
        type: 'progress',
        title: prog.isCompleted ? `Completed All Lab Modules` : `Learning Progress Saved`,
        description: `${projTitle} - ${prog.completedSteps.length} steps completed`,
        timestamp: prog.updatedAt || prog.lastAccessedAt,
        link: `/learn/${proj?.slug || prog.projectSlug || ''}`,
        badge: prog.isCompleted ? 'Lab Complete' : 'In Progress',
      });
    });

    // 4. Verified Orders
    orders.forEach((o) => {
      if (o.orderStatus !== 'cancelled' && (o.paymentStatus === 'verified' || o.paymentStatus === 'paid')) {
        const itemNames = o.items.map((i) => i.productName).join(', ');
        items.push({
          id: `ord_${o.id}`,
          type: 'order',
          title: `Project Kit Order Verified`,
          description: `Order #${o.id.slice(-6).toUpperCase()}: ${itemNames}`,
          timestamp: o.paymentVerifiedAt || o.createdAt,
          link: `/orders/${o.id}`,
          badge: 'Verified Purchase',
        });
      }
    });

    // Sort newest first
    return items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).slice(0, 8);
  }, [certificates, submissions, allProgress, orders, projects]);

  if (isLoading) {
    return (
      <div className="space-y-6 skeleton-shimmer">
        <div className="h-32 bg-stone-200/70 rounded-xl"></div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="h-24 bg-stone-100 rounded-xl"></div>
          <div className="h-24 bg-stone-100 rounded-xl"></div>
          <div className="h-24 bg-stone-100 rounded-xl"></div>
          <div className="h-24 bg-stone-100 rounded-xl"></div>
        </div>
        <div className="h-64 bg-stone-100 rounded-xl"></div>
      </div>
    );
  }

  return (
    <div id="student-dashboard" className="space-y-8">
      {/* 1. Welcome & Highlights Banner */}
      <div className="relative overflow-hidden rounded-xl border border-[#E5E7EB] bg-gradient-to-br from-[#0F172A] via-[#093A1C] to-[#0E4D24] text-white p-6 sm:p-8 shadow-sm">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-[#86EFAC]/30 text-[#DBEAFE] text-xs font-bold tracking-wide">
              <Sparkles className="w-3.5 h-3.5 text-[#86EFAC]" />
              <span>Student Maker Space</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Welcome back, {userProfile.name || 'Maker'}!
            </h2>
            <p className="text-[#C8E0D1] text-xs sm:text-sm leading-relaxed">
              Track your interactive lab builds, access pre-configured pinout diagnostics, and download verified STEM credentials.
            </p>
          </div>

          {/* Quick Metrics Cards */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 shrink-0">
            <div className="bg-white/10 backdrop-blur-md rounded-xl p-3.5 border border-white/15 text-center">
              <span className="text-2xl sm:text-3xl font-black text-white block">
                {enrolledProjects.length}
              </span>
              <span className="text-[11px] font-semibold text-[#B8D4C2] uppercase tracking-wider block mt-0.5">
                Kits Enrolled
              </span>
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-xl p-3.5 border border-white/15 text-center">
              <span className="text-2xl sm:text-3xl font-black text-emerald-300 block">
                {certificates.length}
              </span>
              <span className="text-[11px] font-semibold text-[#B8D4C2] uppercase tracking-wider block mt-0.5">
                Certificates
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Primary Action: Continue Learning (If active in-progress projects exist) */}
      {inProgressProjects.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="w-5 h-5 text-amber-600" />
              <h3 className="text-lg font-bold text-stone-900">Continue Learning</h3>
            </div>
            <span className="text-xs font-semibold text-stone-500">
              {inProgressProjects.length} Active {inProgressProjects.length === 1 ? 'Lab' : 'Labs'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {inProgressProjects.map(({ project, progress, percent }) => (
              <div
                key={project.id}
                className="bg-white rounded-xl border border-stone-200/90 p-5 shadow-xs hover:border-[#C8C8C0] transition-all flex flex-col justify-between space-y-4"
              >
                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 rounded-xl bg-stone-100 overflow-hidden border border-stone-200 shrink-0">
                    {project.coverImage || project.thumbnail ? (
                      <img
                        src={project.coverImage || project.thumbnail}
                        alt={project.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-stone-400">
                        <BookOpen className="w-6 h-6" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#F1F5F9] text-[#0F172A] border border-[#E5E7EB]">
                        {project.difficulty}
                      </span>
                      <span className="text-xs text-stone-500 font-medium">
                        {project.category || 'Robotics'}
                      </span>
                    </div>
                    <h4 className="font-bold text-stone-900 text-sm sm:text-base mt-1 truncate">
                      {project.title}
                    </h4>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Completed {progress?.completedSteps?.length || 0} of {project.buildSteps?.length || 5} steps
                    </p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-semibold text-stone-600">
                    <span>Lab Progress</span>
                    <span className="text-[#0F172A] font-bold">{percent}%</span>
                  </div>
                  <div className="h-2 w-full bg-stone-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB] rounded-full transition-all duration-500"
                      style={{ width: `${percent}%` }}
                    ></div>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${project.slug}`)}
                    className="text-xs font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    View Project Kit Guide
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate(`/learn/${project.slug}`)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer shadow-2xs"
                  >
                    <span>Resume Lab</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Ready to Start Projects (If user purchased a kit but hasn't launched it yet) */}
      {readyToStartProjects.length > 0 && inProgressProjects.length === 0 && completedProjects.length === 0 && (
        <div className="p-6 bg-[#F1F5F9] rounded-xl border border-[#E5E7EB] space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[#2563EB] text-white shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-[#0F172A] text-base">Your kit is ready to assemble!</h4>
              <p className="text-xs sm:text-sm text-[#0F172A] mt-0.5">
                You have unlocked verified access for <strong>{readyToStartProjects[0].project.title}</strong>. Launch the step-by-step interactive lab whenever your parts arrive.
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => navigate(`/learn/${readyToStartProjects[0].project.slug}`)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs cursor-pointer transition-colors"
            >
              <span>Launch First Interactive Lab</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 4. Empty State (When user has 0 kits enrolled) */}
      {enrolledProjects.length === 0 && (
        <div className="bg-white rounded-xl border border-stone-200/90 p-8 sm:p-12 text-center space-y-6 shadow-xs">
          <div className="w-16 h-16 rounded-xl bg-[#F1F5F9] border border-[#C6E6D0] flex items-center justify-center text-[#0F172A] mx-auto">
            <BookOpen className="w-8 h-8" />
          </div>

          <div className="max-w-md mx-auto space-y-2">
            <h3 className="text-xl font-bold text-stone-900">Your Guides Library is Empty</h3>
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
              You haven't enrolled in any project kits yet. Explore our curated hands-on robotics, IoT, and electronics kits to begin your learning journey.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/projects')}
              className="w-full sm:w-auto px-6 py-3 rounded-xl text-xs sm:text-sm font-bold bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer shadow-xs"
            >
              Explore STEM Projects &rarr;
            </button>
            <button
              type="button"
              onClick={() => navigate('/shop')}
              className="w-full sm:w-auto px-6 py-3 rounded-xl text-xs sm:text-sm font-bold bg-stone-100 hover:bg-stone-200 text-stone-800 transition-colors cursor-pointer border border-stone-200"
            >
              Browse Electronics Shop
            </button>
          </div>
        </div>
      )}

      {/* 5. My Projects Hub (Comprehensive Filterable Grid) */}
      {enrolledProjects.length > 0 && (
        <div className="bg-white rounded-xl border border-stone-200/90 p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-100">
            <div>
              <h3 className="text-lg font-bold text-stone-900">My STEM Projects</h3>
              <p className="text-xs text-stone-500 mt-0.5">
                All physical kits and lab guides associated with your account.
              </p>
            </div>

            {/* Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => setFilterState('all')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  filterState === 'all'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                All ({enrolledProjects.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterState('in_progress')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  filterState === 'in_progress'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                In Progress ({inProgressProjects.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterState('ready_to_start')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  filterState === 'ready_to_start'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                Ready to Start ({readyToStartProjects.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterState('completed')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                  filterState === 'completed'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                Completed ({completedProjects.length})
              </button>
            </div>
          </div>

          {/* Project List */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProjects.map(({ project, progress, certificate, submission, status, percent }) => (
              <div
                key={project.id}
                className="rounded-xl border border-stone-200/80 bg-[#FAFAF8] hover:bg-white hover:border-[#C8C8C0] transition-all flex flex-col justify-between overflow-hidden shadow-2xs group"
              >
                <div>
                  {/* Thumbnail & Badges */}
                  <div className="relative aspect-16/9 bg-stone-100 overflow-hidden border-b border-stone-200/60">
                    {project.coverImage || project.thumbnail ? (
                      <img
                        src={project.coverImage || project.thumbnail}
                        alt={project.title}
                        className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-stone-400">
                        <BookOpen className="w-8 h-8" />
                      </div>
                    )}

                    {/* Status Badge */}
                    <div className="absolute top-2.5 right-2.5">
                      {status === 'completed' ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-[#2563EB] text-white shadow-xs inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Completed
                        </span>
                      ) : status === 'in_progress' ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-[#2563EB] text-white shadow-xs">
                          {percent}% Done
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-stone-800 text-white shadow-xs">
                          Ready to Build
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-4 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#0F172A]">
                      {project.category || 'STEM Kit'}
                    </span>
                    <h4 className="font-bold text-stone-900 text-sm leading-snug line-clamp-1">
                      {project.title}
                    </h4>
                    <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                      {project.shortDescription || project.description}
                    </p>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="p-4 pt-2 border-t border-stone-200/60 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${project.slug}`)}
                    className="text-xs font-semibold text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    Kit Guide
                  </button>

                  {certificate ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/certificate/${certificate.certificateId}`)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 transition-colors inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Certificate</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate(`/learn/${project.slug}`)}
                      className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold transition-colors inline-flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <span>{status === 'in_progress' ? 'Continue' : 'Open Guide'}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Official Certificates Showcase */}
      {certificates.length > 0 && (
        <div className="bg-white rounded-xl border border-stone-200/90 p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-100">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                <Award className="w-5 h-5 text-amber-700" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-stone-900">Official STEM Credentials</h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Verified certificates backed by QR code verification and permanent credential IDs.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab && setActiveTab('certificates')}
              className="text-xs font-bold text-[#0F172A] hover:text-[#2563EB] transition-colors inline-flex items-center gap-1 cursor-pointer"
            >
              <span>View All ({certificates.length})</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {certificates.map((cert) => (
              <div
                key={cert.id}
                className="p-5 rounded-xl border border-amber-200/80 bg-gradient-to-r from-amber-50/40 via-white to-stone-50 flex flex-col justify-between space-y-4 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 uppercase tracking-wider">
                      {cert.certificateId}
                    </span>
                    <h4 className="font-bold text-stone-900 text-base mt-2">
                      {cert.projectNameSnapshot}
                    </h4>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Issued on {new Date(cert.issuedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                    </p>
                  </div>

                  <ShieldCheck className="w-8 h-8 text-emerald-600 shrink-0" />
                </div>

                <div className="pt-3 border-t border-stone-200/60 flex items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => navigate(`/verify-certificate/${cert.certificateId}`)}
                    className="text-stone-600 hover:text-[#0F172A] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Public Registry</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate(`/certificate/${cert.certificateId}`)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <span>View Certificate</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. Real Chronological Activity Timeline */}
      {activityTimeline.length > 0 && (
        <div className="bg-white rounded-xl border border-stone-200/90 p-6 sm:p-8 space-y-6 shadow-xs">
          <div>
            <h3 className="text-lg font-bold text-stone-900">Recent Activity Timeline</h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Live audit record of your purchases, learning updates, and submissions.
            </p>
          </div>

          <div className="space-y-4">
            {activityTimeline.map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-3.5 p-3.5 rounded-xl border border-stone-100 hover:bg-stone-50/80 transition-colors"
              >
                <div className="p-2 rounded-lg bg-stone-100 text-stone-600 shrink-0 mt-0.5">
                  {item.type === 'certificate' ? (
                    <Award className="w-4 h-4 text-amber-600" />
                  ) : item.type === 'submission' ? (
                    <Send className="w-4 h-4 text-indigo-600" />
                  ) : item.type === 'order' ? (
                    <Package className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <TrendingUp className="w-4 h-4 text-teal-600" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-xs sm:text-sm text-stone-900">
                      {item.title}
                    </span>
                    <span className="text-[11px] text-stone-400">
                      {new Date(item.timestamp).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 mt-0.5">{item.description}</p>
                </div>

                {item.link && (
                  <button
                    type="button"
                    onClick={() => navigate(item.link!)}
                    className="text-stone-400 hover:text-[#0F172A] p-1 cursor-pointer shrink-0 transition-colors"
                    title="View details"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
