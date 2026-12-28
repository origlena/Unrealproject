import React, { useState, useEffect } from 'react';
import { Project, ProjectLabModule, ProjectSubmission, SubmissionStatus, Certificate } from '../../types';
import { productService, AdminCatalogKit } from '../../services/productService';
import { learningService } from '../../services/learningService';
import { certificateService } from '../../services/certificateService';
import { useAuth } from '../../context/AuthContext';
import { CertificateModal } from '../certificate/CertificateModal';
import { AdminLearningModuleModal } from './AdminLearningModuleModal';
import { AdminCurriculumBuilder } from './AdminCurriculumBuilder';
import { AdminBuildSubmissionsQueue } from './AdminBuildSubmissionsQueue';
import { Modal } from '../common/Modal';
import { Badge } from '../common/Badge';
import { EmptyState } from '../common/EmptyState';
import {
  BookOpen,
  Plus,
  Edit2,
  Trash2,
  ExternalLink,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  AlertCircle,
  Clock,
  Eye,
  Award,
  Video,
  FileText,
  Code2,
  Layers,
  Bot,
  Search,
  MessageSquare,
  Check,
  X,
  Link as LinkIcon,
  Cpu,
  ShieldCheck,
  Printer,
} from 'lucide-react';

interface AdminLearningViewProps {
  initialProjectId?: string;
  navigate: (path: string) => void;
  onOpenAiAssistant?: (seedPrompt?: string) => void;
}

