import React, { useState, useEffect } from 'react';
import { Category } from '../../types';
import { categoryService } from '../../services/categoryService';
import { storageService } from '../../services/storageService';
import { Modal } from '../common/Modal';
import { ConfirmModal } from '../common/ConfirmModal';
import { EmptyState } from '../common/EmptyState';
import {
  Layers,
  Plus,
  Edit2,
  Trash2,
  RefreshCw,
  AlertCircle,
  Upload,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react';

export const AdminCategoriesView: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [order, setOrder] = useState(0);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<{ id: string; name: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadCategories = async () => {
    try {
      setLoading(true);
      const data = await categoryService.getCategories();
      setCategories(data);
    } catch (err) {
      console.error('Error loading categories:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const openModalForNew = () => {
    setEditingCategory(null);
    setName('');
    setSlug('');
    setDescription('');
    setImageUrl('');
    setOrder(categories.length + 1);
    setError(null);
    setIsModalOpen(true);
  };

  const openModalForEdit = (cat: Category) => {
    setEditingCategory(cat);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description || '');
    setImageUrl(cat.imageUrl || '');
    setOrder(cat.order || 0);
    setError(null);
    setIsModalOpen(true);
  };

  const generateSlug = (text: string) => {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  };

  const handleNameChange = (val: string) => {
    setName(val);
    if (!editingCategory) {
      setSlug(generateSlug(val));
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingImage(true);
      const url = await storageService.uploadImage(file, 'categories');
      setImageUrl(url);
    } catch (err: any) {
      console.error('Failed to upload category image:', err);
      alert(err.message || 'Failed to upload category image.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !slug.trim()) {
      setError('Category name and slug are required.');
      return;
    }

    try {
      setSaving(true);
      if (editingCategory) {
        await categoryService.updateCategory(editingCategory.id, {
          name: name.trim(),
          slug: slug.trim(),
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          order: Number(order) || 0,
        });
      } else {
        await categoryService.createCategory({
          name: name.trim(),
          slug: slug.trim(),
          description: description.trim(),
          imageUrl: imageUrl.trim(),
          order: Number(order) || 0,
        });
      }

      setIsModalOpen(false);
      await loadCategories();
    } catch (err: any) {
      console.error('Error saving category:', err);
      setError(err.message || 'Failed to save category.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!categoryToDelete) return;
    const { id } = categoryToDelete;
    try {
      setDeletingId(id);
      await categoryService.deleteCategory(id);
      setCategoryToDelete(null);
      await loadCategories();
    } catch (err) {
      console.error('Error deleting category:', err);
      await loadCategories();
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white border border-stone-200/90 rounded-2xl shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 bg-stone-100 text-stone-800 text-[11px] font-bold rounded-md font-mono">
              Taxonomy & Tags
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            Store Categories
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Organize robotics kits, AI sensors, IoT controllers, and project tracks into clean storefront categories.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadCategories}
            className="p-2.5 bg-stone-50 hover:bg-stone-100 text-stone-600 rounded-xl border border-stone-200/80 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={openModalForNew}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4 text-orange-400" />
            <span>Add Category</span>
          </button>
        </div>
      </div>

      {/* Category Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 skeleton-shimmer">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-stone-100 border border-stone-200" />
          ))}
        </div>
      ) : categories.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="p-5 bg-white border border-stone-200/90 rounded-2xl flex flex-col justify-between gap-4 shadow-2xs hover:shadow-md transition-all group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center border border-orange-200/80 shrink-0">
                    {cat.imageUrl ? (
                      <img
                        src={cat.imageUrl}
                        alt={cat.name}
                        className="w-full h-full object-cover rounded-xl"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <Layers className="w-5 h-5" />
                    )}
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-stone-100 text-stone-600 rounded-md">
                    Order: #{cat.order || 0}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-stone-900">{cat.name}</h3>
                  <span className="text-[11px] font-mono text-stone-400">/{cat.slug}</span>
                  {cat.description && (
                    <p className="text-xs text-stone-500 mt-1 line-clamp-2">
                      {cat.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => openModalForEdit(cat)}
                  className="p-2 rounded-xl text-stone-600 hover:text-orange-600 hover:bg-orange-50 cursor-pointer transition-colors"
                  title="Edit Category"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryToDelete({ id: cat.id, name: cat.name })}
                  className="p-2 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                  title="Delete Category"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Layers}
          title="No categories created"
          description="Create categories to organize your hardware kits and projects on the storefront."
          actionText="Add First Category"
          onAction={openModalForNew}
        />
      )}

      {/* Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingCategory ? 'Edit Category' : 'Add New Category'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">
              Category Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g. Robotics & AI"
              className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900 font-bold focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">Slug URL *</label>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="e.g. robotics-ai"
              className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 font-mono text-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of hardware kits in this category..."
              className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
            />
          </div>

          {/* Category Image Upload */}
          <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-2xl space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-stone-900">
                Icon / Thumbnail Image
              </label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl cursor-pointer shadow-2xs transition-colors">
                {uploadingImage ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-orange-400" />
                )}
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  disabled={uploadingImage}
                  className="hidden"
                />
              </label>
            </div>

            <input
              type="text"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://... or upload image above"
              className="w-full px-3.5 py-2 text-xs border border-stone-200 bg-white rounded-xl text-stone-900 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">Display Order</label>
            <input
              type="number"
              value={order}
              onChange={(e) => setOrder(Number(e.target.value))}
              className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2.5 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingImage}
              className="px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-stone-900 hover:bg-stone-800 disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {saving ? 'Saving...' : editingCategory ? 'Save Changes' : 'Create Category'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Category Delete Modal */}
      <ConfirmModal
        isOpen={Boolean(categoryToDelete)}
        onClose={() => setCategoryToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Category"
        message={`Are you sure you want to permanently delete category "${categoryToDelete?.name || 'this category'}"? Any products assigned to this category will become unassigned.`}
        confirmText="Delete Category"
        variant="danger"
        loading={Boolean(deletingId)}
      />
    </div>
  );
};
