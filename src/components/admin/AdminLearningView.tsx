import React, { useState, useEffect } from 'react';
import { productService, AdminCatalogKit } from '../../services/productService';
import { learningService } from '../../services/learningService';
import { GuideStep } from '../../utils/guideSteps';
import { AdminGuideEditor } from './AdminGuideEditor';
import { AdminBuildSubmissionsQueue } from './AdminBuildSubmissionsQueue';
import {
  BookOpen,
  ExternalLink,
  RefreshCw,
  Eye,
  Bot,
  ShieldCheck,
} from 'lucide-react';

interface AdminLearningViewProps {
  initialProjectId?: string;
  initialSubTab?: 'editor' | 'submissions';
  navigate: (path: string) => void;
  onOpenAiAssistant?: (seedPrompt?: string) => void;
}

export const AdminLearningView: React.FC<AdminLearningViewProps> = ({
  initialProjectId,
  initialSubTab = 'editor',
  navigate,
  onOpenAiAssistant,
}) => {
  const [kits, setKits] = useState<AdminCatalogKit[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjectId || '');
  const [activeSubTab, setActiveSubTab] = useState<'editor' | 'submissions'>(initialSubTab);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  const loadData = async (preferredId?: string) => {
    try {
      setLoading(true);
      setError(null);
      const allKits = await productService.getAdminCatalogKits();
      setKits(allKits);

      if (allKits.length > 0) {
        const target = preferredId || selectedProjectId || initialProjectId || '';
        const found = target
          ? allKits.find(
              (k) => k.projectId === target || k.productId === target || k.slug === target
            ) || allKits[0]
          : allKits[0];
        setSelectedProjectId(found.projectId || found.productId);
      } else {
        setSelectedProjectId('');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load project kits.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData(initialProjectId);
  }, [initialProjectId]);

  const selectedKit =
    kits.find(
      (k) =>
        k.projectId === selectedProjectId ||
        k.productId === selectedProjectId ||
        k.slug === selectedProjectId
    ) || null;

  const ensureLinkedProjectId = async (): Promise<string> => {
    if (!selectedKit) throw new Error('No Project Kit selected.');
    if (selectedKit.projectId && selectedKit.labSynced) {
      return selectedKit.projectId;
    }
    const ensured = await productService.ensureKitProject(selectedKit.productId);
    setKits((prev) =>
      prev.map((k) =>
        k.productId === selectedKit.productId
          ? { ...k, projectId: ensured.projectId, labSynced: true, linkedProjectSlug: ensured.slug }
          : k
      )
    );
    setSelectedProjectId(ensured.projectId);
    return ensured.projectId;
  };

  const handleSaveGuideSteps = async (nextSteps: GuideStep[]) => {
    if (!selectedKit) return;
    setSaving(true);
    try {
      const targetProjectId = await ensureLinkedProjectId();
      await learningService.saveProjectGuideSteps(targetProjectId, nextSteps);
      setKits((prev) =>
        prev.map((k) =>
          k.productId === selectedKit.productId
            ? {
                ...k,
                projectId: targetProjectId,
                labSynced: true,
                labEnabled: true,
                project: { ...(k.project || {}), guideSteps: nextSteps },
              }
            : k
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const kitContents =
    selectedKit?.product?.data?.kitContents ||
    selectedKit?.product?.kitContents ||
    selectedKit?.product?.data?.inTheBox ||
    selectedKit?.product?.inTheBox ||
    [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EAECEB]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#111613] tracking-tight">
            Learn &amp; Verifications
          </h1>
          <p className="text-xs text-[#647068]">
            Edit each kit&apos;s 5-step guide and verify student build photos to issue certificates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="h-9 w-9 border border-[#EAECEB] text-[#647068] hover:text-[#111613] hover:bg-[#F5F6F5] rounded-xl flex items-center justify-center cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {onOpenAiAssistant && (
            <button
              type="button"
              onClick={() => {
                const targetName = selectedKit?.title;
                const prompt = targetName
                  ? `Draft or improve the 5-step Project Guide for "${targetName}" (Intro, Component Checklist, Code, Diagram, Submit).`
                  : 'Help me draft a clean 5-step Project Guide or review pending build photo submissions.';
                onOpenAiAssistant(prompt);
              }}
              className="h-9 px-3.5 bg-[#0B5D2A] hover:bg-[#084218] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>AI Helper</span>
            </button>
          )}
        </div>
      </div>

      {/* 2 Clean Sub-Tabs */}
      <div className="bg-white border border-[#EAECEB] rounded-xl p-1 inline-flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => setActiveSubTab('editor')}
          className={`h-9 px-4 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            activeSubTab === 'editor'
              ? 'bg-[#0B5D2A] text-white'
              : 'text-[#647068] hover:text-[#111613] hover:bg-[#F5F6F5]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>5-Step Guide Editor</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('submissions')}
          className={`h-9 px-4 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            activeSubTab === 'submissions'
              ? 'bg-[#0B5D2A] text-white'
              : 'text-[#647068] hover:text-[#111613] hover:bg-[#F5F6F5]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Submissions Verification</span>
        </button>
      </div>

      {activeSubTab === 'editor' && (
        <div className="space-y-4">
          {/* Kit Selector */}
          <div className="p-3.5 border border-[#EAECEB] bg-white rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
              <label className="text-xs font-bold text-[#111613] shrink-0">Project Kit:</label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full sm:w-96 h-9 px-3 text-xs border border-[#EAECEB] rounded-xl bg-[#F5F6F5] text-[#111613] font-bold"
              >
                {kits.length === 0 ? (
                  <option value="">No Project Kits found</option>
                ) : (
                  kits.map((k) => {
                    const optionValue = k.projectId || k.productId;
                    const skuPrefix = k.sku ? `${k.sku} · ` : '';
                    return (
                      <option key={k.productId} value={optionValue}>
                        {skuPrefix}{k.title} ({k.status === 'published' ? 'Published' : 'Draft'})
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            {selectedKit && (
              <button
                type="button"
                onClick={() => navigate(`/learn/${selectedKit.linkedProjectSlug || selectedKit.slug}`)}
                className="h-9 px-3.5 border border-[#EAECEB] bg-white hover:bg-[#F5F6F5] text-[#111613] text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer self-start md:self-auto"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Preview Guide</span>
                <ExternalLink className="w-3 h-3 text-[#647068]" />
              </button>
            )}
          </div>

          {error && (
            <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-2">
              <p className="text-xs font-bold text-rose-800">{error}</p>
              <button
                type="button"
                onClick={() => void loadData()}
                className="h-9 px-4 rounded-xl bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {!error && !loading && selectedKit && (
            <AdminGuideEditor
              projectTitle={selectedKit.title}
              projectData={{
                title: selectedKit.title,
                slug: selectedKit.linkedProjectSlug || selectedKit.slug,
                difficulty: selectedKit.difficulty,
                estimatedBuildTime: selectedKit.estimatedBuildTime,
                shortDescription: selectedKit.shortDescription,
                description: selectedKit.description,
                coverImage: selectedKit.coverImage,
                ...(selectedKit.project || {}),
              }}
              kitContents={Array.isArray(kitContents) ? kitContents : []}
              saving={saving}
              onSave={handleSaveGuideSteps}
            />
          )}

          {!error && !loading && !selectedKit && (
            <div className="p-10 rounded-2xl border border-[#EAECEB] bg-white text-center space-y-1">
              <p className="text-sm font-extrabold text-[#111613]">No Project Kits yet</p>
              <p className="text-xs text-[#647068]">
                Create a Project Kit in Catalog first to edit its 5-step guide.
              </p>
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'submissions' && (
        <AdminBuildSubmissionsQueue navigate={navigate} />
      )}
    </div>
  );
};
