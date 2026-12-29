import React, { useState, useEffect } from 'react';
import { Project, Product } from '../../types';
import { productService, AdminCatalogKit } from '../../services/productService';
import { projectService } from '../../services/projectService';
import { AdminProjectKitModal } from './AdminProjectKitModal';
import { Badge } from '../common/Badge';
import { EmptyState } from '../common/EmptyState';
import { Modal } from '../common/Modal';
import { ConfirmModal } from '../common/ConfirmModal';
import {
  Boxes,
  Plus,
  Search,
  Edit2,
  Trash2,
  ExternalLink,
  RefreshCw,
  QrCode,
  Bot,
  BookOpen,
  IndianRupee,
  Cpu,
  Package,
  Layers,
  ArrowRight,
} from 'lucide-react';

interface AdminProjectsViewProps {
  products: Product[];
  navigate: (path: string) => void;
  onOpenLearnHub?: (projectId: string) => void;
  onOpenAiAssistant?: (seedPrompt?: string) => void;
  onCatalogChanged?: () => void;
}

export const AdminProjectsView: React.FC<AdminProjectsViewProps> = ({
  products: _products,
  navigate,
  onOpenLearnHub,
  onOpenAiAssistant,
  onCatalogChanged,
}) => {
  const [kits, setKits] = useState<AdminCatalogKit[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'archived'>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [qrProject, setQrProject] = useState<AdminCatalogKit | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<{
    id: string;
    productId?: string;
    projectId?: string | null;
    title: string;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteFeedback, setDeleteFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadKits = async () => {
    try {
      setLoading(true);
      const data = await productService.getAdminCatalogKits();
      setKits(data);
    } catch (err) {
      console.error('Error loading unified project kits:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadKits();
  }, []);

  const handleSyncAllKits = async () => {
    try {
      setSyncing(true);
      setSyncMessage(null);
      const res = await productService.syncKits();
      setSyncMessage(
        `Synced ${res.synced} Project Kit(s) to Digital Labs${res.errors.length ? ` (${res.errors.length} error(s))` : ''}.`
      );
      await loadKits();
      onCatalogChanged?.();
    } catch (err: any) {
      setSyncMessage(err?.message || 'Failed to sync kits to Digital Labs.');
    } finally {
      setSyncing(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!projectToDelete) return;
    const { id, productId, projectId, title } = projectToDelete;
    try {
      setDeletingId(id);
      setDeleteFeedback(null);
      if (productId) {
        await productService.deleteProduct(productId);
      } else if (projectId) {
        await projectService.deleteProject(projectId);
      } else {
        await productService.deleteProduct(id);
      }
      projectService.invalidateCache();
      productService.invalidateCache();
      setKits((prev) =>
        prev.filter((k) => k.productId !== id && (!projectId || k.projectId !== projectId))
      );
      setProjectToDelete(null);
      setDeleteFeedback({
        tone: 'success',
        message: `Deleted "${title}" from catalog, Digital Lab, and web/app storefront.`,
      });
      await loadKits();
      onCatalogChanged?.();
    } catch (err: any) {
      console.error('Error deleting project kit:', err);
      const msg = err?.message || 'Failed to delete project kit from database.';
      setProjectToDelete(null);
      setDeleteFeedback({
        tone: 'error',
        message: `Could not delete "${title}": ${msg}`,
      });
    } finally {
      setDeletingId(null);
    }
  };

  const toEditableProject = (kit: AdminCatalogKit): Project => {
    const baseProj = (kit.project || {}) as Partial<Project>;
    return {
      ...baseProj,
      id: kit.projectId || kit.productId,
      productId: kit.productId,
      title: kit.title,
      slug: kit.slug || kit.linkedProjectSlug,
      shortDescription: kit.shortDescription,
      description: kit.description,
      coverImage: kit.coverImage,
      thumbnail: kit.coverImage,
      category: kit.category,
      difficulty: (kit.difficulty as any) || 'Beginner',
      status: (kit.status as any) || 'draft',
      price: kit.price,
      compareAtPrice: kit.compareAtPrice,
      stock: kit.stock,
      sku: kit.sku,
      targetAge: kit.targetAge,
      estimatedBuildTime: kit.estimatedBuildTime,
      gallery: Array.isArray(baseProj.gallery) ? baseProj.gallery : kit.coverImage ? [kit.coverImage] : [],
      kitContents: Array.isArray(baseProj.kitContents) ? baseProj.kitContents : [],
      specifications: Array.isArray(baseProj.specifications) ? baseProj.specifications : [],
      learningObjectives: Array.isArray(baseProj.learningObjectives) ? baseProj.learningObjectives : [],
      safetyNotes: baseProj.safetyNotes || '',
      modules: Array.isArray(kit.modules) ? kit.modules : [],
      createdAt: baseProj.createdAt || new Date().toISOString(),
      updatedAt: baseProj.updatedAt || new Date().toISOString(),
    } as Project;
  };

  const filteredProjects = kits.filter((p) => {
    const matchesSearch =
      !searchQuery.trim() ||
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.slug.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.sku && p.sku.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const unsyncedCount = kits.filter((k) => !k.labSynced).length;

  return (
    <div className="space-y-6">
      {deleteFeedback && (
        <div
          role="alert"
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${
            deleteFeedback.tone === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{deleteFeedback.message}</span>
          <button
            type="button"
            onClick={() => setDeleteFeedback(null)}
            className="text-[11px] font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-stone-200/90 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="px-2.5 py-0.5 bg-orange-100 text-orange-800 text-[11px] font-bold rounded-md">
              Full Kit Engineering
            </span>
            <span className="text-xs text-stone-500 font-mono">
              {kits.length} project kits (Single Source of Truth)
            </span>
            {unsyncedCount > 0 && (
              <span className="px-2 py-0.5 bg-amber-100 text-amber-900 text-[10px] font-bold rounded-md">
                {unsyncedCount} need lab sync
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            Project Kits (Full Hardware Bundles)
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Every product marked as Project Kit appears here automatically with its linked Digital Lab status.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadKits}
            className="p-2.5 bg-stone-50 hover:bg-stone-100 text-stone-600 rounded-xl border border-stone-200/80 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            disabled={syncing}
            onClick={handleSyncAllKits}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#DBEAFE] hover:bg-[#d2eccd] text-[#2563EB] border border-[#2563EB]/20 text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Sync Kits → Labs'}</span>
          </button>

          {onOpenAiAssistant && (
            <button
              type="button"
              onClick={() =>
                onOpenAiAssistant(
                  'Draft a new Project Kit with a complete V9 5-step Digital Lab (intro, pin_config, code, testing_viva, submission).'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#EFF6FF] hover:bg-[#dcefd8] text-[#2563EB] border border-[#2563EB]/25 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <Bot className="w-4 h-4" />
              <span>Ask AI Agent →</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingProject(null);
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4 text-orange-400" />
            <span>New Project Kit</span>
          </button>
        </div>
      </div>

      {syncMessage && (
        <div className="px-4 py-3 rounded-xl border border-[#2563EB]/20 bg-[#EFF6FF] text-xs font-bold text-[#2563EB]">
          {syncMessage}
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 border border-stone-200/90 rounded-2xl shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search kits by title, SKU, slug..."
            className="w-full pl-9.5 pr-4 py-2 text-xs border border-stone-200 bg-stone-50 rounded-xl text-stone-900 placeholder:text-stone-400 focus:outline-hidden focus:ring-2 focus:ring-stone-900 focus:bg-white"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="w-full sm:w-auto px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-700 font-medium focus:outline-hidden cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published in Store</option>
            <option value="draft">Drafts</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      {/* Projects Table */}
      {loading ? (
        <div className="space-y-3 skeleton-shimmer">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-white border border-stone-200 rounded-2xl" />
          ))}
        </div>
      ) : filteredProjects.length > 0 ? (
        <div className="overflow-x-auto border border-stone-200/90 rounded-2xl bg-white shadow-xs">
          <table className="w-full text-left text-xs text-stone-600">
            <thead className="bg-stone-50 border-b border-stone-200/80 text-stone-500 uppercase text-[10px] font-bold tracking-wider">
              <tr>
                <th className="py-3.5 px-4">Kit Details</th>
                <th className="py-3.5 px-4">SKU / URL</th>
                <th className="py-3.5 px-4">Retail Price</th>
                <th className="py-3.5 px-4">Stock</th>
                <th className="py-3.5 px-4">Box Contents & Lab</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredProjects.map((p) => {
                const contentsCount = p.kitContentsCount || 0;
                const modulesCount = p.moduleCount || 0;
                return (
                  <tr key={p.productId} className="hover:bg-stone-50/70 transition-colors">
                    {/* Kit Details */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl overflow-hidden bg-stone-50 border border-stone-200 shrink-0 shadow-2xs">
                          <img
                            src={
                              p.coverImage ||
                              'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&auto=format&fit=crop&q=80'
                            }
                            alt={p.title}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase text-orange-600 block">
                            {p.category || 'Robotics'}
                          </span>
                          <span className="font-extrabold text-stone-900 text-xs sm:text-sm block truncate max-w-xs">
                            {p.title}
                          </span>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-[11px] text-stone-500 font-medium">
                              {p.difficulty} • {p.targetAge || 'All Ages'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* SKU / Slug */}
                    <td className="py-3.5 px-4 font-mono text-stone-600 text-[11px]">
                      <div className="font-bold">{p.sku || 'NO-SKU'}</div>
                      <div className="text-stone-400 text-[10px]">/{p.slug}</div>
                    </td>

                    {/* Price */}
                    <td className="py-3.5 px-4">
                      <span className="font-extrabold text-stone-900 font-mono text-sm">
                        ₹{p.price?.toLocaleString('en-IN') ?? '1,999'}
                      </span>
                      {p.compareAtPrice && p.compareAtPrice > (p.price || 0) && (
                        <span className="text-stone-400 line-through text-[11px] font-mono block">
                          ₹{p.compareAtPrice.toLocaleString('en-IN')}
                        </span>
                      )}
                    </td>

                    {/* Stock */}
                    <td className="py-3.5 px-4">
                      {(p.stock ?? 10) > 5 ? (
                        <span className="font-bold text-stone-800 font-mono">
                          {p.stock ?? 10} units
                        </span>
                      ) : (p.stock ?? 10) > 0 ? (
                        <span className="font-bold text-amber-700 font-mono">
                          {p.stock} units (Low)
                        </span>
                      ) : (
                        <span className="font-bold text-rose-600">Out of Stock</span>
                      )}
                    </td>

                    {/* Box Contents & Lab */}
                    <td className="py-3.5 px-4 text-[11px]">
                      <div className="font-bold text-stone-800">
                        {contentsCount} physical parts
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        {p.labSynced && modulesCount > 0 ? (
                          <span className="px-2 py-0.5 rounded bg-[#DBEAFE] text-[#2563EB] text-[10px] font-bold">
                            Lab Synced · {modulesCount} mod
                          </span>
                        ) : p.labSynced ? (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                            Needs Curriculum
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold">
                            Not Synced
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      {p.status === 'published' ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                          Published
                        </span>
                      ) : p.status === 'draft' ? (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-100 text-amber-900">
                          Draft
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-stone-100 text-stone-600">
                          Archived
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {onOpenLearnHub && (
                          <button
                            type="button"
                            onClick={() => onOpenLearnHub(p.projectId || p.productId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] text-[#2563EB] hover:bg-[#d8ecd3] text-[11px] font-bold transition-colors cursor-pointer"
                            title="Manage Digital Lab Guide in Learn Hub"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span className="hidden xl:inline">Manage Curriculum</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setQrProject(p)}
                          className="p-2 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
                          title="Generate QR code for physical box"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/product/${p.slug}`)}
                          className="p-2 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
                          title="View in Storefront"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProject(toEditableProject(p));
                            setIsModalOpen(true);
                          }}
                          className="p-2 rounded-lg text-stone-600 hover:text-orange-600 hover:bg-orange-50 transition-colors cursor-pointer"
                          title="Edit Kit"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setProjectToDelete({
                              id: p.productId || p.projectId || p.id,
                              productId: p.productId,
                              projectId: p.projectId,
                              title: p.title,
                            })
                          }
                          className="p-2 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Delete Kit"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : kits.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No project kits found in catalog"
          description="Create your first physical STEM project kit (product_type='kit') with hardware specifications, bill of materials, and price."
          actionText="Create Project Kit"
          onAction={() => {
            setEditingProject(null);
            setIsModalOpen(true);
          }}
        />
      ) : (
        <EmptyState
          icon={Search}
          title="No matching project kits"
          description="No kits match your search or filter."
          actionText="Reset Filter"
          onAction={() => {
            setSearchQuery('');
            setStatusFilter('all');
          }}
        />
      )}

      {/* Project Kit Edit / Create Modal */}
      {isModalOpen && (
        <AdminProjectKitModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSaved={() => {
            void loadKits();
            onCatalogChanged?.();
          }}
          projectToEdit={editingProject}
          onOpenLearnHub={onOpenLearnHub}
        />
      )}

      {/* Box QR Code Inspection Modal */}
      {qrProject && (
        <Modal
          isOpen={Boolean(qrProject)}
          onClose={() => setQrProject(null)}
          title={`Physical Kit Box QR: ${qrProject.title}`}
          maxWidth="max-w-md"
        >
          <div className="space-y-6 text-center">
            <div className="p-6 border border-stone-200 bg-white inline-block rounded-2xl shadow-sm">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(
                  `${window.location.origin}/learn/${qrProject.slug}`
                )}`}
                alt="Kit Box QR Code"
                className="w-48 h-48 mx-auto"
                referrerPolicy="no-referrer"
              />
            </div>

            <div className="space-y-1 text-xs">
              <p className="font-bold text-stone-900 font-mono">
                {window.location.origin}/learn/{qrProject.slug}
              </p>
              <p className="text-stone-500">
                Print this QR sticker onto the physical kit box packaging. Scanning it instantly opens the step-by-step assembly lab guide.
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setQrProject(null);
                  if (onOpenLearnHub) onOpenLearnHub(qrProject.projectId || qrProject.productId);
                }}
                className="flex-1 py-2.5 border border-stone-200 text-stone-700 hover:bg-stone-50 text-xs font-bold rounded-xl cursor-pointer"
              >
                Edit Lab Guide
              </button>
              <button
                type="button"
                onClick={() => setQrProject(null)}
                className="flex-1 py-2.5 bg-stone-900 text-white hover:bg-stone-800 text-xs font-bold rounded-xl cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Confirm Project Kit Delete Modal */}
      <ConfirmModal
        isOpen={Boolean(projectToDelete)}
        onClose={() => setProjectToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Project Kit"
        message={`Are you sure you want to permanently delete "${projectToDelete?.title || 'this kit'}"? All linked student lab records and BOM associations will be affected.`}
        confirmText="Delete Project Kit"
        variant="danger"
        loading={Boolean(deletingId)}
      />
    </div>
  );
};
