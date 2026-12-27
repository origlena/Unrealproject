import React, { useState, useEffect, useRef } from 'react';
import { Product, Category, Project, DifficultyLevel, ProductStatus } from '../../types';
import { productService } from '../../services/productService';
import { storageService } from '../../services/storageService';
import { apiRequest } from '../../lib/api';
import { Modal } from '../common/Modal';
import {
  Plus,
  Trash2,
  Upload,
  Zap,
  Layers,
  Image as ImageIcon,
  Check,
  AlertCircle,
  Loader2,
  Star,
  Sparkles,
  IndianRupee,
  Package,
} from 'lucide-react';

interface AdminProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  productToEdit?: Product | null;
  categories: Category[];
  projects: Project[];
}

export const AdminProductModal: React.FC<AdminProductModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  productToEdit,
  categories,
  projects,
}) => {
  const [formData, setFormData] = useState<Partial<Product>>({
    name: '',
    slug: '',
    sku: '',
    categoryId: '',
    categoryName: '',
    shortDescription: '',
    description: '',
    price: 999,
    compareAtPrice: 1299,
    costPrice: 500,
    stock: 20,
    lowStockThreshold: 5,
    status: 'published',
    featured: false,
    difficulty: 'Beginner',
    recommendedClass: 'Class 6 - 8',
    estimatedBuildTime: '45 mins',
    thumbnail: '',
    images: [],
    includedItems: [],
    learningOutcomes: [],
    projectId: '',
    linkedProjectSlug: '',
    productType: 'part',
    specs: [],
    currency: '₹',
  });

  const [newIncludedItem, setNewIncludedItem] = useState('');
  const [newOutcome, setNewOutcome] = useState('');
  const [newSpec, setNewSpec] = useState('');
  const [newImageUrl, setNewImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // AI Assistant states
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [showAiBox, setShowAiBox] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (productToEdit) {
      const inferredType =
        productToEdit.productType === 'kit' ||
        productToEdit.product_type === 'kit' ||
        Boolean(productToEdit.linkedProjectSlug?.trim())
          ? 'kit'
          : 'part';
      setFormData({
        ...productToEdit,
        productType: inferredType,
        linkedProjectSlug: productToEdit.linkedProjectSlug || '',
        specs: Array.isArray(productToEdit.specs) ? productToEdit.specs : [],
        images: productToEdit.images || (productToEdit.thumbnail ? [productToEdit.thumbnail] : []),
        includedItems: productToEdit.includedItems || [],
        learningOutcomes: productToEdit.learningOutcomes || [],
      });
    } else {
      setFormData({
        name: '',
        slug: '',
        sku: `BB-${Math.floor(1000 + Math.random() * 9000)}`,
        categoryId: categories[0]?.id || '',
        categoryName: categories[0]?.name || '',
        shortDescription: '',
        description: '',
        price: 999,
        compareAtPrice: 1299,
        costPrice: 500,
        stock: 20,
        lowStockThreshold: 5,
        status: 'published',
        featured: false,
        difficulty: 'Beginner',
        recommendedClass: 'Class 6 - 8',
        estimatedBuildTime: '45 mins',
        thumbnail: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&auto=format&fit=crop&q=80',
        images: ['https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&auto=format&fit=crop&q=80'],
        includedItems: ['Sensor Module', 'Jumper Wires (10x)', 'Instruction Manual'],
        learningOutcomes: ['Understand sensor pinouts', 'Read sensor values in microcontroller'],
        projectId: '',
        linkedProjectSlug: '',
        productType: 'part',
        specs: [],
        currency: '₹',
      });
    }
    setError(null);
  }, [productToEdit, categories, isOpen]);

  const generateSlug = (text: string) => {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  };

  const handleNameChange = (name: string) => {
    const autoSlug = !productToEdit ? generateSlug(name) : formData.slug || generateSlug(name);
    setFormData((prev) => ({ ...prev, name, slug: autoSlug }));
  };

  const handleCategoryChange = (catId: string) => {
    const selected = categories.find((c) => c.id === catId);
    setFormData((prev) => ({
      ...prev,
      categoryId: catId,
      categoryName: selected?.name || '',
    }));
  };

  // Image Upload Handlers
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    try {
      setUploadingImage(true);
      setError(null);
      const uploadedUrls: string[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const url = await storageService.uploadImage(file, 'products');
        if (url) {
          uploadedUrls.push(url);
        }
      }

      setFormData((prev) => {
        const currentImages = prev.images || [];
        const combined = [...currentImages, ...uploadedUrls];
        return {
          ...prev,
          images: combined,
          thumbnail: prev.thumbnail || combined[0] || '',
        };
      });
    } catch (err: any) {
      console.error('Error uploading product images:', err);
      setError(err.message || 'Failed to upload images.');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const addImageUrl = () => {
    if (!newImageUrl.trim()) return;
    const url = newImageUrl.trim();
    setFormData((prev) => {
      const currentImages = prev.images || [];
      const updated = [...currentImages, url];
      return {
        ...prev,
        images: updated,
        thumbnail: prev.thumbnail || url,
      };
    });
    setNewImageUrl('');
  };

  const removeImage = (index: number) => {
    setFormData((prev) => {
      const currentImages = [...(prev.images || [])];
      currentImages.splice(index, 1);
      return {
        ...prev,
        images: currentImages,
        thumbnail: currentImages[0] || '',
      };
    });
  };

  const setAsPrimary = (index: number) => {
    setFormData((prev) => {
      const currentImages = [...(prev.images || [])];
      const [selected] = currentImages.splice(index, 1);
      return {
        ...prev,
        images: [selected, ...currentImages],
        thumbnail: selected,
      };
    });
  };

  // Included items management
  const addIncludedItem = () => {
    if (!newIncludedItem.trim()) return;
    setFormData((prev) => ({
      ...prev,
      includedItems: [...(prev.includedItems || []), newIncludedItem.trim()],
    }));
    setNewIncludedItem('');
  };

  const removeIncludedItem = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      includedItems: (prev.includedItems || []).filter((_, i) => i !== index),
    }));
  };

  // Learning outcomes management
  const addLearningOutcome = () => {
    if (!newOutcome.trim()) return;
    setFormData((prev) => ({
      ...prev,
      learningOutcomes: [...(prev.learningOutcomes || []), newOutcome.trim()],
    }));
    setNewOutcome('');
  };

  const removeLearningOutcome = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      learningOutcomes: (prev.learningOutcomes || []).filter((_, i) => i !== index),
    }));
  };

  const addSpecChip = () => {
    const clean = newSpec.trim();
    if (!clean) return;
    setFormData((prev) => ({
      ...prev,
      specs: [...(prev.specs || []).filter((s) => s.toLowerCase() !== clean.toLowerCase()), clean],
    }));
    setNewSpec('');
  };

  const removeSpecChip = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      specs: (prev.specs || []).filter((_, i) => i !== index),
    }));
  };

  // AI Generator
  const handleAiGenerate = async () => {
    if (!aiPrompt.trim()) return;
    try {
      setAiLoading(true);
      setError(null);
      const data = await apiRequest<any>('/api/admin/ai-generate-product', {
        method: 'POST',
        authRequired: true,
        body: JSON.stringify({ prompt: aiPrompt }),
      });
      if (!data) throw new Error('Failed to generate product via AI');

      setFormData((prev) => ({
        ...prev,
        name: data.name || prev.name,
        slug: generateSlug(data.name || prev.name || 'product'),
        shortDescription: data.shortDescription || prev.shortDescription,
        description: data.description || prev.description,
        price: data.price || prev.price,
        compareAtPrice: data.compareAtPrice || prev.compareAtPrice,
        difficulty: data.difficulty || prev.difficulty,
        recommendedClass: data.recommendedClass || prev.recommendedClass,
        estimatedBuildTime: data.estimatedBuildTime || prev.estimatedBuildTime,
        thumbnail: data.thumbnail || prev.thumbnail,
        images: data.thumbnail ? [data.thumbnail, ...(prev.images || [])] : prev.images || [],
        includedItems: data.includedItems || prev.includedItems,
        learningOutcomes: data.learningOutcomes || prev.learningOutcomes,
      }));
      setAiPrompt('');
      setShowAiBox(false);
    } catch (err: any) {
      setError(err.message || 'AI Generation failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name?.trim()) {
      setError('Product title is required.');
      return;
    }
    if (!formData.slug?.trim()) {
      setError('Product URL slug is required.');
      return;
    }
    if (formData.price === undefined || formData.price < 0) {
      setError('A valid selling price is required.');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      const primaryImage =
        formData.images && formData.images.length > 0
          ? formData.images[0]
          : formData.thumbnail || '';

      const productPayload: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> = {
        name: formData.name.trim(),
        slug: formData.slug.trim(),
        sku: formData.sku?.trim() || `SKU-${Date.now().toString().slice(-6)}`,
        categoryId: formData.categoryId || categories[0]?.id || '',
        categoryName:
          formData.categoryName ||
          categories.find((c) => c.id === formData.categoryId)?.name ||
          categories[0]?.name ||
          'Electronics',
        shortDescription: formData.shortDescription?.trim() || '',
        description: formData.description?.trim() || '',
        price: Number(formData.price) || 0,
        compareAtPrice: formData.compareAtPrice ? Number(formData.compareAtPrice) : undefined,
        costPrice: formData.costPrice ? Number(formData.costPrice) : undefined,
        stock: Number(formData.stock) ?? 10,
        lowStockThreshold: Number(formData.lowStockThreshold) ?? 5,
        status: (formData.status as ProductStatus) || 'published',
        featured: Boolean(formData.featured),
        difficulty: (formData.difficulty as DifficultyLevel) || 'Beginner',
        recommendedClass: formData.recommendedClass || 'All Classes',
        estimatedBuildTime: formData.estimatedBuildTime || '30 mins',
        thumbnail: primaryImage,
        images: formData.images && formData.images.length > 0 ? formData.images : [primaryImage],
        includedItems: formData.includedItems || [],
        learningOutcomes: formData.learningOutcomes || [],
        projectId: formData.projectId || undefined,
        linkedProjectSlug: formData.linkedProjectSlug?.trim() || undefined,
        productType: formData.productType || 'part',
        product_type: formData.productType || 'part',
        specs: formData.specs || [],
        currency: '₹',
      };

      if (productToEdit?.id) {
        await productService.updateProduct(productToEdit.id, productPayload);
      } else {
        await productService.createProduct(productPayload);
      }

      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Error saving product:', err);
      setError(err.message || 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={productToEdit ? `Edit Product: ${productToEdit.name}` : 'Add New Shop Part / STEM Item'}
      size="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="p-3.5 border border-rose-200 bg-rose-50 text-xs text-rose-800 rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* AI Quick Generator Toggle */}
        <div className="p-4 bg-orange-50/60 border border-orange-200/80 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-600" />
              <span className="text-xs font-bold text-stone-900">
                AI Auto-Fill Assistant (Gemini)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAiBox(!showAiBox)}
              className="text-xs font-bold text-orange-600 hover:text-orange-700 underline cursor-pointer"
            >
              {showAiBox ? 'Hide Prompt' : 'Auto-Generate Details'}
            </button>
          </div>

          {showAiBox && (
            <div className="pt-2 space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g. ESP32 Wi-Fi + Bluetooth IoT Developer Kit with OLED Display"
                  className="flex-1 px-3.5 py-2 text-xs border border-orange-200 bg-white rounded-xl text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="button"
                  disabled={aiLoading || !aiPrompt.trim()}
                  onClick={handleAiGenerate}
                  className="px-4 py-2 text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white rounded-xl disabled:opacity-50 flex items-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                  <span>Generate</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Store Section Switcher (Dual Storefront Routing) */}
        <div className="p-4 bg-[#E8F5EC]/60 border border-[#0B5D2A]/20 rounded-2xl space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-extrabold text-[#111814] block">
                Storefront Placement (Store Section)
              </span>
              <span className="text-[11px] text-[#5A655E]">
                Choose whether this item appears in Spare Parts &amp; Components (/parts) or Project Kits (/kits).
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setFormData((prev) => ({ ...prev, productType: 'part' }))}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                (formData.productType || 'part') === 'part'
                  ? 'bg-[#0B5D2A] text-white border-[#0B5D2A] shadow-xs'
                  : 'bg-white text-[#111814] border-[#E2E8E4] hover:border-[#0B5D2A]/40'
              }`}
            >
              <p className="text-xs font-extrabold">Spare Part / Component (part)</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  (formData.productType || 'part') === 'part' ? 'text-[#D1FAE5]' : 'text-[#5A655E]'
                }`}
              >
                Sensors, boards, wires &amp; modules with quick cart steppers
              </p>
            </button>

            <button
              type="button"
              onClick={() => setFormData((prev) => ({ ...prev, productType: 'kit' }))}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                formData.productType === 'kit'
                  ? 'bg-[#0B5D2A] text-white border-[#0B5D2A] shadow-xs'
                  : 'bg-white text-[#111814] border-[#E2E8E4] hover:border-[#0B5D2A]/40'
              }`}
            >
              <p className="text-xs font-extrabold">Full Project Kit with Code &amp; Lab (kit)</p>
              <p
                className={`text-[11px] mt-0.5 ${
                  formData.productType === 'kit' ? 'text-[#D1FAE5]' : 'text-[#5A655E]'
                }`}
              >
                Featured in /kits with Code + Lab Included badge
              </p>
            </button>
          </div>

          {/* Linked Digital Lab & Project Binding */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-[11px] font-bold text-[#111814] mb-1">
                Linked Project (Optional)
              </label>
              <select
                value={formData.projectId || ''}
                onChange={(e) => {
                  const pid = e.target.value;
                  const proj = projects.find((p) => p.id === pid);
                  setFormData((prev) => ({
                    ...prev,
                    projectId: pid,
                    linkedProjectSlug: proj?.slug || prev.linkedProjectSlug || '',
                    productType: pid ? 'kit' : prev.productType,
                  }));
                }}
                className="w-full px-3 py-2 text-xs border border-[#E2E8E4] rounded-xl bg-white text-[#111814] focus:outline-hidden focus:ring-2 focus:ring-[#0B5D2A] cursor-pointer"
              >
                <option value="">None (Standalone item)</option>
                {projects.map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.title} ({proj.slug})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#111814] mb-1">
                Linked Digital Lab Slug
              </label>
              <input
                type="text"
                value={formData.linkedProjectSlug || ''}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, linkedProjectSlug: e.target.value }))
                }
                placeholder="e.g. esp32-smart-irrigation-kit"
                className="w-full px-3 py-2 text-xs font-mono border border-[#E2E8E4] rounded-xl bg-white text-[#111814] focus:outline-hidden focus:ring-2 focus:ring-[#0B5D2A]"
              />
            </div>
          </div>
        </div>

        {/* Section 1: Title, Slug, SKU & Category */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Product Title / Name *
            </label>
            <input
              type="text"
              required
              value={formData.name || ''}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g. Ultrasonic Radar Sensor Module (HC-SR04)"
              className="w-full px-3.5 py-2.5 text-xs font-bold border border-stone-200 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              URL Slug *
            </label>
            <input
              type="text"
              required
              value={formData.slug || ''}
              onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
              placeholder="ultrasonic-radar-sensor"
              className="w-full px-3.5 py-2 text-xs font-mono border border-stone-200 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              SKU / Part Code
            </label>
            <input
              type="text"
              value={formData.sku || ''}
              onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
              placeholder="BB-4092"
              className="w-full px-3.5 py-2 text-xs font-mono border border-stone-200 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Category
            </label>
            <select
              value={formData.categoryId || ''}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900 cursor-pointer"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Status & Visibility
            </label>
            <select
              value={formData.status || 'published'}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
              className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900 cursor-pointer"
            >
              <option value="published">Published (Visible in Store)</option>
              <option value="draft">Draft (Hidden)</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Short Spec Pills (Displayed on Part Cards, e.g. 5V, Wi-Fi, USB-C, I2C)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newSpec}
                onChange={(e) => setNewSpec(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSpecChip();
                  }
                }}
                placeholder="e.g. 3.3V Logic or Wi-Fi + BLE"
                className="flex-1 px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
              />
              <button
                type="button"
                onClick={addSpecChip}
                className="px-3.5 py-2 bg-[#0B5D2A] hover:bg-[#07421D] text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Add Spec
              </button>
            </div>
            {formData.specs && formData.specs.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2">
                {formData.specs.map((spec, idx) => (
                  <span
                    key={`${spec}-${idx}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#EDF1EE] text-[#111814] font-mono text-[11px] font-semibold rounded-lg"
                  >
                    <span>{spec}</span>
                    <button
                      type="button"
                      onClick={() => removeSpecChip(idx)}
                      className="text-[#5A655E] hover:text-[#DC2626] cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Section 2: Pricing & Inventory */}
        <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-2xl grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Selling Price (₹) *
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 font-bold text-xs">₹</span>
              <input
                type="number"
                required
                min={0}
                value={formData.price ?? 999}
                onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                className="w-full pl-7 pr-3 py-2 text-xs font-bold border border-stone-200 rounded-xl bg-white text-stone-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              MRP / Compare (₹)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 font-bold text-xs">₹</span>
              <input
                type="number"
                min={0}
                value={formData.compareAtPrice ?? ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    compareAtPrice: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className="w-full pl-7 pr-3 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Stock Quantity *
            </label>
            <input
              type="number"
              required
              min={0}
              value={formData.stock ?? 20}
              onChange={(e) => setFormData({ ...formData, stock: Number(e.target.value) })}
              className="w-full px-3 py-2 text-xs font-bold border border-stone-200 rounded-xl bg-white text-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Low Stock Warning
            </label>
            <input
              type="number"
              min={1}
              value={formData.lowStockThreshold ?? 5}
              onChange={(e) =>
                setFormData({ ...formData, lowStockThreshold: Number(e.target.value) })
              }
              className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
            />
          </div>
        </div>

        {/* Section 3: Direct File Upload & Media Gallery */}
        <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-2xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <label className="block text-xs font-bold text-stone-900">
                Product Photos & Media Gallery
              </label>
              <p className="text-[11px] text-stone-500">
                Upload image files directly or paste web URLs. The first image is the primary cover.
              </p>
            </div>

            {/* Direct File Picker */}
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl cursor-pointer shadow-2xs transition-colors">
                {uploadingImage ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-orange-400" />
                )}
                <span>{uploadingImage ? 'Uploading...' : 'Upload Photos'}</span>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* URL Input fallback */}
          <div className="flex gap-2">
            <input
              type="text"
              value={newImageUrl}
              onChange={(e) => setNewImageUrl(e.target.value)}
              placeholder="Or paste image URL (https://images.unsplash.com/...)"
              className="flex-1 px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
            />
            <button
              type="button"
              onClick={addImageUrl}
              className="px-3 py-2 text-xs font-bold bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-xl cursor-pointer"
            >
              Add URL
            </button>
          </div>

          {/* Image Previews */}
          {formData.images && formData.images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              {formData.images.map((img, idx) => (
                <div
                  key={idx}
                  className="relative aspect-video rounded-xl overflow-hidden border border-stone-200 bg-white group shadow-2xs"
                >
                  <img
                    src={img}
                    alt={`Product ${idx + 1}`}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    {idx !== 0 && (
                      <button
                        type="button"
                        onClick={() => setAsPrimary(idx)}
                        className="p-1.5 bg-white text-stone-900 rounded-lg hover:bg-orange-50 text-[10px] font-bold shadow-xs cursor-pointer"
                        title="Set as Primary Cover"
                      >
                        <Star className="w-3.5 h-3.5 text-orange-600" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeImage(idx)}
                      className="p-1.5 bg-rose-600 text-white rounded-lg hover:bg-rose-700 shadow-xs cursor-pointer"
                      title="Delete Image"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {idx === 0 && (
                    <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md text-[9px] font-black bg-orange-600 text-white shadow-xs">
                      Primary Cover
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 4: Descriptions & Specifications */}
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Short Description (Card Summary) *
            </label>
            <textarea
              rows={2}
              required
              value={formData.shortDescription || ''}
              onChange={(e) => setFormData({ ...formData, shortDescription: e.target.value })}
              placeholder="Brief 1-2 sentences summarizing the kit components and intended application..."
              className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700 mb-1">
              Full Technical Description & Specs
            </label>
            <textarea
              rows={4}
              value={formData.description || ''}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Comprehensive guide detailing operating voltages, sensor ranges, libraries, and pinouts..."
              className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>
        </div>

        {/* Section 5: Included Box Items */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-stone-700">
            What's In The Package
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={newIncludedItem}
              onChange={(e) => setNewIncludedItem(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addIncludedItem();
                }
              }}
              placeholder="e.g. 1x Arduino Uno R3 Compatible Board"
              className="flex-1 px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
            />
            <button
              type="button"
              onClick={addIncludedItem}
              className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              Add Item
            </button>
          </div>

          {formData.includedItems && formData.includedItems.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {formData.includedItems.map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-stone-100 text-stone-800 text-xs font-medium rounded-lg border border-stone-200/80"
                >
                  <span>{item}</span>
                  <button
                    type="button"
                    onClick={() => removeIncludedItem(idx)}
                    className="text-stone-400 hover:text-rose-600"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Modal Action Buttons */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-bold text-stone-600 hover:text-stone-900 rounded-xl hover:bg-stone-100 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 text-xs font-bold bg-stone-900 hover:bg-stone-800 text-white rounded-xl shadow-xs transition-colors disabled:opacity-50 flex items-center gap-2 cursor-pointer"
          >
            {saving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Saving Product...</span>
              </>
            ) : (
              <span>{productToEdit ? 'Save Changes' : 'Publish Product'}</span>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};
