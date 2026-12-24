import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  GraduationCap,
  Plus,
  Users,
  BookOpen,
  CheckCircle2,
  Clock,
  Layers,
  ArrowRight,
  ExternalLink,
  Search,
  Filter,
  Copy,
  Check,
  Award,
  AlertCircle,
  MessageSquare,
  Settings,
  Archive,
  RefreshCw,
  Eye,
  Calendar,
  Sparkles,
  ShieldCheck,
  ChevronLeft,
} from 'lucide-react';
import {
  Classroom,
  ClassroomAssignment,
  ClassroomStudentProgressItem,
  ClassroomAnalytics,
  Project,
  ProjectSubmission,
} from '../types';
import { classroomService } from '../services/classroomService';
import { projectService } from '../services/projectService';
import { learningService } from '../services/learningService';
import { userService } from '../services/userService';
import { EmptyState } from '../components/common/EmptyState';

interface EducatorPageProps {
  navigate: (path: string) => void;
  initialClassroomId?: string;
}

export const EducatorPage: React.FC<EducatorPageProps> = ({ navigate, initialClassroomId }) => {
  const { currentUser, userProfile, isEducator, isAdmin, refreshProfile } = useAuth();

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClassroomId, setSelectedClassroomId] = useState<string | null>(initialClassroomId || null);
  const [selectedClassroom, setSelectedClassroom] = useState<Classroom | null>(null);

  // Selected Classroom detailed state
  const [classroomTab, setClassroomTab] = useState<'overview' | 'roster' | 'assignments' | 'submissions' | 'settings'>('overview');
  const [roster, setRoster] = useState<ClassroomStudentProgressItem[]>([]);
  const [assignments, setAssignments] = useState<ClassroomAssignment[]>([]);
  const [analytics, setAnalytics] = useState<ClassroomAnalytics | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // All published projects for project picker
  const [publishedProjects, setPublishedProjects] = useState<Project[]>([]);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [reviewingSubmission, setReviewingSubmission] = useState<{
    submission: ProjectSubmission;
    assignmentId: string;
    studentUserId: string;
  } | null>(null);

  // Forms
  const [createName, setCreateName] = useState('');
  const [createDesc, setCreateDesc] = useState('');
  const [createGrade, setCreateGrade] = useState('');
  const [createFocus, setCreateFocus] = useState('');
  const [createSession, setCreateSession] = useState('2026-2027');
  const [createStartDate, setCreateStartDate] = useState('');
  const [createEndDate, setCreateEndDate] = useState('');
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Assign form
  const [assignProjectId, setAssignProjectId] = useState('');
  const [assignInstructions, setAssignInstructions] = useState('');
  const [assignDueDate, setAssignDueDate] = useState('');
  const [assignSubmitting, setAssignSubmitting] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  // Feedback form
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackAction, setFeedbackAction] = useState<'approved' | 'changes_requested'>('approved');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);

  // Copy join code
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Onboarding role claim
  const [claimingRole, setClaimingRole] = useState(false);
  const [roleMessage, setRoleMessage] = useState<string | null>(null);

  // Search filter
  const [searchFilter, setSearchFilter] = useState('');

  // Load Educator classrooms
  const loadClassrooms = async () => {
    if (!currentUser) return;
    try {
      setLoading(true);
      const list = await classroomService.getEducatorClassrooms(currentUser.uid);
      setClassrooms(list);
    } catch (err) {
      console.error('Error fetching classrooms:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser && (isEducator || isAdmin)) {
      loadClassrooms();
    } else {
      setLoading(false);
    }
  }, [currentUser, isEducator, isAdmin]);

  // Load published projects for assignment modal
  useEffect(() => {
    const loadProjects = async () => {
      try {
        const projs = await projectService.getPublishedProjects();
        setPublishedProjects(projs);
        if (projs.length > 0 && !assignProjectId) {
          setAssignProjectId(projs[0].id);
        }
      } catch (err) {
        console.error('Error loading published projects:', err);
      }
    };
    loadProjects();
  }, []);

  // Load Classroom Detail when selected
  const loadClassroomDetail = async (cId: string) => {
    try {
      setLoadingDetail(true);
      const [c, rost, assigns, stats] = await Promise.all([
        classroomService.getClassroomById(cId),
        classroomService.getClassroomRosterWithProgress(cId),
        classroomService.getClassroomAssignments(cId),
        classroomService.getClassroomAnalytics(cId),
      ]);
      setSelectedClassroom(c);
      setRoster(rost);
      setAssignments(assigns);
      setAnalytics(stats);
    } catch (err) {
      console.error('Error loading classroom detail:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    if (selectedClassroomId) {
      loadClassroomDetail(selectedClassroomId);
    } else {
      setSelectedClassroom(null);
    }
  }, [selectedClassroomId]);

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleEnableEducator = async () => {
    setRoleMessage('Educator accounts are activated by a CraftoLearn administrator. Please reach out via the Contact page to request access.');
  };

  // Create Classroom Handler
  const handleCreateClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !userProfile) return;
    if (!createName.trim()) {
      setCreateError('Please enter a classroom or cohort name.');
      return;
    }

    setCreateSubmitting(true);
    setCreateError(null);

    try {
      const created = await classroomService.createClassroom({
        ownerEducatorId: currentUser.uid,
        educatorName: userProfile.name || 'Educator',
        educatorEmail: currentUser.email || undefined,
        name: createName.trim(),
        description: createDesc.trim(),
        gradeLevel: createGrade.trim(),
        focus: createFocus.trim(),
        session: createSession.trim(),
        startDate: createStartDate || undefined,
        endDate: createEndDate || undefined,
      });

      setIsCreateModalOpen(false);
      setCreateName('');
      setCreateDesc('');
      setCreateGrade('');
      setCreateFocus('');
      await loadClassrooms();
      setSelectedClassroomId(created.id);
    } catch (err: any) {
      setCreateError(err.message || 'Failed to create classroom.');
    } finally {
      setCreateSubmitting(false);
    }
  };

  // Assign Project Handler
  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !selectedClassroomId) return;
    const selectedProj = publishedProjects.find((p) => p.id === assignProjectId);
    if (!selectedProj) {
      setAssignError('Please select a valid STEM project.');
      return;
    }

    setAssignSubmitting(true);
    setAssignError(null);

    try {
      await classroomService.createAssignment({
        classroomId: selectedClassroomId,
        projectId: selectedProj.id,
        projectTitle: selectedProj.title,
        projectSlug: selectedProj.slug,
        instructions: assignInstructions.trim(),
        assignedBy: currentUser.uid,
        dueDate: assignDueDate || undefined,
      });

      setIsAssignModalOpen(false);
      setAssignInstructions('');
      setAssignDueDate('');
      await loadClassroomDetail(selectedClassroomId);
    } catch (err: any) {
      setAssignError(err.message || 'Failed to assign project.');
    } finally {
      setAssignSubmitting(false);
    }
  };

  // Teacher Review Feedback Handler
  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingSubmission || !selectedClassroomId || !currentUser || !userProfile) return;
    if (!feedbackText.trim()) return;

    setFeedbackSubmitting(true);
    try {
      await classroomService.addTeacherFeedback({
        classroomId: selectedClassroomId,
        assignmentId: reviewingSubmission.assignmentId,
        projectId: reviewingSubmission.submission.projectId,
        studentUserId: reviewingSubmission.studentUserId,
        submissionId: reviewingSubmission.submission.id,
        educatorId: currentUser.uid,
        educatorName: userProfile.name || 'Educator',
        feedbackText: feedbackText.trim(),
        reviewAction: feedbackAction,
      });

      setReviewingSubmission(null);
      setFeedbackText('');
      await loadClassroomDetail(selectedClassroomId);
    } catch (err: any) {
      console.error('Error submitting feedback:', err);
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  // Archive / Reactivate
  const handleToggleArchive = async () => {
    if (!selectedClassroom) return;
    try {
      if (selectedClassroom.status === 'active') {
        await classroomService.archiveClassroom(selectedClassroom.id);
      } else {
        await classroomService.reactivateClassroom(selectedClassroom.id);
      }
      await loadClassroomDetail(selectedClassroom.id);
      await loadClassrooms();
    } catch (err) {
      console.error('Error updating classroom status:', err);
    }
  };

  // Access check
  if (!currentUser) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <EmptyState
          icon={GraduationCap}
          title="Educator Sign In Required"
          description="Sign in or register an educator account to manage STEM classrooms, assign interactive kits, and review student lab builds."
          actionText="Sign In as Educator"
          onAction={() => navigate('/login')}
        />
      </div>
    );
  }

  // If user is signed in but has customer role
  if (!isEducator && !isAdmin) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 space-y-6">
        <div className="bg-white border border-stone-200 rounded-3xl p-8 sm:p-12 text-center space-y-6 shadow-sm">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-800 rounded-3xl flex items-center justify-center mx-auto border border-emerald-200">
            <GraduationCap className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-extrabold text-stone-900 tracking-tight">
              Welcome to the Educator Portal
            </h2>
            <p className="text-sm text-stone-600 max-w-lg mx-auto leading-relaxed">
              CraftoLearn provides school teachers, robotics coaches, and STEM lab mentors with tools to create classroom cohorts, assign projects with deadlines, track kit progress, and provide direct feedback.
            </p>
          </div>

          {roleMessage && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
              {roleMessage}
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={handleEnableEducator}
              disabled={claimingRole}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              Request Educator Access
            </button>
            <button
              onClick={() => navigate('/account')}
              className="w-full sm:w-auto px-6 py-3 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50 text-sm font-semibold transition-colors cursor-pointer"
            >
              Return to Student Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: CLASSROOM DETAIL
  // =========================================================================
  if (selectedClassroomId && selectedClassroom) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8 animate-in fade-in duration-300">
        {/* Back and Title Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <button
            onClick={() => setSelectedClassroomId(null)}
            className="inline-flex items-center gap-2 text-xs font-bold text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Back to All Classrooms
          </button>

          <div className="flex items-center gap-3">
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                selectedClassroom.status === 'active'
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  : 'bg-stone-200 text-stone-700'
              }`}
            >
              {selectedClassroom.status === 'active' ? 'Active Batch' : 'Archived'}
            </span>

            <button
              onClick={() => setIsAssignModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Assign Project
            </button>
          </div>
        </div>

        {/* Classroom Info Banner */}
        <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-2xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                  {selectedClassroom.gradeLevel || 'Standard Batch'}
                </span>
                {selectedClassroom.session && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                    Session: {selectedClassroom.session}
                  </span>
                )}
                {selectedClassroom.focus && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                    Focus: {selectedClassroom.focus}
                  </span>
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
                {selectedClassroom.name}
              </h1>
              {selectedClassroom.description && (
                <p className="text-sm text-stone-600 max-w-2xl leading-relaxed">
                  {selectedClassroom.description}
                </p>
              )}
            </div>

            {/* Join Code Callout */}
            <div className="bg-stone-50 border border-stone-200 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-6 shrink-0">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-stone-500 block mb-1">
                  Student Join Code
                </span>
                <span className="text-2xl font-mono font-extrabold text-stone-900 tracking-wider">
                  {selectedClassroom.joinCode}
                </span>
              </div>
              <button
                onClick={() => copyCode(selectedClassroom.joinCode)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-stone-200 hover:bg-stone-100 rounded-xl text-xs font-bold text-stone-800 transition-colors shadow-2xs cursor-pointer"
              >
                {copiedCode === selectedClassroom.joinCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Code
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          {analytics && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-4 border-t border-stone-100">
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-100">
                <span className="text-xs text-stone-500 font-medium block">Total Students</span>
                <span className="text-xl font-bold text-stone-900">{analytics.totalStudents}</span>
              </div>
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-100">
                <span className="text-xs text-stone-500 font-medium block">Assignments</span>
                <span className="text-xl font-bold text-stone-900">{analytics.totalAssignments}</span>
              </div>
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-100">
                <span className="text-xs text-stone-500 font-medium block">Kits Unlocked</span>
                <span className="text-xl font-bold text-stone-900">{analytics.studentsWithLearnAccess}</span>
              </div>
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-100">
                <span className="text-xs text-stone-500 font-medium block">Lab Started</span>
                <span className="text-xl font-bold text-stone-900">{analytics.studentsStarted}</span>
              </div>
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-100">
                <span className="text-xs text-stone-500 font-medium block">Submissions</span>
                <span className="text-xl font-bold text-stone-900">{analytics.submissionsCount}</span>
              </div>
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-100">
                <span className="text-xs text-stone-500 font-medium block">Certificates</span>
                <span className="text-xl font-bold text-stone-900">{analytics.certificatesIssuedCount}</span>
              </div>
            </div>
          )}

          {/* Classroom Sub-Tabs */}
          <div className="flex border-b border-stone-200 overflow-x-auto gap-2 pt-2">
            {[
              { id: 'overview', label: 'Overview & Analytics', icon: BookOpen },
              { id: 'roster', label: `Student Roster (${roster.length})`, icon: Users },
              { id: 'assignments', label: `Assignments (${assignments.length})`, icon: Layers },
              { id: 'submissions', label: 'Review Queue', icon: CheckCircle2 },
              { id: 'settings', label: 'Settings', icon: Settings },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = classroomTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setClassroomTab(tab.id as any)}
                  className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'border-stone-900 text-stone-900'
                      : 'border-transparent text-stone-500 hover:text-stone-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* TAB 1: OVERVIEW & ANALYTICS */}
        {classroomTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                <h4 className="text-sm font-bold text-stone-900 uppercase tracking-wider">
                  Curriculum Progress
                </h4>
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-stone-600">Enrolled Students:</span>
                    <strong className="text-stone-900">{analytics?.totalStudents || 0}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-600">Students with Verified Kit:</span>
                    <strong className="text-stone-900">{analytics?.studentsWithLearnAccess || 0}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-600">In Progress:</span>
                    <strong className="text-stone-900">{analytics?.studentsStarted || 0}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-600">Completed All Modules:</span>
                    <strong className="text-stone-900">{analytics?.studentsCompletedCurriculum || 0}</strong>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                <h4 className="text-sm font-bold text-stone-900 uppercase tracking-wider">
                  Build Submissions & Review
                </h4>
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-stone-600">Total Build Submissions:</span>
                    <strong className="text-stone-900">{analytics?.submissionsCount || 0}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-600">Awaiting Teacher Review:</span>
                    <strong className="text-amber-600">{analytics?.awaitingReviewCount || 0}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-600">Approved Builds:</span>
                    <strong className="text-emerald-600">{analytics?.approvedCount || 0}</strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-stone-600">Revisions Requested:</span>
                    <strong className="text-rose-600">{analytics?.needsRevisionCount || 0}</strong>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
                <h4 className="text-sm font-bold text-stone-900 uppercase tracking-wider">
                  Quick Actions
                </h4>
                <div className="space-y-2">
                  <button
                    onClick={() => setIsAssignModalOpen(true)}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200 text-xs font-bold text-stone-800 transition-colors cursor-pointer"
                  >
                    <span>Assign another STEM project</span>
                    <Plus className="w-4 h-4 text-stone-500" />
                  </button>
                  <button
                    onClick={() => setClassroomTab('submissions')}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200 text-xs font-bold text-stone-800 transition-colors cursor-pointer"
                  >
                    <span>Open Submission Review Queue</span>
                    <ArrowRight className="w-4 h-4 text-stone-500" />
                  </button>
                  <button
                    onClick={() => copyCode(selectedClassroom.joinCode)}
                    className="w-full flex items-center justify-between p-3 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200 text-xs font-bold text-stone-800 transition-colors cursor-pointer"
                  >
                    <span>Share Classroom Join Code</span>
                    <Copy className="w-4 h-4 text-stone-500" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ROSTER & PROGRESS MATRIX */}
        {classroomTab === 'roster' && (
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-stone-900">Student Roster & Progress</h3>
                <p className="text-xs text-stone-500">
                  Privacy-first student progress records across all assigned projects.
                </p>
              </div>

              <div className="w-full sm:w-64">
                <input
                  type="text"
                  placeholder="Filter student name..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:ring-1 focus:ring-stone-400"
                />
              </div>
            </div>

            {roster.length === 0 ? (
              <div className="py-12 text-center text-xs text-stone-500 space-y-2">
                <Users className="w-8 h-8 text-stone-400 mx-auto" />
                <p className="font-semibold text-stone-700">No students enrolled yet</p>
                <p>Share join code <strong>{selectedClassroom.joinCode}</strong> with your students.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-stone-700">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider font-bold">
                    <tr>
                      <th className="p-3.5">Student</th>
                      <th className="p-3.5">Joined</th>
                      <th className="p-3.5">Completed</th>
                      <th className="p-3.5">Overall Progress</th>
                      <th className="p-3.5">Assigned Projects Breakdown</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {roster
                      .filter((s) => s.studentName.toLowerCase().includes(searchFilter.toLowerCase()))
                      .map((student) => (
                        <tr key={student.studentUserId} className="hover:bg-stone-50/60 transition-colors">
                          <td className="p-3.5 font-bold text-stone-900 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div
                                className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-white text-xs"
                                style={{ backgroundColor: student.avatarColor || '#3b82f6' }}
                              >
                                {student.studentName.charAt(0)}
                              </div>
                              <span>{student.studentName}</span>
                            </div>
                          </td>
                          <td className="p-3.5 text-stone-500 whitespace-nowrap">
                            {new Date(student.joinedAt).toLocaleDateString()}
                          </td>
                          <td className="p-3.5 whitespace-nowrap">
                            <span className="font-bold text-stone-900">
                              {student.completedAssignmentsCount} / {student.totalAssignmentsCount}
                            </span>
                          </td>
                          <td className="p-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-2 w-32">
                              <div className="flex-1 h-2 bg-stone-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-500 rounded-full"
                                  style={{ width: `${student.overallCompletionPercent}%` }}
                                />
                              </div>
                              <span className="font-semibold text-stone-800">
                                {student.overallCompletionPercent}%
                              </span>
                            </div>
                          </td>
                          <td className="p-3.5">
                            <div className="flex flex-wrap gap-2">
                              {student.assignments.map((a) => (
                                <span
                                  key={a.assignmentId}
                                  className={`px-2 py-0.5 rounded text-2xs font-semibold ${
                                    a.certificateIssued
                                      ? 'bg-purple-100 text-purple-800 border border-purple-200'
                                      : a.submissionStatus === 'approved'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : a.learningProgressPercent > 0
                                      ? 'bg-blue-100 text-blue-800'
                                      : 'bg-stone-100 text-stone-600'
                                  }`}
                                  title={`${a.projectTitle}: ${a.learningProgressPercent}%`}
                                >
                                  {a.projectTitle}: {a.learningProgressPercent}%
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: ASSIGNMENTS */}
        {classroomTab === 'assignments' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-stone-900">Classroom Project Assignments</h3>
                <p className="text-xs text-stone-500">
                  Assign projects from the CraftoLearn STEM catalog to this batch.
                </p>
              </div>

              <button
                onClick={() => setIsAssignModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Assign New Project
              </button>
            </div>

            {assignments.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-3">
                <Layers className="w-8 h-8 text-stone-400 mx-auto" />
                <h4 className="font-bold text-stone-900 text-base">No assignments yet</h4>
                <p className="text-xs text-stone-500 max-w-sm mx-auto">
                  Pick a project from the catalog to assign learning modules and deadlines to this batch.
                </p>
                <button
                  onClick={() => setIsAssignModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-stone-900 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Assign First Project
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {assignments.map((a) => (
                  <div
                    key={a.id}
                    className="bg-white border border-stone-200 rounded-2xl p-5 space-y-4 flex flex-col justify-between hover:shadow-xs transition-shadow"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-semibold ${
                            a.status === 'active'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {a.status === 'active' ? 'Active' : 'Closed'}
                        </span>
                        {a.dueDate && (
                          <span className="text-xs text-stone-500 font-medium">
                            Due: {new Date(a.dueDate).toLocaleDateString()}
                          </span>
                        )}
                      </div>

                      <h4 className="font-bold text-stone-900 text-base">{a.projectTitle}</h4>

                      {a.instructions && (
                        <p className="text-xs text-stone-600 italic bg-stone-50 p-2.5 rounded-lg border border-stone-200 leading-relaxed">
                          "{a.instructions}"
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-stone-100 flex items-center justify-between text-xs">
                      <button
                        onClick={() => navigate(`/projects/${a.projectSlug}`)}
                        className="text-stone-700 hover:text-stone-900 font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        View Project
                        <ExternalLink className="w-3 h-3" />
                      </button>

                      <button
                        onClick={async () => {
                          const nextStatus = a.status === 'active' ? 'closed' : 'active';
                          await classroomService.updateAssignmentStatus(a.id, nextStatus);
                          await loadClassroomDetail(selectedClassroomId);
                        }}
                        className="text-xs text-stone-500 hover:text-stone-800 underline cursor-pointer"
                      >
                        {a.status === 'active' ? 'Close Assignment' : 'Reactivate'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: REVIEW QUEUE */}
        {classroomTab === 'submissions' && (
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-6">
            <div>
              <h3 className="text-lg font-bold text-stone-900">Submission Review Queue</h3>
              <p className="text-xs text-stone-500">
                Review student build photos, code repositories, reflections, and issue feedback.
              </p>
            </div>

            {/* List student assignments that have submissions */}
            {roster.flatMap((s) =>
              s.assignments
                .filter((a) => a.submissionStatus)
                .map((a) => ({
                  student: s,
                  assignment: a,
                }))
            ).length === 0 ? (
              <div className="py-12 text-center text-xs text-stone-500 space-y-2">
                <CheckCircle2 className="w-8 h-8 text-stone-400 mx-auto" />
                <p className="font-semibold text-stone-700">No student submissions submitted yet</p>
                <p>When students finish their physical builds and submit them, they will appear here for review.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {roster.flatMap((s) =>
                  s.assignments
                    .filter((a) => a.submissionStatus)
                    .map(({ assignment, student }) => (
                      <div
                        key={`${student.studentUserId}_${assignment.assignmentId}`}
                        className="border border-stone-200 rounded-xl p-5 bg-stone-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-stone-900 text-sm">
                              {student.studentName}
                            </span>
                            <span className="text-stone-400">•</span>
                            <span className="font-semibold text-stone-700 text-xs">
                              {assignment.projectTitle}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-2xs font-semibold ${
                                assignment.submissionStatus === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : assignment.submissionStatus === 'changes_requested'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {assignment.submissionStatus?.replace('_', ' ')}
                            </span>
                          </div>
                          {assignment.teacherFeedback && (
                            <p className="text-xs text-stone-600 italic">
                              Latest Feedback: "{assignment.teacherFeedback}"
                            </p>
                          )}
                        </div>

                        <button
                          onClick={async () => {
                            if (assignment.submissionId) {
                              const snap = await learningService.getProjectSubmission(
                                student.studentUserId,
                                assignment.projectId
                              );
                              if (snap) {
                                setReviewingSubmission({
                                  submission: snap,
                                  assignmentId: assignment.assignmentId,
                                  studentUserId: student.studentUserId,
                                });
                                setFeedbackText(snap.feedback || '');
                              }
                            }
                          }}
                          className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0"
                        >
                          Review & Feedback
                        </button>
                      </div>
                    ))
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: SETTINGS */}
        {classroomTab === 'settings' && (
          <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6 max-w-2xl">
            <h3 className="text-lg font-bold text-stone-900">Classroom Settings</h3>

            <div className="space-y-4 text-xs text-stone-600">
              <p>
                <strong>Classroom ID:</strong> {selectedClassroom.id}
              </p>
              <p>
                <strong>Join Code:</strong> {selectedClassroom.joinCode}
              </p>
              <p>
                <strong>Created At:</strong> {new Date(selectedClassroom.createdAt).toLocaleDateString()}
              </p>
            </div>

            <div className="pt-4 border-t border-stone-200 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-stone-900 text-sm">
                  {selectedClassroom.status === 'active' ? 'Archive Classroom' : 'Reactivate Classroom'}
                </h4>
                <p className="text-xs text-stone-500">
                  {selectedClassroom.status === 'active'
                    ? 'Archiving hides the classroom from active student lists and stops new enrollments.'
                    : 'Reactivating restores the classroom and allows students to access it again.'}
                </p>
              </div>

              <button
                onClick={handleToggleArchive}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  selectedClassroom.status === 'active'
                    ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                    : 'bg-emerald-600 text-white hover:bg-emerald-500'
                }`}
              >
                {selectedClassroom.status === 'active' ? 'Archive' : 'Reactivate'}
              </button>
            </div>
          </div>
        )}

        {/* ASSIGN PROJECT MODAL */}
        {isAssignModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-stone-200">
              <div className="space-y-1">
                <h3 className="text-xl font-bold text-stone-900">Assign STEM Project</h3>
                <p className="text-xs text-stone-500">
                  Select a project from the catalog and set instructions for this batch.
                </p>
              </div>

              {assignError && (
                <div className="p-3 rounded-xl bg-red-50 text-xs text-red-800 border border-red-200">
                  {assignError}
                </div>
              )}

              <form onSubmit={handleCreateAssignment} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                    Select Project
                  </label>
                  <select
                    value={assignProjectId}
                    onChange={(e) => setAssignProjectId(e.target.value)}
                    className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
                  >
                    {publishedProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.difficulty || 'All Levels'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                    Due Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={assignDueDate}
                    onChange={(e) => setAssignDueDate(e.target.value)}
                    className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                    Custom Instructions / Focus Notes
                  </label>
                  <textarea
                    value={assignInstructions}
                    onChange={(e) => setAssignInstructions(e.target.value)}
                    rows={3}
                    placeholder="e.g. Please test ultrasonic sensor calibration before final assembly."
                    className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAssignModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={assignSubmitting}
                    className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {assignSubmitting ? 'Assigning...' : 'Confirm Assignment'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TEACHER REVIEW MODAL */}
        {reviewingSubmission && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 sm:p-8 space-y-6 shadow-2xl border border-stone-200 max-h-[90vh] overflow-y-auto">
              <div className="space-y-1">
                <h3 className="text-xl font-bold text-stone-900">
                  Review Submission: {reviewingSubmission.submission.projectTitle}
                </h3>
                <p className="text-xs text-stone-500">
                  Student: <strong>{reviewingSubmission.submission.userName}</strong> ({reviewingSubmission.submission.userEmail})
                </p>
              </div>

              {/* Submission details */}
              <div className="space-y-3 p-4 bg-stone-50 rounded-xl border border-stone-200 text-xs text-stone-700">
                <p>
                  <strong>Description:</strong> {reviewingSubmission.submission.description || 'None'}
                </p>
                {reviewingSubmission.submission.reflection && (
                  <p>
                    <strong>Reflection:</strong> {reviewingSubmission.submission.reflection}
                  </p>
                )}
                {reviewingSubmission.submission.codeUrl && (
                  <p>
                    <strong>Code URL:</strong>{' '}
                    <a
                      href={reviewingSubmission.submission.codeUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 underline"
                    >
                      {reviewingSubmission.submission.codeUrl}
                    </a>
                  </p>
                )}
                {reviewingSubmission.submission.videoUrl && (
                  <p>
                    <strong>Video Demo:</strong>{' '}
                    <a
                      href={reviewingSubmission.submission.videoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 underline"
                    >
                      {reviewingSubmission.submission.videoUrl}
                    </a>
                  </p>
                )}

                {/* Photos */}
                {reviewingSubmission.submission.photoUrls?.length > 0 && (
                  <div className="space-y-1 pt-2">
                    <strong className="block">Build Photos:</strong>
                    <div className="flex flex-wrap gap-2">
                      {reviewingSubmission.submission.photoUrls.map((url, i) => (
                        <img
                          key={i}
                          src={url}
                          alt="Build"
                          className="w-20 h-20 object-cover rounded-lg border border-stone-300"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Review & Feedback Form */}
              <form onSubmit={handleSubmitFeedback} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                    Review Decision
                  </label>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
                      <input
                        type="radio"
                        name="decision"
                        checked={feedbackAction === 'approved'}
                        onChange={() => setFeedbackAction('approved')}
                      />
                      <span className="text-emerald-700">Approve Build</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
                      <input
                        type="radio"
                        name="decision"
                        checked={feedbackAction === 'changes_requested'}
                        onChange={() => setFeedbackAction('changes_requested')}
                      />
                      <span className="text-amber-700">Request Changes / Resubmission</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                    Teacher Feedback & Guidance
                  </label>
                  <textarea
                    rows={4}
                    value={feedbackText}
                    onChange={(e) => setFeedbackText(e.target.value)}
                    required
                    placeholder="Provide constructive feedback on circuit wiring, coding practices, or physical construction..."
                    className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setReviewingSubmission(null)}
                    className="px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={feedbackSubmitting || !feedbackText.trim()}
                    className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {feedbackSubmitting ? 'Saving...' : 'Submit Feedback'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 1: EDUCATOR DASHBOARD (ALL CLASSROOMS)
  // =========================================================================
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="bg-stone-900 text-white rounded-3xl p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-md border border-stone-800">
        <div className="space-y-3 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold tracking-wide">
            <GraduationCap className="w-4 h-4" />
            Educator & Batch Management
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
            Classroom LMS Portal
          </h1>
          <p className="text-sm text-stone-300 leading-relaxed">
            Create classrooms, invite students via unique join codes, assign modular STEM projects with custom deadlines, and review student builds with personalized teacher feedback.
          </p>
        </div>

        <button
          onClick={() => {
            setCreateError(null);
            setIsCreateModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold text-sm tracking-wide shadow-sm hover:shadow transition-all shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          Create New Classroom
        </button>
      </div>

      {/* Classrooms Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-stone-900">
            My Classrooms ({classrooms.length})
          </h2>
        </div>

        {classrooms.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-3xl p-12 text-center space-y-4 shadow-2xs">
            <div className="w-14 h-14 bg-stone-100 text-stone-700 rounded-2xl flex items-center justify-center mx-auto border border-stone-200">
              <GraduationCap className="w-7 h-7" />
            </div>
            <h3 className="text-xl font-bold text-stone-900">No classrooms created yet</h3>
            <p className="text-sm text-stone-600 max-w-md mx-auto leading-relaxed">
              Start by creating your first classroom cohort. A unique join code will be generated automatically for your students.
            </p>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Classroom
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {classrooms.map((c) => (
              <div
                key={c.id}
                className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5 flex flex-col justify-between hover:shadow-xs transition-shadow"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                      {c.gradeLevel || 'Standard Batch'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-2xs font-semibold ${
                        c.status === 'active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {c.status === 'active' ? 'Active' : 'Archived'}
                    </span>
                  </div>

                  <h3 className="text-xl font-bold text-stone-900 leading-snug">{c.name}</h3>

                  {c.description && (
                    <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">
                      {c.description}
                    </p>
                  )}

                  {/* Join code box */}
                  <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl flex items-center justify-between">
                    <div>
                      <span className="text-2xs font-bold uppercase tracking-wider text-stone-500 block">
                        Join Code
                      </span>
                      <span className="text-sm font-mono font-bold text-stone-900">{c.joinCode}</span>
                    </div>
                    <button
                      onClick={() => copyCode(c.joinCode)}
                      className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg hover:bg-stone-200 transition-colors cursor-pointer"
                      title="Copy code"
                    >
                      {copiedCode === c.joinCode ? (
                        <Check className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-100 flex items-center justify-between">
                  <span className="text-xs text-stone-500 font-medium">
                    {c.studentCount || 0} students enrolled
                  </span>

                  <button
                    onClick={() => setSelectedClassroomId(c.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    Open Batch
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CREATE CLASSROOM MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-2xl border border-stone-200">
            <div className="space-y-1">
              <h3 className="text-xl font-bold text-stone-900">Create New Classroom</h3>
              <p className="text-xs text-stone-500">
                Setup a batch cohort. A unique student join code (CL-XXXXXX) will be generated.
              </p>
            </div>

            {createError && (
              <div className="p-3 rounded-xl bg-red-50 text-xs text-red-800 border border-red-200">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateClassroom} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                  Classroom / Batch Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Robotics & IoT — Grade 9 Batch A"
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                    Grade Level
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Grade 8-10"
                    value={createGrade}
                    onChange={(e) => setCreateGrade(e.target.value)}
                    className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                    Session / Year
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 2026-2027"
                    value={createSession}
                    onChange={(e) => setCreateSession(e.target.value)}
                    className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                  Focus / Topic
                </label>
                <input
                  type="text"
                  placeholder="e.g. Embedded Electronics, Robotics"
                  value={createFocus}
                  onChange={(e) => setCreateFocus(e.target.value)}
                  className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                  Description & Learning Goals
                </label>
                <textarea
                  rows={3}
                  placeholder="Describe the cohort objectives and topics covered..."
                  value={createDesc}
                  onChange={(e) => setCreateDesc(e.target.value)}
                  className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-stone-400"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {createSubmitting ? 'Creating...' : 'Create Classroom'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