export const AdminLearningView: React.FC<AdminLearningViewProps> = ({
  initialProjectId,
  navigate,
  onOpenAiAssistant,
}) => {
  const { currentUser, userProfile } = useAuth();
  const [kits, setKits] = useState<AdminCatalogKit[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjectId || '');
  const [selectedKit, setSelectedKit] = useState<AdminCatalogKit | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'curriculum' | 'v9_submissions' | 'modules' | 'submissions'>('curriculum');
  const [loading, setLoading] = useState(true);
  const [savingModules, setSavingModules] = useState(false);

  // Module Modal state
  const [isModuleModalOpen, setIsModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<ProjectLabModule | null>(null);

  // Submissions state
  const [submissions, setSubmissions] = useState<ProjectSubmission[]>([]);
  const [selectedSubmission, setSelectedSubmission] = useState<ProjectSubmission | null>(null);
  const [submissionFilter, setSubmissionFilter] = useState<'all' | 'pending' | 'approved' | 'changes_requested'>('all');
  const [feedbackText, setFeedbackText] = useState('');
  const [updatingSubmission, setUpdatingSubmission] = useState(false);

  // Certificate Modal state for Admin inspection
  const [activeCertificateForModal, setActiveCertificateForModal] = useState<Certificate | null>(null);
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);
  const [loadingCertificate, setLoadingCertificate] = useState(false);

  const kitToProjectView = (kit: AdminCatalogKit): Project => {
    const base = (kit.project || {}) as Partial<Project>;
    return {
      ...base,
      id: kit.projectId || kit.productId,
      productId: kit.productId,
      title: kit.title,
      slug: kit.linkedProjectSlug || kit.slug,
      category: kit.category,
      difficulty: (kit.difficulty as any) || 'Beginner',
      status: (kit.status as any) || 'draft',
      price: kit.price,
      stock: kit.stock,
      sku: kit.sku,
      modules: Array.isArray(kit.modules) ? kit.modules : [],
      curriculumSteps: Array.isArray((base as any).curriculumSteps) ? (base as any).curriculumSteps : [],
      createdAt: base.createdAt || new Date().toISOString(),
      updatedAt: base.updatedAt || new Date().toISOString(),
    } as Project;
  };

  const loadData = async (preferredId?: string) => {
    try {
      setLoading(true);
      const [allKits, allSubmissions] = await Promise.all([
        productService.getAdminCatalogKits(),
        learningService.getAllSubmissions(),
      ]);

      const mappedProjects = allKits.map(kitToProjectView);
      setKits(allKits);
      setProjects(mappedProjects);
      setSubmissions(allSubmissions);

      if (allKits.length > 0) {
        const target = preferredId || selectedProjectId || initialProjectId || '';
        const foundKit = target
          ? allKits.find(
              (k) => k.projectId === target || k.productId === target || k.slug === target
            ) || allKits[0]
          : allKits[0];
        const key = foundKit.projectId || foundKit.productId;
        setSelectedProjectId(key);
        setSelectedKit(foundKit);
        setSelectedProject(kitToProjectView(foundKit));
      } else {
        setSelectedKit(null);
        setSelectedProject(null);
      }
    } catch (err) {
      console.error('Error loading learn hub data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(initialProjectId);
  }, [initialProjectId]);

  useEffect(() => {
    if (selectedProjectId && kits.length > 0) {
      const foundKit =
        kits.find(
          (k) =>
            k.projectId === selectedProjectId ||
            k.productId === selectedProjectId ||
            k.slug === selectedProjectId
        ) || null;
      setSelectedKit(foundKit);
      setSelectedProject(foundKit ? kitToProjectView(foundKit) : null);
    }
  }, [selectedProjectId, kits]);

  const handleSelectProject = (key: string) => {
    setSelectedProjectId(key);
    const foundKit =
      kits.find((k) => k.projectId === key || k.productId === key || k.slug === key) || null;
    setSelectedKit(foundKit);
    setSelectedProject(foundKit ? kitToProjectView(foundKit) : null);
  };

  const ensureLinkedProjectId = async (): Promise<string | null> => {
    if (!selectedKit) return selectedProject?.id || null;
    if (selectedKit.projectId && selectedKit.labSynced) {
      return selectedKit.projectId;
    }
    const ensured = await productService.ensureKitProject(selectedKit.productId);
    const nextProjectId = ensured.projectId;
    setKits((prev) =>
      prev.map((k) =>
        k.productId === selectedKit.productId
          ? { ...k, projectId: nextProjectId, labSynced: true, linkedProjectSlug: ensured.slug }
          : k
      )
    );
    setSelectedProjectId(nextProjectId);
    return nextProjectId;
  };

  const handleSaveCurriculumSteps = async (nextSteps: any[]) => {
    if (!selectedProject) return;
    setSavingModules(true);
    try {
      const targetProjectId = await ensureLinkedProjectId();
      if (!targetProjectId) throw new Error('Unable to resolve linked Digital Lab project.');
      await learningService.saveProjectCurriculumSteps(targetProjectId, nextSteps);
      setSelectedProject((prev) =>
        prev ? { ...prev, id: targetProjectId, curriculumSteps: nextSteps } : null
      );
      setKits((prev) =>
        prev.map((k) =>
          k.productId === selectedKit?.productId
            ? {
                ...k,
                projectId: targetProjectId,
                labSynced: true,
                labEnabled: nextSteps.length > 0,
                project: { ...(k.project || {}), curriculumSteps: nextSteps },
              }
            : k
        )
      );
    } finally {
      setSavingModules(false);
    }
  };

  const handleSaveModule = async (moduleData: ProjectLabModule) => {
    if (!selectedProject) return;
    try {
      setSavingModules(true);
      const targetProjectId = await ensureLinkedProjectId();
      if (!targetProjectId) throw new Error('Unable to resolve linked Digital Lab project.');

      const currentModules = [...(selectedProject.modules || [])];
      const existingIdx = currentModules.findIndex((m) => m.id === moduleData.id);

      if (existingIdx >= 0) {
        currentModules[existingIdx] = moduleData;
      } else {
        currentModules.push(moduleData);
      }

      // Re-sort by sequence order
      currentModules.sort((a, b) => (a.order || 0) - (b.order || 0));

      await learningService.saveProjectModules(targetProjectId, currentModules);

      // Update local state
      setSelectedProject((prev) =>
        prev ? { ...prev, id: targetProjectId, modules: currentModules } : null
      );
      setKits((prev) =>
        prev.map((k) =>
          k.productId === selectedKit?.productId
            ? {
                ...k,
                projectId: targetProjectId,
                labSynced: true,
                labEnabled: currentModules.length > 0,
                moduleCount: currentModules.length,
                modules: currentModules,
              }
            : k
        )
      );
      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id || p.id === targetProjectId
            ? { ...p, id: targetProjectId, modules: currentModules }
            : p
        )
      );
    } catch (err) {
      console.error('Error saving learning module:', err);
      alert('Failed to save learning module.');
    } finally {
      setSavingModules(false);
    }
  };

  const handleDeleteModule = async (moduleId: string) => {
    if (!selectedProject) return;
    if (!confirm('Are you sure you want to delete this learning module?')) return;

    try {
      setSavingModules(true);
      const targetProjectId = await ensureLinkedProjectId();
      if (!targetProjectId) return;
      const updatedModules = (selectedProject.modules || []).filter((m) => m.id !== moduleId);
      await learningService.saveProjectModules(targetProjectId, updatedModules);

      setSelectedProject((prev) =>
        prev ? { ...prev, id: targetProjectId, modules: updatedModules } : null
      );
      setKits((prev) =>
        prev.map((k) =>
          k.productId === selectedKit?.productId
            ? { ...k, projectId: targetProjectId, moduleCount: updatedModules.length, modules: updatedModules }
            : k
        )
      );
      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id || p.id === targetProjectId
            ? { ...p, id: targetProjectId, modules: updatedModules }
            : p
        )
      );
    } catch (err) {
      console.error('Error deleting module:', err);
    } finally {
      setSavingModules(false);
    }
  };

  const handleToggleModulePublish = async (module: ProjectLabModule) => {
    if (!selectedProject) return;
    const updated = { ...module, published: !module.published };
    await handleSaveModule(updated);
  };

  const handleMoveModule = async (index: number, direction: 'up' | 'down') => {
    if (!selectedProject || !selectedProject.modules) return;
    const modules = [...selectedProject.modules];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= modules.length) return;

    // Swap
    const temp = modules[index];
    modules[index] = modules[targetIdx];
    modules[targetIdx] = temp;

    // Re-assign sequence order numbers
    modules.forEach((m, idx) => {
      m.order = idx + 1;
    });

    try {
      setSavingModules(true);
      const targetProjectId = await ensureLinkedProjectId();
      if (!targetProjectId) return;
      await learningService.saveProjectModules(targetProjectId, modules);
      setSelectedProject((prev) =>
        prev ? { ...prev, id: targetProjectId, modules } : null
      );
      setKits((prev) =>
        prev.map((k) =>
          k.productId === selectedKit?.productId
            ? { ...k, projectId: targetProjectId, labSynced: true, moduleCount: modules.length, modules }
            : k
        )
      );
      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProject.id || p.id === targetProjectId
            ? { ...p, id: targetProjectId, modules }
            : p
        )
      );
    } catch (err) {
      console.error('Error reordering modules:', err);
    } finally {
      setSavingModules(false);
    }
  };

  const handleUpdateSubmissionStatus = async (status: SubmissionStatus) => {
    if (!selectedSubmission) return;
    try {
      setUpdatingSubmission(true);
      const nowIso = new Date().toISOString();
      const adminName = userProfile?.name || currentUser?.email || 'CraftoLearn Academic Review Board';

      let certIdToLink: string | undefined = undefined;

      if (status === 'approved') {
        const associatedProject = projects.find((p) => p.id === selectedSubmission.projectId || p.slug === selectedSubmission.projectSlug);

        // Issue official Certificate with snapshot of student name, project name, project metadata, and unique ID
        const issuedCert = await certificateService.issueCertificate({
          userId: selectedSubmission.userId,
          userEmail: selectedSubmission.userEmail,
          userName: selectedSubmission.userName || 'Student Maker',
          projectId: selectedSubmission.projectId,
          projectTitle: selectedSubmission.projectTitle,
          projectSlug: selectedSubmission.projectSlug,
          projectCategory: associatedProject?.category || 'Robotics & Embedded Systems',
          projectDifficulty: associatedProject?.difficulty || 'Intermediate (Level 2)',
          projectDescription: associatedProject?.shortDescription || associatedProject?.description || '',
          projectSkills: associatedProject?.skills && associatedProject.skills.length > 0
            ? associatedProject.skills
            : ['Circuit Schematics & Soldering', 'Microcontroller Programming', 'Sensor & Actuator Calibration', 'Hardware QA Validation'],
          hoursEstimate: associatedProject?.estimatedBuildTime || '6–10 Hours Hands-on Lab',
          submissionId: selectedSubmission.id,
          approvedBy: adminName,
        });

        certIdToLink = issuedCert.certificateId;
        setActiveCertificateForModal(issuedCert);
      }

      await learningService.updateSubmissionStatus(
        selectedSubmission.id,
        status,
        feedbackText.trim() || undefined,
        {
          reviewedAt: nowIso,
          approvedAt: status === 'approved' ? nowIso : undefined,
          approvedBy: status === 'approved' ? adminName : undefined,
          certificateId: certIdToLink || selectedSubmission.certificateId,
        }
      );

      // Update local submission list
      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === selectedSubmission.id
            ? {
                ...s,
                status,
                feedback: feedbackText.trim(),
                approvedAt: status === 'approved' ? nowIso : s.approvedAt,
                approvedBy: status === 'approved' ? adminName : s.approvedBy,
                certificateId: certIdToLink || s.certificateId,
              }
            : s
        )
      );

      setSelectedSubmission((prev) =>
        prev
          ? {
              ...prev,
              status,
              feedback: feedbackText.trim(),
              approvedAt: status === 'approved' ? nowIso : prev.approvedAt,
              approvedBy: status === 'approved' ? adminName : prev.approvedBy,
              certificateId: certIdToLink || prev.certificateId,
            }
          : null
      );
    } catch (err) {
      console.error('Error updating submission:', err);
      alert('Failed to update submission status and issue certificate.');
    } finally {
      setUpdatingSubmission(false);
    }
  };

  const handleDeleteSubmission = async (submissionId: string, studentName?: string) => {
    if (!confirm(`Are you sure you want to delete submission by ${studentName || 'this student'}? This action cannot be undone.`)) {
      return;
    }
    try {
      setSubmissions((prev) => prev.filter((s) => s.id !== submissionId));
      if (selectedSubmission && selectedSubmission.id === submissionId) {
        setSelectedSubmission(null);
      }
      await learningService.deleteSubmission(submissionId);
    } catch (err) {
      console.error('Error deleting submission:', err);
      alert('Failed to delete submission.');
      loadData();
    }
  };

  const handleOpenCertificateModal = async (submission: ProjectSubmission) => {
    try {
      setLoadingCertificate(true);
      const cert = await certificateService.getProjectCertificate(submission.userId, submission.projectId);
      if (cert) {
        setActiveCertificateForModal(cert);
        setIsCertModalOpen(true);
      } else {
        alert('Certificate not yet generated for this approved submission.');
      }
    } catch (err) {
      console.error('Error loading certificate for admin:', err);
      alert('Could not retrieve certificate details.');
    } finally {
      setLoadingCertificate(false);
    }
  };

  const filteredSubmissions = submissions.filter((s) => {
    const matchesProject = !selectedProjectId || s.projectId === selectedProjectId;
    const matchesStatus = submissionFilter === 'all' || s.status === submissionFilter;
    return matchesProject && matchesStatus;
  });

  const pendingSubmissionsCount = submissions.filter((s) => s.status === 'pending').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-stone-200">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1.5">
            <BookOpen className="w-4 h-4" />
            Digital Lab Management
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight mt-0.5">
            Learn Hub & Curricula Platform
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            className="p-2 border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-50 rounded-xl transition-colors cursor-pointer"
            title="Refresh Learn Hub Data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {onOpenAiAssistant && (
            <button
              type="button"
              onClick={() => {
                const targetName = selectedProject?.title || selectedKit?.title;
                const prompt = targetName
                  ? `Generate/update the V9 5-step Digital Lab curriculum for "${targetName}" (intro, pin_config, code, testing_viva, submission).`
                  : 'Review pending V9 build submissions and help me create or update a 5-step Digital Lab curriculum.';
                onOpenAiAssistant(prompt);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#0D5C23] hover:bg-[#084218] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
            >
              <Bot className="w-4 h-4" />
              <span>Ask AI Agent →</span>
            </button>
          )}
        </div>
      </div>

      {/* Project Selector Bar */}
      <div className="p-4 border border-stone-200 bg-stone-50 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex-1 w-full flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <label className="text-xs font-bold text-stone-900 shrink-0">
            Parent Project Kit:
          </label>
          <select
            value={selectedProjectId}
            onChange={(e) => handleSelectProject(e.target.value)}
            className="w-full sm:w-96 p-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 font-bold focus:outline-hidden focus:ring-2 focus:ring-stone-900"
          >
            {kits.length === 0 ? (
              <option value="">No Project Kits found in catalog</option>
            ) : (
              kits.map((k) => {
                const optionValue = k.projectId || k.productId;
                const statusTag = k.status === 'published' ? 'Published' : 'Draft';
                const skuPrefix = k.sku ? `${k.sku} · ` : '';
                return (
                  <option key={k.productId} value={optionValue}>
                    {skuPrefix}{k.title} [{statusTag}] ({k.moduleCount} modules)
                  </option>
                );
              })
            )}
          </select>
        </div>

        {selectedProject && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(`/learn/${selectedProject.slug}`)}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-200 bg-white hover:bg-stone-100 text-stone-700 text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview in Learn Hub
              <ExternalLink className="w-3 h-3 text-stone-400 ml-0.5" />
            </button>
          </div>
        )}
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap border-b border-stone-200 gap-2">
        <button
          type="button"
          onClick={() => setActiveSubTab('curriculum')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-colors cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'curriculum'
              ? 'border-b-2 border-[#0D5C23] text-[#0D5C23] bg-white font-extrabold'
              : 'text-stone-500 hover:text-stone-900'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Multi-Step Builder (V9)</span>
          <span className="px-2 py-0.5 bg-[#EEF6EC] text-[#0D5C23] rounded-md text-[10px]">
            {selectedProject?.curriculumSteps?.length || 0}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('v9_submissions')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-colors cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'v9_submissions'
              ? 'border-b-2 border-[#0D5C23] text-[#0D5C23] bg-white font-extrabold'
              : 'text-stone-500 hover:text-stone-900'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Build Submissions</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('modules')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-colors cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'modules'
              ? 'border-b-2 border-stone-900 text-stone-900 bg-white font-extrabold'
              : 'text-stone-500 hover:text-stone-900'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Legacy Modules</span>
          <span className="px-2 py-0.5 bg-stone-100 text-stone-700 rounded-md text-[10px]">
            {selectedProject?.modules?.length || 0}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('submissions')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-colors cursor-pointer flex items-center gap-2 ${
            activeSubTab === 'submissions'
              ? 'border-b-2 border-stone-900 text-stone-900 bg-white font-extrabold'
              : 'text-stone-500 hover:text-stone-900'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>Legacy Submissions</span>
          {pendingSubmissionsCount > 0 && (
            <span className="px-2 py-0.5 bg-amber-500 text-white font-black rounded-md text-[10px]">
              {pendingSubmissionsCount} pending
            </span>
          )}
        </button>
      </div>

      {/* V9 SUB-TAB 1: MULTI-STEP CURRICULUM BUILDER */}
      {activeSubTab === 'curriculum' && selectedProject && (
        <AdminCurriculumBuilder
          projectTitle={selectedProject.title}
          initialSteps={selectedProject.curriculumSteps || []}
          saving={savingModules}
          onSave={handleSaveCurriculumSteps}
        />
      )}

      {/* V9 SUB-TAB 2: 5-DAY EXPIRING BUILD SUBMISSIONS QUEUE */}
      {activeSubTab === 'v9_submissions' && (
        <AdminBuildSubmissionsQueue navigate={navigate} />
      )}

      {/* SUB-TAB 1: MODULES LIST */}
      {activeSubTab === 'modules' && selectedProject && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-stone-900">
                Digital Lab Modules for "{selectedProject.title}"
              </h3>
              <p className="text-xs text-stone-500">
                Sequence, edit, and publish the assembly steps, pinout connections, firmware, and viva questions.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingModule(null);
                setIsModuleModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Add Learning Module
            </button>
          </div>

          {selectedProject.modules && selectedProject.modules.length > 0 ? (
            <div className="space-y-2.5">
              {selectedProject.modules.map((mod, idx) => (
                <div
                  key={mod.id || idx}
                  className="p-4 border border-stone-200 bg-white rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:border-stone-300 transition-colors shadow-2xs"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-stone-900 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                      {mod.order || idx + 1}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs font-extrabold text-stone-900 truncate">
                          {mod.title}
                        </h4>
                        <span className="px-2 py-0.5 bg-stone-100 text-stone-600 text-[10px] font-bold rounded-md uppercase">
                          {mod.type}
                        </span>
                        {mod.published ? (
                          <Badge variant="emerald" size="sm">Published</Badge>
                        ) : (
                          <Badge variant="stone" size="sm">Draft / Hidden</Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-stone-500 truncate mt-0.5">
                        {mod.description || mod.content?.substring(0, 100) || 'No description provided'}
                      </p>
                    </div>
                  </div>

                  {/* Actions & Reorder */}
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {/* Move Up/Down */}
                    <div className="flex items-center border border-stone-200 rounded-lg overflow-hidden bg-stone-50">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveModule(idx, 'up')}
                        className="p-1.5 text-stone-600 hover:bg-stone-200 disabled:opacity-30 cursor-pointer"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === (selectedProject.modules?.length || 0) - 1}
                        onClick={() => handleMoveModule(idx, 'down')}
                        className="p-1.5 text-stone-600 hover:bg-stone-200 disabled:opacity-30 cursor-pointer border-l border-stone-200"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Publish toggle */}
                    <button
                      type="button"
                      onClick={() => handleToggleModulePublish(mod)}
                      className={`p-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        mod.published
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'border-stone-200 bg-stone-100 text-stone-600 hover:bg-stone-200'
                      }`}
                      title={mod.published ? 'Click to unpublish' : 'Click to publish'}
                    >
                      {mod.published ? 'Published' : 'Hidden'}
                    </button>

                    {/* Edit */}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingModule(mod);
                        setIsModuleModalOpen(true);
                      }}
                      className="p-2 border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-50 rounded-xl cursor-pointer"
                      title="Edit Module"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>

                    {/* Delete */}
                    <button
                      type="button"
                      onClick={() => handleDeleteModule(mod.id)}
                      className="p-2 border border-stone-200 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer"
                      title="Delete Module"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={BookOpen}
              title="No learning modules configured"
              description="Add your first step-by-step assembly lesson, pinout diagram, or firmware snippet for this kit."
              actionText="Add First Learning Module"
              onAction={() => {
                setEditingModule(null);
                setIsModuleModalOpen(true);
              }}
            />
          )}
        </div>
      )}

      {/* SUB-TAB 2: SUBMISSIONS & CERTIFICATES */}
      {activeSubTab === 'submissions' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-extrabold text-stone-900">
                Student Project Submissions Queue ({filteredSubmissions.length})
              </h3>
              <p className="text-xs text-stone-500">
                Review submitted hardware build photos, videos, and award official CraftoLearn completion certificates.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={submissionFilter}
                onChange={(e) => setSubmissionFilter(e.target.value as any)}
                className="p-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 font-bold"
              >
                <option value="all">All Submissions</option>
                <option value="pending">Pending Review Only</option>
                <option value="approved">Approved & Certified</option>
                <option value="changes_requested">Revision / Changes Requested</option>
              </select>
            </div>
          </div>

          {filteredSubmissions.length > 0 ? (
            <div className="overflow-x-auto border border-stone-200 rounded-2xl bg-white shadow-2xs">
              <table className="w-full text-left text-xs text-stone-600">
                <thead className="bg-stone-50 border-b border-stone-200 text-stone-700 uppercase text-[10px] font-bold">
                  <tr>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Project Kit</th>
                    <th className="py-3 px-4">Submitted Date</th>
                    <th className="py-3 px-4">Evidence & Links</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Review Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredSubmissions.map((sub) => (
                    <tr key={sub.id} className="hover:bg-stone-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <span className="font-extrabold text-stone-900 block text-xs">
                          {sub.userName || 'Student'}
                        </span>
                        <span className="text-stone-400 text-[11px]">{sub.userEmail}</span>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-stone-800">
                        {sub.projectTitle || 'Project Kit'}
                      </td>
                      <td className="py-3.5 px-4 text-stone-500 text-[11px]">
                        {new Date(sub.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-4 text-[11px] text-stone-600">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-stone-100 rounded text-[10px] font-mono">
                            {sub.photoUrls?.length || 0} photos
                          </span>
                          {sub.videoUrl && (
                            <span className="text-indigo-600 font-bold flex items-center gap-0.5">
                              <Video className="w-3 h-3" /> Video
                            </span>
                          )}
                          {sub.codeUrl && (
                            <span className="text-emerald-700 font-bold flex items-center gap-0.5">
                              <Code2 className="w-3 h-3" /> Code
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {sub.status === 'approved' ? (
                          <div className="flex items-center gap-1.5">
                            <Badge variant="emerald" size="sm">Certified</Badge>
                            <button
                              type="button"
                              onClick={() => handleOpenCertificateModal(sub)}
                              className="p-1 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 rounded"
                              title="Preview Certificate"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : sub.status === 'changes_requested' ? (
                          <Badge variant="rose" size="sm">Changes Requested</Badge>
                        ) : (
                          <Badge variant="amber" size="sm">Pending Review</Badge>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {sub.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleOpenCertificateModal(sub)}
                              className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-lg border border-emerald-200 transition-colors cursor-pointer flex items-center gap-1"
                              title="View Official Certificate"
                            >
                              <Award className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Certificate</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSubmission(sub);
                              setFeedbackText(sub.feedback || '');
                            }}
                            className="px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-2xs"
                          >
                            Review & Grade
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSubmission(sub.id, sub.userName || sub.userEmail)}
                            className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Delete Submission"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={Award}
              title="No student build submissions found"
              description="When students complete their project builds and submit photos/videos for certificate review, they will appear here."
            />
          )}
        </div>
      )}

      {/* Module Add/Edit Modal */}
      {isModuleModalOpen && (
        <AdminLearningModuleModal
          isOpen={isModuleModalOpen}
          onClose={() => setIsModuleModalOpen(false)}
          onSave={handleSaveModule}
          moduleToEdit={editingModule}
          defaultOrder={(selectedProject?.modules?.length || 0) + 1}
          projectTitle={selectedProject?.title}
        />
      )}

      {/* Student Submission Review Modal */}
      {selectedSubmission && (
        <Modal
          isOpen={Boolean(selectedSubmission)}
          onClose={() => setSelectedSubmission(null)}
          title={`Review Student Submission: ${selectedSubmission.projectTitle}`}
          size="2xl"
        >
          <div className="space-y-5">
            {/* Student metadata */}
            <div className="p-4 border border-stone-200 bg-stone-50 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                  Student Details
                </span>
                <h4 className="text-sm font-extrabold text-stone-900">
                  {selectedSubmission.userName} ({selectedSubmission.userEmail})
                </h4>
                <p className="text-xs text-stone-500">
                  Submitted on {new Date(selectedSubmission.createdAt).toLocaleString()}
                </p>
              </div>

              <div>
                {selectedSubmission.status === 'approved' ? (
                  <span className="px-3 py-1 bg-emerald-100 text-emerald-800 font-extrabold text-xs rounded-lg border border-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Certificate Issued
                  </span>
                ) : (
                  <span className="px-3 py-1 bg-amber-100 text-amber-900 font-bold text-xs rounded-lg border border-amber-300">
                    Status: {selectedSubmission.status}
                  </span>
                )}
              </div>
            </div>

            {/* Description & Reflection */}
            <div className="p-4 border border-stone-200 bg-white rounded-2xl space-y-2">
              <h5 className="text-xs font-bold text-stone-900">Student Build Reflection:</h5>
              <p className="text-xs text-stone-700 leading-relaxed italic bg-stone-50 p-3 rounded-xl border border-stone-100">
                "{selectedSubmission.reflection || selectedSubmission.description || 'No reflection notes provided.'}"
              </p>
            </div>

            {/* Photos */}
            {selectedSubmission.photoUrls && selectedSubmission.photoUrls.length > 0 && (
              <div className="space-y-2">
                <h5 className="text-xs font-bold text-stone-900">Submitted Build Photos:</h5>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {selectedSubmission.photoUrls.map((url, idx) => (
                    <a
                      key={idx}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block aspect-video rounded-xl overflow-hidden border border-stone-200 bg-stone-100 hover:opacity-90"
                    >
                      <img
                        src={url}
                        alt={`Build photo ${idx + 1}`}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Links */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {selectedSubmission.videoUrl && (
                <a
                  href={selectedSubmission.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 border border-indigo-200 bg-indigo-50/50 rounded-xl flex items-center justify-between text-xs font-bold text-indigo-900 hover:bg-indigo-100 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Video className="w-4 h-4 text-indigo-600" />
                    Watch Video Demo
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-indigo-500" />
                </a>
              )}

              {selectedSubmission.codeUrl && (
                <a
                  href={selectedSubmission.codeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-3 border border-emerald-200 bg-emerald-50/50 rounded-xl flex items-center justify-between text-xs font-bold text-emerald-900 hover:bg-emerald-100 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-emerald-600" />
                    Inspect Firmware Code
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-emerald-500" />
                </a>
              )}
            </div>

            {/* Feedback input */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-stone-900">
                Instructor Feedback & Comments
              </label>
              <textarea
                rows={3}
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Write personalized feedback for the student (e.g. Excellent solder joints and clean cable routing!)..."
                className="w-full p-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
              />
            </div>

            {/* Review actions */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-stone-200">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedSubmission(null)}
                  className="text-xs font-bold text-stone-500 hover:text-stone-800"
                >
                  Close
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteSubmission(selectedSubmission.id, selectedSubmission.userName || selectedSubmission.userEmail)}
                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl border border-rose-200 transition-colors flex items-center gap-1 cursor-pointer"
                  title="Permanently Delete Submission"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>

                {selectedSubmission.status === 'approved' && (
                  <button
                    type="button"
                    onClick={() => handleOpenCertificateModal(selectedSubmission)}
                    className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold rounded-xl border border-emerald-200 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Award className="w-4 h-4 text-emerald-600" />
                    <span>View Issued Certificate</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={updatingSubmission}
                  onClick={() => handleUpdateSubmissionStatus('changes_requested')}
                  className="flex-1 sm:flex-initial px-4 py-2.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Request Changes
                </button>

                <button
                  type="button"
                  disabled={updatingSubmission}
                  onClick={() => handleUpdateSubmissionStatus('approved')}
                  className="flex-1 sm:flex-initial px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs"
                >
                  <Award className="w-4 h-4 text-amber-300" />
                  <span>
                    {selectedSubmission.status === 'approved'
                      ? 'Re-issue / Refresh Certificate'
                      : 'Approve & Issue Certificate'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Admin Certificate Preview Modal */}
      {isCertModalOpen && activeCertificateForModal && (
        <CertificateModal
          isOpen={isCertModalOpen}
          onClose={() => setIsCertModalOpen(false)}
          certificate={activeCertificateForModal}
          navigate={navigate}
        />
      )}
    </div>
  );
};
