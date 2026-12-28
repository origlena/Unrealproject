import React, { useState, useEffect, useRef } from 'react';
import {
  Project,
  DifficultyLevel,
  ProjectStatus,
  ProjectKitContentItem,
  ProjectSpecification,
} from '../../types';
import { projectService } from '../../services/projectService';
import { productService, isUuidSlug } from '../../services/productService';
import { storageService } from '../../services/storageService';
import { Modal } from '../common/Modal';
import {
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Image as ImageIcon,
  Loader2,
  Boxes,
  Cpu,
  IndianRupee,
  BookOpen,
  HelpCircle,
  ArrowRight,
  Upload,
  Star,
} from 'lucide-react';

interface AdminProjectKitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  projectToEdit?: Project | null;
  onOpenLearnHub?: (projectId: string) => void;
}

const TABS = [
  { id: 'general', label: '1. Kit Overview' },
  { id: 'pricing', label: '2. Pricing & Stock' },
  { id: 'contents', label: '3. Physical Kit Contents' },
  { id: 'specs', label: '4. Hardware Specs' },
  { id: 'media', label: '5. Photos & Media' },
  { id: 'learning', label: '6. Safety & Digital Lab' },
];

export const AdminProjectKitModal: React.FC<AdminProjectKitModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  projectToEdit,
  onOpenLearnHub,
}) => {
  const [activeTab, setActiveTab] = useState('general');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState<Partial<Project>>({
    title: '',
    slug: '',
    shortDescription: '',
    description: '',
    coverImage: '',
    gallery: [],
    status: 'draft',
    difficulty: 'Beginner',
    estimatedBuildTime: '2 Hours',
    targetAge: 'Class 8 - 10',
    category: 'Robotics & Automation',
    price: 1999,
    compareAtPrice: 2499,
    stock: 15,
    sku: '',
    kitContents: [],
    specifications: [],
    learningObjectives: [],
    safetyNotes: '',
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      if (projectToEdit) {
        setFormData({
          ...projectToEdit,
          price: projectToEdit.price ?? 1999,
          compareAtPrice: projectToEdit.compareAtPrice ?? 2499,
          stock: projectToEdit.stock ?? 10,
          sku: projectToEdit.sku ?? `KIT-${projectToEdit.id.substring(0, 5).toUpperCase()}`,
          gallery: projectToEdit.gallery || [],
          kitContents:
            projectToEdit.kitContents && projectToEdit.kitContents.length > 0
              ? projectToEdit.kitContents
              : projectToEdit.requiredComponents?.map((c) => ({
                  name: c.name,
                  quantity: c.quantity || 1,
                  description: c.description || '',
                  isIncluded: true,
                })) || [],
          specifications: projectToEdit.specifications || [
            { label: 'Microcontroller', value: 'ATmega328P' },
            { label: 'Operating Voltage', value: '5V DC Logic' },
          ],
        });
      } else {
        setFormData({
          title: '',
          slug: '',
          shortDescription: '',
          description: '',
          coverImage:
            'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&auto=format&fit=crop&q=80',
          gallery: [],
          status: 'draft',
          difficulty: 'Beginner',
          estimatedBuildTime: '2 Hours',
          targetAge: 'Class 8 - 10',
          category: 'Robotics & Automation',
          price: 1999,
          compareAtPrice: 2499,
          stock: 15,
          sku: `KIT-${Math.floor(1000 + Math.random() * 9000)}`,
          kitContents: [
            {
              name: 'Microcontroller Board',
              quantity: 1,
              description: 'Core controller with USB cable',
              isIncluded: true,
            },
            {
              name: 'Motor Driver Module',
              quantity: 1,
              description: 'Dual H-Bridge driver',
              isIncluded: true,
            },
            {
              name: 'Sensors Bundle',
              quantity: 1,
              description: 'Ultrasonic / IR sensors',
              isIncluded: true,
            },
            {
              name: 'Chassis Platform & Hardware',
              quantity: 1,
              description: 'Laser cut chassis with screws',
              isIncluded: true,
            },
          ],
          specifications: [
            { label: 'Microcontroller', value: 'ATmega328P 16MHz' },
            { label: 'Operating Voltage', value: '5V DC' },
            { label: 'Power Input', value: '7V - 12V DC Battery' },
          ],
          learningObjectives: [
            'Assemble real hardware chassis and mechanical linkages',
            'Connect sensor transducers and motor drivers to microcontroller',
            'Upload firmware code and calibrate sensor threshold feedback',
          ],
          safetyNotes: 'Always disconnect external batteries before rearranging jumper wiring.',
        });
      }
      setActiveTab('general');
      setError(null);
    }
  }, [isOpen, projectToEdit]);

  const handleTitleChange = (title: string) => {
    const autoSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    setFormData((prev) => ({
      ...prev,
      title,
      slug: prev.slug && prev.slug !== '' && projectToEdit ? prev.slug : autoSlug,
    }));
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      setError(null);
      const url = await storageService.uploadImage(file, 'kits');
      setFormData((prev) => ({ ...prev, coverImage: url }));
    } catch (err: any) {
      console.error('Error uploading cover image:', err);
      setError(err.message || 'Cover image upload failed.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    try {
      setIsUploading(true);
      setError(null);
      const urls: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const u = await storageService.uploadImage(files[i], 'kits');
        if (u) urls.push(u);
      }
      setFormData((prev) => ({
        ...prev,
        gallery: [...(prev.gallery || []), ...urls],
      }));
    } catch (err: any) {
      console.error('Error uploading gallery photos:', err);
      setError(err.message || 'Gallery upload failed.');
    } finally {
      setIsUploading(false);
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  };

  const removeGalleryImage = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      gallery: (prev.gallery || []).filter((_, i) => i !== idx),
    }));
  };

  // Kit Contents helpers
  const handleAddKitContent = () => {
    setFormData((prev) => ({
      ...prev,
      kitContents: [
        ...(prev.kitContents || []),
        { name: '', quantity: 1, description: '', isIncluded: true },
      ],
    }));
  };

  const handleUpdateKitContent = (index: number, field: keyof ProjectKitContentItem, val: any) => {
    setFormData((prev) => {
      const updated = [...(prev.kitContents || [])];
      updated[index] = { ...updated[index], [field]: val };
      return { ...prev, kitContents: updated };
    });
  };

  const handleRemoveKitContent = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      kitContents: (prev.kitContents || []).filter((_, i) => i !== index),
    }));
  };

  // Specs helpers
  const handleAddSpec = () => {
    setFormData((prev) => ({
      ...prev,
      specifications: [...(prev.specifications || []), { label: '', value: '' }],
    }));
  };

  const handleUpdateSpec = (index: number, field: keyof ProjectSpecification, val: string) => {
    setFormData((prev) => {
      const updated = [...(prev.specifications || [])];
      updated[index] = { ...updated[index], [field]: val };
      return { ...prev, specifications: updated };
    });
  };

  const handleRemoveSpec = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      specifications: (prev.specifications || []).filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title?.trim() || !formData.slug?.trim()) {
      setError('Title and slug are required.');
      return;
    }

    try {
      setIsSaving(true);
      setError(null);

      const rawSlug = formData.slug.trim();
      const safeSlug =
        rawSlug && !isUuidSlug(rawSlug)
          ? rawSlug
          : formData.title
              .toLowerCase()
              .trim()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-+|-+$/g, '');

      const linkedProductId = projectToEdit?.productId || undefined;

      const productPayload: any = {
        name: formData.title.trim(),
        slug: safeSlug,
        sku: formData.sku?.trim() || `CL-KIT-${Math.floor(100 + Math.random() * 900)}`,
        categoryName: formData.category || 'Robotics & Automation',
        category: formData.category || 'Robotics & Automation',
        shortDescription: formData.shortDescription || '',
        description: formData.description || '',
        thumbnail: formData.coverImage || '',
        images: Array.isArray(formData.gallery) && formData.gallery.length > 0
          ? (formData.coverImage ? [formData.coverImage, ...formData.gallery.filter((g) => g !== formData.coverImage)] : formData.gallery)
          : formData.coverImage
            ? [formData.coverImage]
            : [],
        status: formData.status === 'archived' ? 'draft' : formData.status || 'draft',
        difficulty: formData.difficulty || 'Beginner',
        estimatedBuildTime: formData.estimatedBuildTime || '2 Hours',
        recommendedClass: formData.targetAge || 'Class 8 - 10',
        price: Number(formData.price) || 0,
        compareAtPrice: formData.compareAtPrice ? Number(formData.compareAtPrice) : undefined,
        stock: Number(formData.stock) || 0,
        productType: 'kit',
        product_type: 'kit',
        linkedProjectSlug: safeSlug,
        projectSlug: safeSlug,
        projectId: projectToEdit?.id && projectToEdit.id !== linkedProductId ? projectToEdit.id : undefined,
        includedItems: (formData.kitContents || []).map((k) =>
          typeof k === 'string' ? k : `${k.quantity || 1}x ${k.name}`
        ),
        learningOutcomes: formData.learningObjectives || [],
        // Curriculum-compatible metadata persisted alongside kit if backend sync creates/updates lab
        kitContents: formData.kitContents || [],
        specifications: formData.specifications || [],
        learningObjectives: formData.learningObjectives || [],
        safetyNotes: formData.safetyNotes || '',
        requiredComponents: (formData.kitContents || []).map((k) => ({
          name: k.name,
          quantity: k.quantity,
          description: k.description,
          isRequired: k.isIncluded !== false,
        })),
      };

      let savedProductId = linkedProductId;
      if (linkedProductId) {
        await productService.updateProduct(linkedProductId, productPayload);
      } else {
        savedProductId = await productService.createProduct(productPayload);
      }

      // If an existing standalone project record is being edited, keep its extended kitContents/specs/safetyNotes updated too
      if (projectToEdit?.id && projectToEdit.id !== savedProductId) {
        await projectService.updateProject(projectToEdit.id, {
          title: formData.title.trim(),
          slug: safeSlug,
          kitContents: formData.kitContents || [],
          specifications: formData.specifications || [],
          learningObjectives: formData.learningObjectives || [],
          safetyNotes: formData.safetyNotes || '',
          requiredComponents: productPayload.requiredComponents,
          productId: savedProductId,
        } as any);
      }

      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Error saving project kit:', err);
      setError(err.message || 'Failed to save project kit.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        projectToEdit ? `Edit Project Kit: ${projectToEdit.title}` : 'Create New Full Project Kit'
      }
      size="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">

        {/* Tab navigation */}
        <div className="flex border-b border-stone-200 gap-1.5 overflow-x-auto pb-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-stone-900 text-white shadow-xs'
                  : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3 border border-rose-200 bg-rose-50 text-rose-800 text-xs rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* TAB 1: GENERAL */}
        {activeTab === 'general' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">
                  Project Kit Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.title || ''}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g. Obstacle Avoiding Autonomous Robot Kit"
                  className="w-full px-3.5 py-2.5 text-xs font-bold border border-stone-200 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">
                  Marketplace URL Slug *
                </label>
                <input
                  type="text"
                  required
                  value={formData.slug || ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, slug: e.target.value }))}
                  placeholder="e.g. obstacle-avoiding-robot-kit"
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 font-mono focus:outline-hidden focus:ring-2 focus:ring-stone-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">Category</label>
                <select
                  value={formData.category || 'Robotics & Automation'}
                  onChange={(e) => setFormData((prev) => ({ ...prev, category: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 cursor-pointer"
                >
                  <option value="Robotics & Automation">Robotics & Automation</option>
                  <option value="Smart Agriculture & IoT">Smart Agriculture & IoT</option>
                  <option value="Home Automation & Security">Home Automation & Security</option>
                  <option value="AI & Computer Vision">AI & Computer Vision</option>
                  <option value="Beginner Electronics">Beginner Electronics</option>
                  <option value="Clean Tech & Energy">Clean Tech & Energy</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">
                  Difficulty Level
                </label>
                <select
                  value={formData.difficulty || 'Beginner'}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      difficulty: e.target.value as DifficultyLevel,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 cursor-pointer"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">
                  Publishing Status
                </label>
                <select
                  value={formData.status || 'draft'}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      status: e.target.value as ProjectStatus,
                    }))
                  }
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 cursor-pointer"
                >
                  <option value="published">Published (Live in Store & Lab)</option>
                  <option value="draft">Draft (Hidden)</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">
                  Target Student Level / Class
                </label>
                <input
                  type="text"
                  value={formData.targetAge || ''}
                  onChange={(e) => setFormData((prev) => ({ ...prev, targetAge: e.target.value }))}
                  placeholder="e.g. Class 7 - 10 / Age 12+"
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">
                  Estimated Build Time
                </label>
                <input
                  type="text"
                  value={formData.estimatedBuildTime || ''}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, estimatedBuildTime: e.target.value }))
                  }
                  placeholder="e.g. 2 - 3 Hours"
                  className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Short Description (Store Summary)
              </label>
              <input
                type="text"
                value={formData.shortDescription || ''}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, shortDescription: e.target.value }))
                }
                placeholder="Complete hardware kit with Arduino controller, ultrasonic sensor, dual DC motors, and interactive digital lab guide."
                className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Full Marketplace Description
              </label>
              <textarea
                rows={4}
                value={formData.description || ''}
                onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Detailed description of what this kit does, real-world application, and learning outcomes..."
                className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
              />
            </div>
          </div>
        )}

        {/* TAB 2: PRICING & STOCK */}
        {activeTab === 'pricing' && (
          <div className="space-y-4 p-4 bg-stone-50 border border-stone-200/80 rounded-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">
                  Retail Price (₹) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 font-bold text-xs">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.price ?? 1999}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, price: Number(e.target.value) }))
                    }
                    className="w-full pl-7 pr-3 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">
                  Compare-At Price (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 font-bold text-xs">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    value={formData.compareAtPrice ?? 2499}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        compareAtPrice: Number(e.target.value),
                      }))
                    }
                    className="w-full pl-7 pr-3 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-900 mb-1">
                  Warehouse Stock Count
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.stock ?? 15}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, stock: Number(e.target.value) }))
                  }
                  className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Kit SKU / Product Code
              </label>
              <input
                type="text"
                value={formData.sku || ''}
                onChange={(e) => setFormData((prev) => ({ ...prev, sku: e.target.value }))}
                placeholder="e.g. KIT-ROB-001"
                className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 font-mono"
              />
            </div>
          </div>
        )}

        {/* TAB 3: PHYSICAL KIT CONTENTS */}
        {activeTab === 'contents' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-stone-900">
                  Physical Box Contents Checklist
                </h4>
                <p className="text-[11px] text-stone-500">
                  Components physically placed inside the box package.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddKitContent}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-900 text-white text-xs font-bold rounded-xl hover:bg-stone-800 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 text-orange-400" />
                <span>Add Item</span>
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {(formData.kitContents || []).map((item, idx) => (
                <div
                  key={idx}
                  className="p-3 bg-stone-50 border border-stone-200/80 rounded-xl flex flex-col sm:flex-row gap-2 items-center"
                >
                  <input
                    type="text"
                    value={item.name}
                    onChange={(e) => handleUpdateKitContent(idx, 'name', e.target.value)}
                    placeholder="Component Name (e.g. Servo Motor SG90)"
                    className="w-full sm:w-1/3 px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg bg-white font-bold"
                  />
                  <input
                    type="number"
                    min="1"
                    value={item.quantity}
                    onChange={(e) =>
                      handleUpdateKitContent(idx, 'quantity', parseInt(e.target.value) || 1)
                    }
                    placeholder="Qty"
                    className="w-full sm:w-16 px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg bg-white text-center font-mono"
                  />
                  <input
                    type="text"
                    value={item.description || ''}
                    onChange={(e) => handleUpdateKitContent(idx, 'description', e.target.value)}
                    placeholder="Specs/Note (e.g. 180 degree rotation)"
                    className="w-full sm:flex-1 px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveKitContent(idx)}
                    className="p-1.5 text-stone-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: SPECS */}
        {activeTab === 'specs' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-stone-900">Hardware Specifications</h4>
                <p className="text-[11px] text-stone-500">
                  Key technical attributes displayed on the marketplace page.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddSpec}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-900 text-white text-xs font-bold rounded-xl hover:bg-stone-800 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 text-orange-400" />
                <span>Add Spec</span>
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {(formData.specifications || []).map((spec, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <input
                    type="text"
                    value={spec.label}
                    onChange={(e) => handleUpdateSpec(idx, 'label', e.target.value)}
                    placeholder="Attribute (e.g. Microcontroller)"
                    className="w-1/3 px-3 py-1.5 text-xs border border-stone-200 rounded-xl bg-white font-bold"
                  />
                  <input
                    type="text"
                    value={spec.value}
                    onChange={(e) => handleUpdateSpec(idx, 'value', e.target.value)}
                    placeholder="Value (e.g. ATmega328P 16MHz)"
                    className="flex-1 px-3 py-1.5 text-xs border border-stone-200 rounded-xl bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveSpec(idx)}
                    className="p-2 text-stone-400 hover:text-rose-600 rounded-xl hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: MEDIA & PHOTOS */}
        {activeTab === 'media' && (
          <div className="space-y-5">
            {/* Primary Cover Image */}
            <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-xs font-bold text-stone-900">
                    Primary Cover Photo *
                  </label>
                  <p className="text-[11px] text-stone-500">
                    Main image displayed on the store catalogue and project lab banner.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl cursor-pointer shadow-2xs transition-colors">
                  {isUploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-orange-400" />
                  )}
                  <span>Upload Cover</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleCoverUpload}
                  />
                </label>
              </div>

              <input
                type="text"
                value={formData.coverImage || ''}
                onChange={(e) => setFormData((prev) => ({ ...prev, coverImage: e.target.value }))}
                placeholder="Or paste cover URL (https://...)"
                className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
              />

              {formData.coverImage && (
                <div className="w-full sm:w-64 aspect-video rounded-xl overflow-hidden border border-stone-200 bg-white shadow-2xs">
                  <img
                    src={formData.coverImage}
                    alt="Cover preview"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
              )}
            </div>

            {/* Gallery Photos */}
            <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-2xl space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-xs font-bold text-stone-900">
                    Extra Gallery Photos ({formData.gallery?.length || 0})
                  </label>
                  <p className="text-[11px] text-stone-500">
                    Additional build angles, breadboard circuits, and finished project snapshots.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-200 hover:bg-stone-300 text-stone-800 text-xs font-bold rounded-xl cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5 text-stone-600" />
                  <span>Add Photos</span>
                  <input
                    ref={galleryInputRef}
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={handleGalleryUpload}
                  />
                </label>
              </div>

              {formData.gallery && formData.gallery.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  {formData.gallery.map((img, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-video rounded-xl overflow-hidden border border-stone-200 bg-white group shadow-2xs"
                    >
                      <img
                        src={img}
                        alt={`Gallery ${idx + 1}`}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <button
                          type="button"
                          onClick={() => removeGalleryImage(idx)}
                          className="p-1.5 bg-rose-600 text-white rounded-lg hover:bg-rose-700 shadow-xs cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: LEARNING & SAFETY */}
        {activeTab === 'learning' && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1">
                Safety Precautions & Lab Notes
              </label>
              <textarea
                rows={3}
                value={formData.safetyNotes || ''}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, safetyNotes: e.target.value }))
                }
                placeholder="Disconnect power before wiring. Never short circuit 5V and GND terminals."
                className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
              />
            </div>

            {projectToEdit?.id && onOpenLearnHub && (
              <div className="p-4 border border-orange-200 bg-orange-50/60 rounded-2xl flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-orange-600" />
                    Digital Lab Curriculum & Interactive Lessons
                  </h4>
                  <p className="text-[11px] text-stone-600 mt-0.5">
                    Manage interactive pinout connections, step-by-step photos, firmware code, and
                    student submission requirements in the Learn Hub.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLearnHub(projectToEdit.id);
                  }}
                  className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 shadow-xs"
                >
                  <span>Open Learn Hub</span>
                  <ArrowRight className="w-3.5 h-3.5 text-orange-400" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Modal Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-stone-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-bold text-stone-600 hover:bg-stone-100 rounded-xl cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving || isUploading}
            className="px-6 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-2 disabled:opacity-50 shadow-xs"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-400" />
                <span>Saving Project Kit...</span>
              </>
            ) : (
              <span>{projectToEdit ? 'Save Changes' : 'Publish Project Kit'}</span>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};
