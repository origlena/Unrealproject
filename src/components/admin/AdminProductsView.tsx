import React, { useState, useEffect } from 'react';
import { Product, Category, Project } from '../../types';
import { productService } from '../../services/productService';
import { projectService } from '../../services/projectService';
import { AdminProductModal } from './AdminProductModal';
import { ConfirmModal } from '../common/ConfirmModal';
import { Badge } from '../common/Badge';
import { EmptyState } from '../common/EmptyState';
import { computeCatalogDataWarnings } from '../../utils/v76Guardrails';
import {
  Package,
  Plus,
  Search,
  Edit2,
  Trash2,
  ExternalLink,
  RefreshCw,
  SlidersHorizontal,
  CheckCircle2,
  AlertTriangle,
  Layers,
  ArrowUpDown,
  Sparkles,
} from 'lucide-react';

interface AdminProductsViewProps {
  categories: Category[];
  projects: Project[];
  navigate: (path: string) => void;
  onCatalogChanged?: () => void;
  onAskAiAgent?: (seedPrompt?: string) => void;
}

export const AdminProductsView: React.FC<AdminProductsViewProps> = ({
  categories,
  projects,
  navigate,
  onCatalogChanged,
  onAskAiAgent,
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'kit' | 'part'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productToDelete, setProductToDelete] = useState<{ id: string; name: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteFeedback, setDeleteFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadProducts = async () => {
    try {
      setLoading(true);
      const data = await productService.getAllProducts();
      setProducts(data);
    } catch (err) {
      console.error('Error loading admin products:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const handleConfirmDelete = async () => {
    if (!productToDelete) return;
    const { id, name } = productToDelete;
    try {
      setDeletingId(id);
      setDeleteFeedback(null);
      await productService.deleteProduct(id);
      projectService.invalidateCache();
      productService.invalidateCache();
      setProducts((prev) => prev.filter((p) => p.id !== id));
      setProductToDelete(null);
      setDeleteFeedback({
        tone: 'success',
        message: `Deleted "${name}" from the catalog.`,
      });
      await loadProducts();
      onCatalogChanged?.();
    } catch (err: any) {
      console.error('Error deleting product:', err);
      const msg = err?.message || 'Failed to delete item from database.';
      setProductToDelete(null);
      setDeleteFeedback({
        tone: 'error',
        message: `Could not delete "${name}": ${msg}`,
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleQuickStockUpdate = async (id: string, newStock: number) => {
    if (newStock < 0) return;
    try {
      await productService.updateStock(id, newStock);
      setProducts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, stock: newStock } : p))
      );
      onCatalogChanged?.();
    } catch (err) {
      console.error('Error updating stock:', err);
    }
  };

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      !searchQuery.trim() ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.slug.toLowerCase().includes(searchQuery.toLowerCase());

    const resolvedType =
      p.productType === 'kit' || p.product_type === 'kit' || Boolean(p.linkedProjectSlug?.trim())
        ? 'kit'
        : 'part';
    const matchesStatus = statusFilter === 'all' || p.status === statusFilter;
    const matchesType = typeFilter === 'all' || resolvedType === typeFilter;
    const matchesCategory = selectedCategory === 'all' || p.categoryId === selectedCategory;

    return matchesSearch && matchesStatus && matchesType && matchesCategory;
  });

  const kitCount = products.filter(
    (p) => p.productType === 'kit' || p.product_type === 'kit' || Boolean(p.linkedProjectSlug?.trim())
  ).length;
  const partCount = Math.max(0, products.length - kitCount);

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
            <span className="px-2.5 py-0.5 bg-blue-100 text-blue-800 text-[11px] font-bold rounded-md">
              Unified Catalog
            </span>
            <span className="text-xs text-stone-500 font-mono">
              {products.length} items · {kitCount} Project Kits · {partCount} Spare Parts
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
            Shop Catalog & Hardware Parts
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Manage individual items, starter kits, microcontrollers, and replacement hardware.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadProducts}
            className="p-2.5 bg-stone-50 hover:bg-stone-100 text-stone-600 rounded-xl border border-stone-200/80 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {onAskAiAgent && (
            <button
              type="button"
              onClick={() =>
                onAskAiAgent(
                  'Draft a new Project Kit with a V9 5-step Digital Lab curriculum (or audit my existing catalog).'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#EFF6FF] hover:bg-[#dcefd8] text-[#2563EB] border border-[#2563EB]/25 text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI Agent →</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold bg-stone-900 hover:bg-stone-800 text-white rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 text-orange-400" />
            <span>Add New Item</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 border border-stone-200/90 rounded-2xl shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, SKU, slug..."
            className="w-full pl-9.5 pr-4 py-2 text-xs border border-stone-200 rounded-xl bg-stone-50 text-stone-900 placeholder:text-stone-400 focus:outline-hidden focus:ring-2 focus:ring-stone-900 focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | 'kit' | 'part')}
            aria-label="Filter by store section"
            className="px-3 py-2 text-xs font-semibold border border-stone-200 rounded-xl bg-white text-stone-900 cursor-pointer"
          >
            <option value="all">All Sections</option>
            <option value="kit">Project Kits</option>
            <option value="part">Spare Parts</option>
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-700 font-medium focus:outline-hidden cursor-pointer"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-700 font-medium focus:outline-hidden cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Drafts</option>
          </select>
        </div>
      </div>

      {/* Table of Products */}
      {loading ? (
        <div className="space-y-3 skeleton-shimmer">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 bg-white border border-stone-200 rounded-xl" />
          ))}
        </div>
      ) : filteredProducts.length > 0 ? (
        <div className="overflow-x-auto border border-stone-200/90 rounded-2xl bg-white shadow-xs">
          <table className="w-full text-left text-xs text-stone-600">
            <thead className="bg-stone-50 border-b border-stone-200/80 text-stone-500 uppercase text-[10px] font-bold tracking-wider">
              <tr>
                <th className="py-3.5 px-4">Item Details</th>
                <th className="py-3.5 px-4">Category & Difficulty</th>
                <th className="py-3.5 px-4">Price</th>
                <th className="py-3.5 px-4">Stock Level</th>
                <th className="py-3.5 px-4">Visibility</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredProducts.map((p) => {
                const isLowStock = p.stock <= (p.lowStockThreshold || 5);
                return (
                  <tr key={p.id} className="hover:bg-stone-50/70 transition-colors">
                    {/* Item info */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl border border-stone-200/80 bg-stone-50 overflow-hidden shrink-0 shadow-2xs">
                          {p.thumbnail ? (
                            <img
                              src={p.thumbnail}
                              alt={p.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center font-bold text-[10px] text-stone-400">
                              ITEM
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-stone-900 text-xs sm:text-sm truncate max-w-xs">
                            {p.name}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-stone-400 font-mono mt-0.5">
                            <span>{p.sku || 'NO-SKU'}</span>
                            <span>•</span>
                            <span className="truncate">{p.slug}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Category / Store Section */}
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-stone-800">{p.categoryName || 'General'}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            p.productType === 'kit' ||
                            p.product_type === 'kit' ||
                            Boolean(p.linkedProjectSlug?.trim())
                              ? 'bg-[#DBEAFE] text-[#2563EB]'
                              : 'bg-[#F1F5F9] text-[#334155]'
                          }`}
                        >
                          {p.productType === 'kit' ||
                          p.product_type === 'kit' ||
                          Boolean(p.linkedProjectSlug?.trim())
                            ? 'Kit'
                            : 'Part'}
                        </span>
                        <span className="text-[11px] text-stone-400">{p.difficulty}</span>
                      </div>
                    </td>

                    {/* Price */}
                    <td className="py-3.5 px-4">
                      <span className="font-mono font-bold text-stone-900 text-sm">
                        ₹{p.price?.toLocaleString()}
                      </span>
                      {p.compareAtPrice && (
                        <p className="text-[10px] font-mono text-stone-400 line-through">
                          ₹{p.compareAtPrice.toLocaleString()}
                        </p>
                      )}
                    </td>

                    {/* Quick Stock */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          value={p.stock}
                          onChange={(e) =>
                            handleQuickStockUpdate(p.id, parseInt(e.target.value) || 0)
                          }
                          className={`w-16 px-2.5 py-1 text-xs rounded-lg border text-center font-mono font-bold ${
                            isLowStock
                              ? 'border-rose-300 bg-rose-50 text-rose-800'
                              : 'border-stone-200 bg-white text-stone-900'
                          }`}
                        />
                        {isLowStock && (
                          <AlertTriangle className="w-4 h-4 text-amber-500" title="Low stock warning" />
                        )}
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          p.status === 'published'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {p.status || 'published'}
                      </span>
                      {p.featured && (
                        <span className="block text-[10px] text-orange-600 font-bold mt-0.5">
                          ★ Featured
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/products/${p.slug}`)}
                          className="p-2 rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-100 transition-colors cursor-pointer"
                          title="View in store"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(p);
                            setIsModalOpen(true);
                          }}
                          className="p-2 rounded-lg text-stone-400 hover:text-orange-600 hover:bg-orange-50 transition-colors cursor-pointer"
                          title="Edit product"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === p.id}
                          onClick={() => setProductToDelete({ id: p.id, name: p.name })}
                          className="p-2 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-40"
                          title="Delete item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState
          icon={Package}
          title="No products found"
          description="Create your first physical STEM kit or reset your search filters."
          actionText="Add New Item"
          onAction={() => {
            setEditingProduct(null);
            setIsModalOpen(true);
          }}
        />
      )}

      {/* Product Modal */}
      {isModalOpen && (
        <AdminProductModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onSaved={() => {
            void loadProducts();
            onCatalogChanged?.();
          }}
          productToEdit={editingProduct}
          categories={categories}
          projects={projects}
        />
      )}

      {/* Confirm Product Delete Modal */}
      <ConfirmModal
        isOpen={Boolean(productToDelete)}
        onClose={() => setProductToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Product Item"
        message={`Are you sure you want to permanently delete "${productToDelete?.name || 'this item'}" from the catalog? This action will remove it from the store.`}
        confirmText="Delete Product"
        variant="danger"
        loading={Boolean(deletingId)}
      />
    </div>
  );
};
