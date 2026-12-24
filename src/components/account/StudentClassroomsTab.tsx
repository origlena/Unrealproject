import React, { useEffect, useState } from 'react';
import {
  GraduationCap,
  Plus,
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  Award,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  User,
  Layers,
  ChevronRight,
  Copy,
  Check,
  Lock,
} from 'lucide-react';
import { UserProfile, Classroom, ClassroomEnrollment, ClassroomAssignment, Project } from '../../types';
import { classroomService } from '../../services/classroomService';
import { projectService } from '../../services/projectService';
import { learningService } from '../../services/learningService';
import { certificateService } from '../../services/certificateService';
import { EmptyState } from '../common/EmptyState';

interface StudentClassroomsTabProps {
  userProfile: UserProfile;
  navigate: (path: string) => void;
  setActiveTab?: (tab: string) => void;
}

interface EnrolledClassroomWithDetails {
  classroom: Classroom;
  enrollment: ClassroomEnrollment;
  assignments: ClassroomAssignment[];
}

export const StudentClassroomsTab: React.FC<StudentClassroomsTabProps> = ({
  userProfile,
  navigate,
  setActiveTab,
}) => {
  const [enrolledClassrooms, setEnrolledClassrooms] = useState<EnrolledClassroomWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [allProjects, setAllProjects] = useState<Record<string, Project>>({});
  const [purchasedSet, setPurchasedSet] = useState<Set<string>>(new Set());
  const [userProgressMap, setUserProgressMap] = useState<Record<string, any>>({});
  const [userSubmissions, setUserSubmissions] = useState<any[]>([]);
  const [userCertificates, setUserCertificates] = useState<any[]>([]);

  // Join Code Modal / Drawer
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinVerifying, setJoinVerifying] = useState(false);
  const [joinPreview, setJoinPreview] = useState<{
    classroomId: string;
    name: string;
    description: string;
    gradeLevel: string;
    focus: string;
    session: string;
    educatorName: string;
    status: string;
  } | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joinSuccess, setJoinSuccess] = useState<string | null>(null);

  // Selected assignment for instructions modal
  const [selectedAssignment, setSelectedAssignment] = useState<ClassroomAssignment | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [enrollmentList, projs, accessSet, progMap, subs, certs] = await Promise.all([
        classroomService.getStudentEnrollments(userProfile.uid),
        projectService.getAllProjects(),
        learningService.getPurchasedProjectIdentifiers(userProfile.uid),
        learningService.getAllUserProgress(userProfile.uid),
        learningService.getUserSubmissions(userProfile.uid),
        certificateService.getUserCertificates(userProfile.uid),
      ]);

      const projMap: Record<string, Project> = {};
      projs.forEach((p) => {
        projMap[p.id] = p;
        if (p.slug) projMap[p.slug] = p;
      });
      setAllProjects(projMap);
      setPurchasedSet(accessSet);
      setUserProgressMap(progMap);
      setUserSubmissions(subs);
      setUserCertificates(certs);

      // Fetch assignments for each enrolled classroom
      const fullList: EnrolledClassroomWithDetails[] = [];
      for (const item of enrollmentList) {
        const assigns = await classroomService.getClassroomAssignments(item.classroom.id);
        fullList.push({
          classroom: item.classroom,
          enrollment: item.enrollment,
          assignments: assigns,
        });
      }

      setEnrolledClassrooms(fullList);
    } catch (err) {
      console.error('Error loading student classrooms:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userProfile.uid) {
      loadData();
    }
  }, [userProfile.uid]);

  const handleVerifyCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = joinCodeInput.trim().toUpperCase();
    if (!clean) {
      setJoinError('Please enter a classroom join code (e.g. CL-8R9X2K).');
      return;
    }

    setJoinVerifying(true);
    setJoinError(null);
    setJoinPreview(null);

    try {
      const preview = await classroomService.previewClassroomByJoinCode(clean);
      setJoinPreview(preview);
    } catch (err: any) {
      setJoinError(err.message || 'Invalid join code. Please verify with your educator.');
    } finally {
      setJoinVerifying(false);
    }
  };

  const handleConfirmJoin = async () => {
    if (!joinPreview) return;
    setJoinVerifying(true);
    setJoinError(null);

    try {
      await classroomService.joinClassroomWithCode(
        userProfile.uid,
        userProfile.name,
        joinPreview.name ? joinCodeInput : '',
        userProfile.avatarColor
      );

      setJoinSuccess(`Successfully joined ${joinPreview.name}!`);
      setJoinCodeInput('');
      setJoinPreview(null);
      setTimeout(() => {
        setIsJoinModalOpen(false);
        setJoinSuccess(null);
        loadData();
      }, 1500);
    } catch (err: any) {
      setJoinError(err.message || 'Failed to join classroom.');
    } finally {
      setJoinVerifying(false);
    }
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  if (loading) {
    return (
      <div className="py-16 text-center space-y-4">
        <div className="w-10 h-10 border-2 border-stone-800 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm text-stone-500 font-medium">Loading your classrooms and batch assignments...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Top Banner / Join Classroom Bar */}
      <div className="bg-stone-900 text-white rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-md border border-stone-800">
        <div className="space-y-2 max-w-xl">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-semibold tracking-wide">
            <GraduationCap className="w-3.5 h-3.5" />
            Classroom LMS Portal
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Classrooms & Batch Learning
          </h2>
          <p className="text-sm text-stone-300 leading-relaxed">
            Collaborate with your school, STEM lab, or robotics batch. Submit projects, receive direct teacher feedback, and earn certificates.
          </p>
        </div>

        <button
          id="btn-join-classroom-open"
          onClick={() => {
            setJoinError(null);
            setJoinSuccess(null);
            setJoinPreview(null);
            setJoinCodeInput('');
            setIsJoinModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold text-sm tracking-wide shadow-sm hover:shadow transition-all shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Join a Classroom
        </button>
      </div>

      {/* Enrolled Classrooms Section */}
      {enrolledClassrooms.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 sm:p-12 text-center space-y-4">
          <div className="w-14 h-14 bg-stone-100 text-stone-700 rounded-2xl flex items-center justify-center mx-auto border border-stone-200">
            <GraduationCap className="w-7 h-7" />
          </div>
          <h3 className="text-xl font-bold text-stone-900">Not enrolled in any classrooms yet</h3>
          <p className="text-sm text-stone-600 max-w-md mx-auto leading-relaxed">
            Has your teacher or lab mentor provided a Classroom Code? Join using your code to see assigned projects and track your batch progress.
          </p>
          <button
            onClick={() => setIsJoinModalOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Enter Classroom Code
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {enrolledClassrooms.map(({ classroom, enrollment, assignments }) => (
            <div
              key={classroom.id}
              className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-2xs hover:shadow-xs transition-shadow"
            >
              {/* Classroom Header */}
              <div className="p-6 bg-stone-50/70 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-200 text-stone-800">
                      {classroom.gradeLevel || 'Batch'}
                    </span>
                    {classroom.session && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-200 text-stone-700">
                        {classroom.session}
                      </span>
                    )}
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        classroom.status === 'active'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {classroom.status === 'active' ? 'Active Batch' : 'Archived'}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-stone-900">{classroom.name}</h3>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-stone-500">
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-stone-400" />
                      Educator: <strong className="text-stone-700">{classroom.educatorName}</strong>
                    </span>
                    {classroom.focus && (
                      <span className="inline-flex items-center gap-1">
                        <Layers className="w-3.5 h-3.5 text-stone-400" />
                        Focus: {classroom.focus}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-center">
                  <div className="px-3 py-1.5 bg-white border border-stone-200 rounded-lg text-xs text-stone-600 font-mono">
                    Code: <strong className="text-stone-900">{classroom.joinCode}</strong>
                  </div>
                  <button
                    onClick={() => copyCode(classroom.joinCode)}
                    title="Copy Join Code"
                    className="p-2 text-stone-500 hover:text-stone-800 hover:bg-stone-200/60 rounded-lg transition-colors cursor-pointer"
                  >
                    {copiedCode === classroom.joinCode ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Classroom Assignments List */}
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-stone-900 uppercase tracking-wider">
                    Assigned STEM Projects ({assignments.length})
                  </h4>
                </div>

                {assignments.length === 0 ? (
                  <div className="py-8 text-center text-xs text-stone-500 bg-stone-50 rounded-xl border border-dashed border-stone-200">
                    No projects have been assigned by your educator yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {assignments.map((assignment) => {
                      const proj = allProjects[assignment.projectId] || null;
                      const hasAccess =
                        purchasedSet.has(assignment.projectId) ||
                        purchasedSet.has(assignment.projectSlug);

                      const prog = userProgressMap[assignment.projectId] || null;
                      const completedCount = prog?.completedModules?.length || 0;
                      const totalMod = prog?.totalSteps || 7;
                      const percent =
                        totalMod > 0 ? Math.min(100, Math.round((completedCount / totalMod) * 100)) : 0;

                      const sub = userSubmissions.find((s) => s.projectId === assignment.projectId);
                      const cert = userCertificates.find((c) => c.projectId === assignment.projectId);

                      return (
                        <div
                          key={assignment.id}
                          className="border border-stone-200 rounded-xl p-5 bg-stone-50/50 hover:bg-white hover:border-stone-300 transition-all space-y-4 flex flex-col justify-between"
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`px-2 py-0.5 rounded text-xs font-semibold ${
                                  assignment.status === 'active'
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-stone-200 text-stone-600'
                                }`}
                              >
                                {assignment.status === 'active' ? 'Active Assignment' : 'Closed'}
                              </span>

                              {assignment.dueDate && (
                                <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                                  <Clock className="w-3 h-3 text-stone-400" />
                                  Due: {new Date(assignment.dueDate).toLocaleDateString()}
                                </span>
                              )}
                            </div>

                            <h5 className="font-bold text-stone-900 text-base leading-tight">
                              {assignment.projectTitle}
                            </h5>

                            {assignment.instructions && (
                              <p className="text-xs text-stone-600 line-clamp-2 italic bg-white p-2.5 rounded-lg border border-stone-200">
                                "{assignment.instructions}"
                              </p>
                            )}

                            {/* Status and Progress Breakdown */}
                            <div className="space-y-1.5 pt-2">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-stone-500 font-medium">Lab Progress</span>
                                <span className="font-bold text-stone-800">{percent}%</span>
                              </div>
                              <div className="w-full h-2 bg-stone-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                                  style={{ width: `${percent}%` }}
                                />
                              </div>
                            </div>

                            {/* Badges / Submissions & Feedback Banner */}
                            <div className="pt-2 flex flex-wrap items-center gap-2">
                              {sub && (
                                <span
                                  className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                                    sub.status === 'approved'
                                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                      : sub.status === 'changes_requested'
                                      ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                      : 'bg-blue-100 text-blue-800 border border-blue-200'
                                  }`}
                                >
                                  {sub.status === 'approved' ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  ) : sub.status === 'changes_requested' ? (
                                    <AlertCircle className="w-3.5 h-3.5" />
                                  ) : (
                                    <Clock className="w-3.5 h-3.5" />
                                  )}
                                  Submission: {sub.status.replace('_', ' ')}
                                </span>
                              )}

                              {cert && (
                                <button
                                  onClick={() => navigate(`/certificate/${cert.certificateId}`)}
                                  className="px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200 inline-flex items-center gap-1 hover:bg-purple-200 transition-colors cursor-pointer"
                                >
                                  <Award className="w-3.5 h-3.5 text-purple-600" />
                                  Certificate Verified
                                </button>
                              )}
                            </div>

                            {/* Teacher Feedback Note if available */}
                            {sub?.feedback && (
                              <div className="p-3 rounded-xl bg-stone-100 border border-stone-200 space-y-1">
                                <div className="flex items-center gap-1.5 text-xs font-bold text-stone-800">
                                  <MessageSquare className="w-3.5 h-3.5 text-stone-600" />
                                  Educator Feedback:
                                </div>
                                <p className="text-xs text-stone-700 leading-relaxed">{sub.feedback}</p>
                              </div>
                            )}
                          </div>

                          {/* Action Buttons with strict Learn gating */}
                          <div className="pt-2 flex items-center justify-between gap-3 border-t border-stone-200">
                            {hasAccess ? (
                              <button
                                onClick={() => navigate(`/projects/${assignment.projectSlug}/learn`)}
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 transition-colors cursor-pointer"
                              >
                                <BookOpen className="w-3.5 h-3.5" />
                                Open Interactive Lab
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            ) : (
                              <div className="flex items-center justify-between w-full">
                                <span className="inline-flex items-center gap-1 text-xs text-stone-500 font-medium">
                                  <Lock className="w-3 h-3 text-stone-400" />
                                  Kit Required
                                </span>
                                <button
                                  onClick={() =>
                                    navigate(
                                      proj?.slug
                                        ? `/products/${proj.slug}`
                                        : `/projects/${assignment.projectSlug}`
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  Order Kit
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              </div>
                            )}

                            {assignment.instructions && (
                              <button
                                onClick={() => setSelectedAssignment(assignment)}
                                className="text-xs text-stone-500 hover:text-stone-800 underline transition-colors cursor-pointer"
                              >
                                Instructions
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* JOIN CLASSROOM MODAL */}
      {isJoinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 sm:p-8 space-y-6 shadow-2xl border border-stone-200">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                <GraduationCap className="w-5 h-5" />
              </div>
              <h3 className="text-xl font-extrabold text-stone-900 tracking-tight">
                Join an Educator Classroom
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Enter the 6-character classroom code given to you by your teacher (e.g. <code>CL-8R9X2K</code>).
              </p>
            </div>

            {joinError && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                <span>{joinError}</span>
              </div>
            )}

            {joinSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                <span>{joinSuccess}</span>
              </div>
            )}

            {!joinPreview ? (
              <form onSubmit={handleVerifyCode} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-stone-700 mb-1">
                    Classroom Join Code
                  </label>
                  <input
                    type="text"
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    placeholder="CL-XXXXXX"
                    className="w-full px-4 py-3 bg-stone-50 border border-stone-300 rounded-xl text-lg font-mono tracking-widest text-center font-bold uppercase focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                    maxLength={10}
                    disabled={joinVerifying}
                    autoFocus
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsJoinModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={joinVerifying || !joinCodeInput.trim()}
                    className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {joinVerifying ? 'Verifying...' : 'Find Classroom'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-5">
                <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    Classroom Found
                  </div>
                  <h4 className="text-lg font-bold text-stone-900">{joinPreview.name}</h4>
                  <div className="text-xs text-stone-600 space-y-1">
                    <p>
                      <strong>Educator:</strong> {joinPreview.educatorName}
                    </p>
                    <p>
                      <strong>Grade Level:</strong> {joinPreview.gradeLevel || 'Standard'}
                    </p>
                    {joinPreview.focus && (
                      <p>
                        <strong>Focus:</strong> {joinPreview.focus}
                      </p>
                    )}
                    {joinPreview.session && (
                      <p>
                        <strong>Session:</strong> {joinPreview.session}
                      </p>
                    )}
                  </div>
                  {joinPreview.description && (
                    <p className="text-xs text-stone-500 pt-1 border-t border-stone-200">
                      {joinPreview.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setJoinPreview(null)}
                    className="px-4 py-2.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmJoin}
                    disabled={joinVerifying}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {joinVerifying ? 'Joining...' : 'Confirm & Join Classroom'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ASSIGNMENT INSTRUCTIONS MODAL */}
      {selectedAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-stone-200">
            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                Assignment Instructions
              </span>
              <h3 className="text-xl font-bold text-stone-900">{selectedAssignment.projectTitle}</h3>
              {selectedAssignment.dueDate && (
                <p className="text-xs text-stone-500">
                  Due date: {new Date(selectedAssignment.dueDate).toLocaleDateString()}
                </p>
              )}
            </div>

            <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-700 leading-relaxed max-h-60 overflow-y-auto whitespace-pre-wrap">
              {selectedAssignment.instructions || 'No specific instructions provided.'}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSelectedAssignment(null)}
                className="px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
