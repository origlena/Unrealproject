import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Project, ProjectSubmission } from '../../types';
import { learningService } from '../../services/learningService';
import { useAuth } from '../../context/AuthContext';
import { ProjectSubmissionForm } from './ProjectSubmissionForm';
import { InteractivePinoutDiagram } from './InteractivePinoutDiagram';
import { CurriculumStepperView } from './CurriculumStepperView';
import { Badge } from '../common/Badge';
import {
  extractWiringChecklist,
  loadWiringChecklistState,
  saveWiringChecklistState,
} from '../../utils/workbench';
import {
  CheckCircle2,
  Copy,
  Check,
  ChevronRight,
  ChevronLeft,
  BookOpen,
  Cpu,
  Layers,
  Activity,
  FileCode,
  Wrench,
  AlertTriangle,
  GraduationCap,
  Send,
  AlertCircle,
  Award,
  HelpCircle,
  X,
  Radio,
  Sun,
  CheckSquare,
  Square,
} from 'lucide-react';

interface ProjectLessonViewerProps {
  project: Project;
  navigate: (path: string) => void;
}

export const ProjectLessonViewer: React.FC<ProjectLessonViewerProps> = ({ project, navigate }) => {
  const { currentUser } = useAuth();

  // Active navigation tab/module
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam) return tabParam;
    }
    return 'intro';
  });
  const [copiedCode, setCopiedCode] = useState(false);
  const [revealedViva, setRevealedViva] = useState<Record<number, boolean>>({});

  // Real progress state
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>({});
  const [existingSubmission, setExistingSubmission] = useState<ProjectSubmission | null>(null);
  const [loadingProgress, setLoadingProgress] = useState(true);
  const [v9LabData, setV9LabData] = useState<{
    curriculumSteps: any[];
    submission: any | null;
    certificate: any | null;
  } | null>(null);

  // Wiring View State
  const [wiringViewMode, setWiringViewMode] = useState<'interactive' | 'static'>('interactive');

  // Workbench Mode: Screen Wake Lock (gracefully hidden when unsupported)
  const wakeLockSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof (navigator as any).wakeLock?.request === 'function';
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<any>(null);

  const releaseWakeLock = async () => {
    const sentinel = wakeLockRef.current;
    wakeLockRef.current = null;
    if (sentinel && typeof sentinel.release === 'function') {
      try {
        await sentinel.release();
      } catch {
        // Ignore already-released sentinel
      }
    }
  };

  const acquireWakeLock = async (): Promise<boolean> => {
    if (!wakeLockSupported) return false;
    try {
      const sentinel = await (navigator as any).wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      if (sentinel && typeof sentinel.addEventListener === 'function') {
        sentinel.addEventListener('release', () => {
          if (wakeLockRef.current === sentinel) {
            wakeLockRef.current = null;
          }
        });
      }
      return true;
    } catch {
      return false;
    }
  };

  const handleToggleWakeLock = async () => {
    if (wakeLockActive) {
      setWakeLockActive(false);
      await releaseWakeLock();
    } else {
      const ok = await acquireWakeLock();
      if (ok) {
        setWakeLockActive(true);
      }
    }
  };

  useEffect(() => {
    if (!wakeLockActive || !wakeLockSupported) return;
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !wakeLockRef.current) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [wakeLockActive, wakeLockSupported]);

  useEffect(() => {
    return () => {
      void releaseWakeLock();
    };
  }, []);

  // Module 4: Monospace Pinout & Wiring Verification Checklist
  const wiringKey = project.id || project.slug;
  const wiringChecklist = useMemo(() => extractWiringChecklist(project), [project]);
  const [checkedWires, setCheckedWires] = useState<Record<string, boolean>>(() =>
    loadWiringChecklistState(wiringKey)
  );

  useEffect(() => {
    setCheckedWires(loadWiringChecklistState(wiringKey));
  }, [wiringKey]);

  const toggleWireCheck = (wireId: string) => {
    setCheckedWires((prev) => {
      const next = { ...prev, [wireId]: !prev[wireId] };
      saveWiringChecklistState(wiringKey, next);
      return next;
    });
  };

  const checkedWireCount = wiringChecklist.filter((item) => checkedWires[item.id]).length;
  const wiringChecklistPct =
    wiringChecklist.length > 0
      ? Math.round((checkedWireCount / wiringChecklist.length) * 100)
      : 0;

  // Load real user progress & submission from Supabase
  useEffect(() => {
    const loadUserData = async () => {
      if (!currentUser) {
        setLoadingProgress(false);
        return;
      }
      try {
        const [progress, submission] = await Promise.all([
          learningService.getUserProgress(currentUser.uid, project.id),
          learningService.getProjectSubmission(currentUser.uid, project.id),
        ]);

        if (progress?.completedSteps) {
          const stepMap: Record<string, boolean> = {};
          progress.completedSteps.forEach((s) => {
            stepMap[s] = true;
          });
          setCompletedSteps(stepMap);
        }

        if (submission) {
          setExistingSubmission(submission);
        }

        // Load V9 normalized Digital Lab state when project uses multi-step curriculum
        if (project.slug && Array.isArray(project.curriculumSteps) && project.curriculumSteps.length > 0) {
          try {
            const labPayload = await learningService.fetchStudentLearnLab(project.slug);
            if (labPayload && Array.isArray(labPayload.curriculumSteps) && labPayload.curriculumSteps.length > 0) {
              setV9LabData({
                curriculumSteps: labPayload.curriculumSteps,
                submission: labPayload.submission || null,
                certificate: labPayload.certificate || null,
              });
            }
          } catch {
            // Fall back to client-side project.curriculumSteps if offline or API unavailable
          }
        }
      } catch (err) {
        console.warn('Error loading learning data from Supabase:', err);
      } finally {
        setLoadingProgress(false);
      }
    };
    loadUserData();
  }, [currentUser, project.id, project.slug, project.curriculumSteps]);

  // Compute total steps from buildSteps and modules
  const buildSteps = project.buildSteps || [];
  const modules = project.modules || [];
  
  // Calculate total identifiable steps in this project
  const totalStepKeys: string[] = [];
  buildSteps.forEach((s, idx) => totalStepKeys.push(`build-${s.id || idx}`));
  modules.forEach((m, mIdx) => {
    if (m.steps) {
      m.steps.forEach((_, sIdx) => totalStepKeys.push(`mod-${mIdx}-${sIdx}`));
    }
  });

  const completedCount = Object.keys(completedSteps).filter(
    (k) => completedSteps[k] && totalStepKeys.includes(k)
  ).length;

  const totalStepsCount = Math.max(1, totalStepKeys.length);
  const progressPercentage = Math.round((completedCount / totalStepsCount) * 100);

  const toggleStep = async (stepKey: string) => {
    const nextState = !completedSteps[stepKey];
    const updated = {
      ...completedSteps,
      [stepKey]: nextState,
    };
    setCompletedSteps(updated);

    if (currentUser) {
      const activeCompletedKeys = Object.keys(updated).filter((k) => updated[k]);
      const isComplete = totalStepKeys.length > 0 && activeCompletedKeys.length >= totalStepKeys.length;
      try {
        await learningService.saveProgress(currentUser.uid, project.id, {
          completedSteps: activeCompletedKeys,
          totalSteps: totalStepKeys.length,
          isCompleted: isComplete,
          projectSlug: project.slug,
        });
      } catch (err) {
        console.warn('Could not save progress to Supabase:', err);
      }
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const toggleVivaAnswer = (idx: number) => {
    setRevealedViva((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  // Define structured lesson sections based on real data
  const sections = [
    { id: 'intro', label: '1. Overview & Concepts', icon: BookOpen, available: true },
    {
      id: 'hardware',
      label: '2. Hardware & Components',
      icon: Cpu,
      available: !!(project.requiredComponents && project.requiredComponents.length > 0),
    },
    {
      id: 'assembly',
      label: '3. Step-by-Step Assembly',
      icon: Layers,
      available: !!(buildSteps.length > 0 || modules.some((m) => m.type === 'assembly')),
    },
    {
      id: 'wiring',
      label: '4. Wiring & Pinouts',
      icon: Activity,
      available: !!(
        project.wiringInformation?.instructions ||
        project.wiringInformation?.diagram ||
        project.interactiveWiringDiagram ||
        (project.requiredComponents && project.requiredComponents.length > 0) ||
        modules.some((m) => m.pinConnections && m.pinConnections.length > 0)
      ),
    },
    {
      id: 'code',
      label: '5. Microcontroller Code',
      icon: FileCode,
      available: !!(project.code?.code || modules.some((m) => m.codeSnippet)),
    },
    {
      id: 'testing',
      label: '6. Testing & Validation',
      icon: Wrench,
      available: !!(project.testingInstructions?.procedure || project.testingInstructions?.expectedBehavior),
    },
    {
      id: 'troubleshooting',
      label: '7. Troubleshooting',
      icon: AlertTriangle,
      available: !!(project.troubleshooting && project.troubleshooting.length > 0),
    },
    {
      id: 'viva',
      label: '8. Viva & Q&A Prep',
      icon: GraduationCap,
      available: !!(modules.some((m) => m.vivaQuestions && m.vivaQuestions.length > 0)),
    },
    { id: 'submission', label: '9. Submit Project', icon: Send, available: true },
  ].filter((s) => s.available);

  const currentSectionIdx = sections.findIndex((s) => s.id === activeTab);

  // V9 Multi-Step Curriculum Mode: render when project has structured curriculumSteps[]
  const activeV9Steps =
    v9LabData?.curriculumSteps && v9LabData.curriculumSteps.length > 0
      ? v9LabData.curriculumSteps
      : project.curriculumSteps && project.curriculumSteps.length > 0
      ? project.curriculumSteps
      : [];

  if (activeV9Steps.length > 0) {
    return (
      <CurriculumStepperView
        project={project}
        steps={activeV9Steps}
        initialSubmission={v9LabData?.submission || existingSubmission}
        initialCertificate={v9LabData?.certificate || null}
        navigate={navigate}
        onSubmissionUpdated={(sub) => {
          setExistingSubmission(sub);
          setV9LabData((prev) =>
            prev ? { ...prev, submission: sub } : { curriculumSteps: activeV9Steps, submission: sub, certificate: null }
          );
        }}
      />
    );
  }

  return (
    <div className="space-y-8 relative">
      {/* Progress & Quick Milestone Status Bar */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              Live Progress Tracking
            </span>
            <span className="text-xs font-bold text-stone-400">•</span>
            <span className="text-xs font-bold text-stone-700">
              {completedCount} of {totalStepsCount} steps completed
            </span>
          </div>
          <div className="w-full sm:w-80 h-2 bg-stone-100 rounded-full overflow-hidden border border-stone-200">
            <div
              className="h-full bg-emerald-700 rounded-full transition-all duration-300"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          {/* Workbench Mode: Screen Wake Lock Toggle (only on supported browsers) */}
          {wakeLockSupported && (
            <button
              type="button"
              id="workbench-wakelock-toggle"
              aria-pressed={wakeLockActive}
              onClick={() => void handleToggleWakeLock()}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                wakeLockActive
                  ? 'bg-[#EEF6EC] border-[#0D5C23] text-[#0D5C23]'
                  : 'bg-white border-stone-200 text-stone-700 hover:border-[#0D5C23]/40 hover:text-[#0D5C23]'
              }`}
            >
              <Sun className={`w-3.5 h-3.5 ${wakeLockActive ? 'text-[#4E9E18]' : 'text-stone-500'}`} />
              <span>
                {wakeLockActive ? 'Workbench Mode: Screen Awake' : 'Keep Screen Awake'}
              </span>
            </button>
          )}

          {/* Digital STEM Lab Workbench Button */}
          <button
            type="button"
            onClick={() => navigate(`/learn/${project.slug}/lab`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5 text-emerald-400" />
            <span>Digital STEM Lab</span>
            <span className="text-[10px] bg-stone-800 text-emerald-300 px-1.5 py-0.2 rounded-md font-mono hidden sm:inline">
              V2.6
            </span>
          </button>

          {existingSubmission?.status === 'approved' ? (
            <button
              type="button"
              onClick={() => setActiveTab('submission')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-extrabold cursor-pointer transition-colors shadow-2xs"
            >
              <Award className="w-4 h-4 text-emerald-600" />
              <span>Certificate Available</span>
            </button>
          ) : existingSubmission?.status === 'changes_requested' ? (
            <button
              type="button"
              onClick={() => setActiveTab('submission')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <span>Revisions Requested</span>
            </button>
          ) : existingSubmission ? (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-50 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 text-amber-600" /> Certificate Pending Review
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('submission')}
              className="px-4 py-2 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Send className="w-3.5 h-3.5" />
              Submit Completed Build
            </button>
          )}
        </div>
      </div>

      {/* Main Learning Experience Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Lesson Navigation Sidebar */}
        <div className="lg:col-span-4 bg-white border border-stone-200 rounded-2xl p-4 shadow-xs space-y-3 sticky top-24">
          <div className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-stone-600 border-b border-stone-100">
            Project Learning Steps ({sections.length})
          </div>

          <div className="space-y-1.5">
            {sections.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeTab === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveTab(sec.id)}
                  className={`w-full flex items-center justify-between p-3 rounded-xl text-left text-xs font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-stone-600'}`} />
                    <span className="truncate">{sec.label}</span>
                  </div>
                  <ChevronRight className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-stone-600'}`} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Active Lesson Content Body */}
        <div className="lg:col-span-8 space-y-6">
          {/* SECTION 1: OVERVIEW & CONCEPTS */}
          {activeTab === 'intro' && (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="space-y-2 border-b border-stone-100 pb-4">
                <Badge variant="emerald" size="sm">
                  Module 1
                </Badge>
                <h3 className="text-2xl font-bold text-stone-900 tracking-tight">
                  Project Overview & Core Scientific Concepts
                </h3>
              </div>

              {project.description && (
                <div className="prose prose-sm max-w-none text-stone-700 leading-relaxed font-normal">
                  <p className="whitespace-pre-wrap">{project.description}</p>
                </div>
              )}

              {project.learningObjectives && project.learningObjectives.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    What You Will Master:
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {project.learningObjectives.map((obj, i) => (
                      <div
                        key={i}
                        className="flex items-start gap-2 p-3 bg-stone-50 rounded-xl border border-stone-200/80"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        <span className="text-xs text-stone-800 font-medium">{obj}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {project.concepts && project.concepts.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    Key STEM Concepts:
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {project.concepts.map((c, i) => (
                      <span
                        key={i}
                        className="px-3 py-1 bg-stone-100 text-stone-700 rounded-full text-xs font-bold"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: HARDWARE & COMPONENTS */}
          {activeTab === 'hardware' && (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="space-y-2 border-b border-stone-100 pb-4">
                <Badge variant="emerald" size="sm">
                  Module 2
                </Badge>
                <h3 className="text-2xl font-bold text-stone-900 tracking-tight">
                  What's in the Box: Hardware Components Checklist
                </h3>
                <p className="text-xs text-stone-600">
                  Verify your hardware items before beginning breadboard assembly.
                </p>
              </div>

              {project.requiredComponents && project.requiredComponents.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {project.requiredComponents.map((comp, idx) => (
                    <div
                      key={idx}
                      className="p-4 border border-stone-200 rounded-xl bg-stone-50 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-stone-900">{comp.name}</span>
                          <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            Qty: {comp.quantity || 1}
                          </span>
                        </div>
                        {comp.description && (
                          <p className="text-xs text-stone-600 mt-1.5 leading-relaxed font-normal">
                            {comp.description}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {project.safetyNotes && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-medium">
                  <strong>Safety Tip:</strong> {project.safetyNotes}
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: STEP-BY-STEP ASSEMBLY */}
          {activeTab === 'assembly' && (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="space-y-2 border-b border-stone-100 pb-4">
                <Badge variant="emerald" size="sm">
                  Module 3
                </Badge>
                <h3 className="text-2xl font-bold text-stone-900 tracking-tight">
                  Guided Physical Assembly Instructions
                </h3>
                <p className="text-xs text-stone-600">
                  Click on each step's checkbox as you place components on your breadboard or chassis.
                </p>
              </div>

              {buildSteps.length > 0 ? (
                <div className="space-y-4">
                  {buildSteps.map((step, idx) => {
                    const stepKey = `build-${step.id || idx}`;
                    const isDone = !!completedSteps[stepKey];
                    return (
                      <div
                        key={step.id || idx}
                        className={`p-5 rounded-2xl border transition-all cursor-pointer ${
                          isDone
                            ? 'bg-emerald-50/60 border-emerald-300'
                            : 'bg-white border-stone-200 hover:border-stone-400'
                        }`}
                        onClick={() => toggleStep(stepKey)}
                      >
                        <div className="flex items-start gap-4">
                          <button
                            type="button"
                            className="mt-0.5 shrink-0"
                            aria-label={`Toggle completion of step ${idx + 1}`}
                          >
                            <CheckCircle2
                              className={`w-5 h-5 ${
                                isDone ? 'text-emerald-700 fill-emerald-100' : 'text-stone-300'
                              }`}
                            />
                          </button>
                          <div className="flex-1 space-y-2">
                            <div className="flex items-center justify-between">
                              <h4
                                className={`text-base font-bold ${
                                  isDone ? 'text-emerald-950 line-through' : 'text-stone-900'
                                }`}
                              >
                                Step {idx + 1}: {step.title}
                              </h4>
                              {step.estimatedTime && (
                                <span className="text-[11px] font-bold text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full">
                                  {step.estimatedTime}
                                </span>
                              )}
                            </div>

                            <p className="text-xs sm:text-sm text-stone-700 whitespace-pre-wrap leading-relaxed">
                              {step.description}
                            </p>

                            {step.image && (
                              <div className="mt-3 rounded-xl overflow-hidden border border-stone-200 bg-stone-50 p-2 max-w-md">
                                <img
                                  src={step.image}
                                  alt={step.title}
                                  className="w-full h-auto object-cover rounded-lg"
                                  referrerPolicy="no-referrer"
                                />
                              </div>
                            )}

                            {step.tips && (
                              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-medium">
                                <strong>Maker Tip:</strong> {step.tips}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-stone-600">No assembly steps specified.</p>
              )}
            </div>
          )}

          {/* SECTION 4: WIRING & PINOUTS */}
          {activeTab === 'wiring' && (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-4">
                <div className="space-y-1">
                  <Badge variant="emerald" size="sm">
                    Module 4
                  </Badge>
                  <h3 className="text-2xl font-bold text-stone-900 tracking-tight">
                    Wiring Connections & Pinout Diagram
                  </h3>
                  <p className="text-xs text-stone-600">
                    Inspect digital pinouts, power rails, signal wires, and rule-based circuit diagnostics.
                  </p>
                </div>

                {project.wiringInformation?.diagram && (
                  <div className="flex items-center bg-stone-100 p-1 rounded-xl shrink-0 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setWiringViewMode('interactive')}
                      className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                        wiringViewMode === 'interactive'
                          ? 'bg-white text-stone-900 shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Interactive Pinout
                    </button>
                    <button
                      type="button"
                      onClick={() => setWiringViewMode('static')}
                      className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                        wiringViewMode === 'static'
                          ? 'bg-white text-stone-900 shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Schematic Image
                    </button>
                  </div>
                )}
              </div>

              {/* View 1: Interactive Topological Pinout & Diagnostic Visualizer */}
              {wiringViewMode === 'interactive' && (
                <div className="space-y-6">
                  <InteractivePinoutDiagram
                    project={project}
                  />
                </div>
              )}

              {/* View 2: Static Schematic Diagram */}
              {wiringViewMode === 'static' && project.wiringInformation?.diagram && (
                <div className="rounded-2xl overflow-hidden border border-stone-200 bg-stone-50 p-3">
                  <img
                    src={project.wiringInformation.diagram}
                    alt="Wiring Pinout Diagram"
                    className="w-full h-auto max-h-[500px] object-contain mx-auto"
                    referrerPolicy="no-referrer"
                  />
                </div>
              )}

              {/* Connection Instructions */}
              {project.wiringInformation?.instructions && (
                <div className="p-5 bg-stone-50 border border-stone-200 rounded-xl space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    Detailed Connection Instructions:
                  </h4>
                  <p className="text-xs sm:text-sm text-stone-800 whitespace-pre-wrap leading-relaxed">
                    {project.wiringInformation.instructions}
                  </p>
                </div>
              )}

              {/* Interactive Monospace Pinout & Wiring Verification Checklist */}
              {wiringChecklist.length > 0 && (
                <div
                  id="wiring-verification-checklist"
                  className="p-5 bg-[#F7FAF6] border border-[#E1EAE1] rounded-xl space-y-3.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#111C15]">
                        Pinout &amp; Wiring Verification Checklist
                      </h4>
                      <p className="text-[11px] text-[#5B6B60]">
                        Check off each jumper wire after double-checking polarity before powering on.
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#0D5C23] bg-[#EEF6EC] border border-[#C6E6D0] px-2.5 py-1 rounded-lg tabular-nums shrink-0 self-start sm:self-center">
                      {checkedWireCount}/{wiringChecklist.length} verified ({wiringChecklistPct}%)
                    </span>
                  </div>

                  {/* #4E9E18 Live Completion Bar */}
                  <div className="w-full h-2 bg-[#E1EAE1] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#4E9E18] rounded-full transition-[width] duration-300 ease-out"
                      style={{ width: `${wiringChecklistPct}%` }}
                    />
                  </div>

                  <div className="space-y-2">
                    {wiringChecklist.map((wire) => {
                      const isChecked = Boolean(checkedWires[wire.id]);
                      return (
                        <button
                          key={wire.id}
                          type="button"
                          onClick={() => toggleWireCheck(wire.id)}
                          aria-pressed={isChecked}
                          className={`w-full text-left p-3 rounded-lg border transition-colors flex items-start gap-3 cursor-pointer ${
                            isChecked
                              ? 'bg-[#EEF6EC] border-[#4E9E18]/45'
                              : 'bg-white border-[#E1EAE1] hover:border-[#0D5C23]/40'
                          }`}
                        >
                          {isChecked ? (
                            <CheckSquare className="w-4 h-4 text-[#4E9E18] shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-[#8A998E] shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0 flex-1 space-y-1">
                            {(wire.fromPin || wire.toPin) && (
                              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-bold">
                                {wire.fromPin && (
                                  <span className="px-2 py-0.5 rounded bg-[#F7FAF6] border border-[#E1EAE1] text-[#111C15]">
                                    {wire.fromPin}
                                  </span>
                                )}
                                {wire.fromPin && wire.toPin && (
                                  <span className="text-[#0D5C23]">→</span>
                                )}
                                {wire.toPin && (
                                  <span className="px-2 py-0.5 rounded bg-[#EEF6EC] border border-[#C6E6D0] text-[#0D5C23]">
                                    {wire.toPin}
                                  </span>
                                )}
                                {wire.wireColor && (
                                  <span className="text-[10px] font-semibold uppercase tracking-wide text-[#5B6B60] ml-1">
                                    ({wire.wireColor})
                                  </span>
                                )}
                              </div>
                            )}
                            <p
                              className={`text-xs font-medium leading-snug ${
                                isChecked ? 'text-[#0D5C23] line-through' : 'text-[#111C15]'
                              }`}
                            >
                              {wire.label}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Polarity & Safety Warning Notice */}
              {project.wiringInformation?.notes && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-medium">
                  <strong>Polarity & Voltage Notice:</strong> {project.wiringInformation.notes}
                </div>
              )}
            </div>
          )}

          {/* SECTION 5: MICROCONTROLLER CODE */}
          {activeTab === 'code' && (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="space-y-2 border-b border-stone-100 pb-4">
                <Badge variant="emerald" size="sm">
                  Module 5
                </Badge>
                <h3 className="text-2xl font-bold text-stone-900 tracking-tight">
                  Microcontroller Firmware & Program Code
                </h3>
              </div>

              {project.code?.code && (
                <div className="rounded-2xl overflow-hidden border border-stone-800 bg-[#1e1e1e] shadow-md">
                  <div className="flex items-center justify-between px-4 py-3 bg-stone-900 border-b border-stone-800">
                    <span className="text-xs font-mono text-emerald-400 uppercase tracking-wider">
                      {project.code.language || 'C++ / Arduino'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(project.code!.code)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-stone-800 hover:bg-stone-700 text-stone-200 transition-colors cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Code</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-4 sm:p-6 text-xs sm:text-sm font-mono overflow-x-auto text-stone-200 leading-relaxed">
                    <code>{project.code.code}</code>
                  </pre>
                </div>
              )}

              {project.code?.explanation && (
                <div className="p-5 bg-stone-50 border border-stone-200 rounded-xl space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    Code Explanation & Logic Walkthrough
                  </h4>
                  <p className="text-xs sm:text-sm text-stone-800 whitespace-pre-wrap leading-relaxed">
                    {project.code.explanation}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* SECTION 6: TESTING & VALIDATION */}
          {activeTab === 'testing' && (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="space-y-2 border-b border-stone-100 pb-4">
                <Badge variant="emerald" size="sm">
                  Module 6
                </Badge>
                <h3 className="text-2xl font-bold text-stone-900 tracking-tight">
                  Testing Procedure & Expected Circuit Behavior
                </h3>
              </div>

              {project.testingInstructions?.beforeTesting && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-1.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                    Before Powering On:
                  </h4>
                  <p className="text-xs sm:text-sm text-amber-800 whitespace-pre-wrap">
                    {project.testingInstructions.beforeTesting}
                  </p>
                </div>
              )}

              {project.testingInstructions?.procedure && (
                <div className="p-5 bg-stone-50 border border-stone-200 rounded-xl space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    Step-by-Step Test Procedure:
                  </h4>
                  <p className="text-xs sm:text-sm text-stone-800 whitespace-pre-wrap leading-relaxed">
                    {project.testingInstructions.procedure}
                  </p>
                </div>
              )}

              {project.testingInstructions?.expectedBehavior && (
                <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Expected Normal Behavior:
                  </h4>
                  <p className="text-xs sm:text-sm text-emerald-900 whitespace-pre-wrap leading-relaxed">
                    {project.testingInstructions.expectedBehavior}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* SECTION 7: TROUBLESHOOTING */}
          {activeTab === 'troubleshooting' && (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="space-y-2 border-b border-stone-100 pb-4">
                <Badge variant="emerald" size="sm">
                  Module 7
                </Badge>
                <h3 className="text-2xl font-bold text-stone-900 tracking-tight">
                  Troubleshooting Common Hardware Errors
                </h3>
              </div>

              {project.troubleshooting && project.troubleshooting.length > 0 ? (
                <div className="space-y-4">
                  {project.troubleshooting.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-5 bg-stone-50 border border-stone-200 rounded-2xl space-y-3"
                    >
                      <h4 className="text-sm font-bold text-rose-700 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        {item.problem}
                      </h4>
                      {item.possibleCause && (
                        <p className="text-xs text-stone-600 pl-6">
                          <strong>Probable Cause:</strong> {item.possibleCause}
                        </p>
                      )}
                      {item.solution && (
                        <div className="ml-6 p-3 bg-white border border-stone-200 rounded-xl text-xs text-stone-800 font-medium">
                          <strong>Fix:</strong> {item.solution}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-stone-600">No troubleshooting items recorded.</p>
              )}
            </div>
          )}

          {/* SECTION 8: VIVA & Q&A */}
          {activeTab === 'viva' && (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
              <div className="space-y-2 border-b border-stone-100 pb-4">
                <Badge variant="emerald" size="sm">
                  Module 8
                </Badge>
                <h3 className="text-2xl font-bold text-stone-900 tracking-tight">
                  Viva Voce & Conceptual Evaluation Prep
                </h3>
              </div>

              {modules.flatMap((m) => m.vivaQuestions || []).map((viva, vIdx) => {
                const isRevealed = revealedViva[vIdx];
                return (
                  <div
                    key={vIdx}
                    className="p-5 border border-stone-200 rounded-2xl bg-stone-50 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <p className="text-sm font-bold text-stone-900">
                        Q{vIdx + 1}: {viva.question}
                      </p>
                      <button
                        type="button"
                        onClick={() => toggleVivaAnswer(vIdx)}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-800 shrink-0 cursor-pointer"
                      >
                        {isRevealed ? 'Hide Answer' : 'Reveal Answer'}
                      </button>
                    </div>
                    {isRevealed && (
                      <div className="pt-3 border-t border-stone-200 text-xs text-stone-800 leading-relaxed bg-white p-3.5 rounded-xl space-y-1">
                        <span className="font-bold text-emerald-800 block">Explanation:</span>
                        <p>{viva.answer}</p>
                        {viva.concept && (
                          <span className="text-[11px] text-stone-500 block pt-1">
                            <strong>STEM Principle:</strong> {viva.concept}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* SECTION 9: PROJECT SUBMISSION */}
          {activeTab === 'submission' && (
            <ProjectSubmissionForm
              project={project}
              existingSubmission={existingSubmission}
              onSubmissionSuccess={(created) => setExistingSubmission(created)}
              navigate={navigate}
            />
          )}

          {/* Prev / Next Bottom Section Buttons */}
          <div className="flex items-center justify-between pt-4 border-t border-stone-200">
            <button
              type="button"
              disabled={currentSectionIdx <= 0}
              onClick={() => {
                if (currentSectionIdx > 0) {
                  setActiveTab(sections[currentSectionIdx - 1].id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              className="px-4 py-2 bg-stone-100 text-stone-700 rounded-xl text-xs font-bold hover:bg-stone-200 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> Previous Step
            </button>

            {currentSectionIdx < sections.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  setActiveTab(sections[currentSectionIdx + 1].id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-5 py-2.5 bg-emerald-700 text-white rounded-xl text-xs font-bold hover:bg-emerald-800 cursor-pointer flex items-center gap-1 shadow-xs"
              >
                Next Step <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/learn')}
                className="px-5 py-2.5 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 cursor-pointer"
              >
                Back to Learn Hub
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
