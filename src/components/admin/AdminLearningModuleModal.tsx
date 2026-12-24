import React, { useState, useEffect, useRef } from 'react';
import {
  ProjectLabModule,
  ProjectStep,
  PinConnection,
  TroubleshootingItem,
  ProjectVivaQuestion,
} from '../../types';
import { Modal } from '../common/Modal';
import { storageService } from '../../services/storageService';
import {
  Plus,
  Trash2,
  Image as ImageIcon,
  Code2,
  Video,
  FileText,
  HelpCircle,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Layers,
  Cpu,
  Award,
  Upload,
} from 'lucide-react';

interface AdminLearningModuleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (moduleData: ProjectLabModule) => void;
  moduleToEdit?: ProjectLabModule | null;
  defaultOrder?: number;
  projectTitle?: string;
}

const CONTENT_TYPES: {
  id: ProjectLabModule['type'];
  label: string;
  icon: any;
  description: string;
}[] = [
  {
    id: 'intro',
    label: 'Introduction & Theory',
    icon: FileText,
    description: 'Project overview, real-world concepts, physics principles',
  },
  {
    id: 'components',
    label: 'Hardware Inspection',
    icon: Layers,
    description: 'Component visual breakdown, pin identification',
  },
  {
    id: 'assembly',
    label: 'Mechanical Assembly',
    icon: Cpu,
    description: 'Step-by-step physical build instructions with photos',
  },
  {
    id: 'wiring',
    label: 'Circuit & Pinout Connections',
    icon: Code2,
    description: 'Schematic diagrams and pin-to-pin mapping table',
  },
  {
    id: 'programming',
    label: 'Firmware & Code',
    icon: Code2,
    description: 'Microcontroller code snippet with walkthrough explanation',
  },
  {
    id: 'video',
    label: 'Video Tutorial',
    icon: Video,
    description: 'Video lesson embed with timestamps and transcript',
  },
  {
    id: 'testing',
    label: 'Testing & Calibration',
    icon: CheckCircle2,
    description: 'Diagnostic test procedure, expected behavior',
  },
  {
    id: 'troubleshooting',
    label: 'Troubleshooting & Bug Fixes',
    icon: AlertCircle,
    description: 'Common hardware/software faults and remedies',
  },
  {
    id: 'viva',
    label: 'Viva Voce & Technical Q&A',
    icon: HelpCircle,
    description: 'Oral exam conceptual questions and answers',
  },
  {
    id: 'submission',
    label: 'Final Build Submission',
    icon: Award,
    description: 'Student photo/video submission guidelines for certificate',
  },
  {
    id: 'resources',
    label: 'Datasheets & Downloads',
    icon: FileText,
    description: 'PDF schematics, library links, 3D model files',
  },
];

export const AdminLearningModuleModal: React.FC<AdminLearningModuleModalProps> = ({
  isOpen,
  onClose,
  onSave,
  moduleToEdit,
  defaultOrder = 1,
  projectTitle = '',
}) => {
  const [formData, setFormData] = useState<ProjectLabModule>({
    id: `mod-${Date.now()}`,
    title: '',
    type: 'intro',
    order: defaultOrder,
    description: '',
    content: '',
    published: true,
    estimatedTime: '20 mins',
    image: '',
    videoUrl: '',
    code: '',
    codeLanguage: 'cpp',
    steps: [],
    pinConnections: [],
    troubleshootingItems: [],
    vivaQuestions: [],
    submissionRequirements: {
      requirePhotos: true,
      requireVideo: true,
      requireCodeLink: true,
      requireReflection: true,
      instructions: 'Submit clear photos and a working video demo of your hardware.',
    },
    resources: [],
  });

  const [isUploading, setIsUploading] = useState(false);
  const [uploadingStepIdx, setUploadingStepIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      if (moduleToEdit) {
        setFormData({
          ...moduleToEdit,
          steps: moduleToEdit.steps || [],
          pinConnections: moduleToEdit.pinConnections || [],
          troubleshootingItems: moduleToEdit.troubleshootingItems || [],
          vivaQuestions: moduleToEdit.vivaQuestions || [],
          submissionRequirements: moduleToEdit.submissionRequirements || {
            requirePhotos: true,
            requireVideo: true,
            requireCodeLink: true,
            requireReflection: true,
            instructions: 'Submit clear photos and a working video demo of your hardware.',
          },
          resources: moduleToEdit.resources || [],
        });
      } else {
        setFormData({
          id: `mod-${Date.now()}`,
          title: '',
          type: 'intro',
          order: defaultOrder,
          description: '',
          content: '',
          published: true,
          estimatedTime: '20 mins',
          image: '',
          videoUrl: '',
          code: '',
          codeLanguage: 'cpp',
          steps: [],
          pinConnections: [],
          troubleshootingItems: [],
          vivaQuestions: [],
          submissionRequirements: {
            requirePhotos: true,
            requireVideo: true,
            requireCodeLink: true,
            requireReflection: true,
            instructions: 'Submit clear photos and a working video demo of your hardware.',
          },
          resources: [],
        });
      }
      setError(null);
    }
  }, [isOpen, moduleToEdit, defaultOrder]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsUploading(true);
      setError(null);
      const url = await storageService.uploadImage(file, 'learning');
      setFormData((prev) => ({ ...prev, image: url }));
    } catch (err: any) {
      console.error('Upload error:', err);
      setError(err.message || 'Image upload failed.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Step image upload
  const handleStepImageUpload = async (stepIdx: number, file: File) => {
    try {
      setUploadingStepIdx(stepIdx);
      setError(null);
      const url = await storageService.uploadImage(file, 'learning/steps');
      handleUpdateStep(stepIdx, 'image', url);
    } catch (err: any) {
      console.error('Step image upload error:', err);
      setError(err.message || 'Step photo upload failed.');
    } finally {
      setUploadingStepIdx(null);
    }
  };

  // Assembly Step Builder
  const handleAddStep = () => {
    setFormData((prev) => ({
      ...prev,
      steps: [...(prev.steps || []), { title: '', instruction: '', tips: '', image: '' }],
    }));
  };

  const handleUpdateStep = (index: number, field: keyof ProjectStep, value: string) => {
    setFormData((prev) => {
      const updated = [...(prev.steps || [])];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, steps: updated };
    });
  };

  const handleRemoveStep = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      steps: (prev.steps || []).filter((_, i) => i !== index),
    }));
  };

  // Pin Connection Builder
  const handleAddPin = () => {
    setFormData((prev) => ({
      ...prev,
      pinConnections: [
        ...(prev.pinConnections || []),
        { fromComponent: 'Arduino', fromPin: '', toComponent: '', toPin: '', notes: '' },
      ],
    }));
  };

  const handleUpdatePin = (index: number, field: keyof PinConnection, value: string) => {
    setFormData((prev) => {
      const updated = [...(prev.pinConnections || [])];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, pinConnections: updated };
    });
  };

  const handleRemovePin = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      pinConnections: (prev.pinConnections || []).filter((_, i) => i !== index),
    }));
  };

  // Troubleshooting Builder
  const handleAddTrouble = () => {
    setFormData((prev) => ({
      ...prev,
      troubleshootingItems: [
        ...(prev.troubleshootingItems || []),
        { problem: '', possibleCause: '', solution: '' },
      ],
    }));
  };

  const handleUpdateTrouble = (
    index: number,
    field: keyof TroubleshootingItem,
    value: string
  ) => {
    setFormData((prev) => {
      const updated = [...(prev.troubleshootingItems || [])];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, troubleshootingItems: updated };
    });
  };

  const handleRemoveTrouble = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      troubleshootingItems: (prev.troubleshootingItems || []).filter((_, i) => i !== index),
    }));
  };

  // Viva Builder
  const handleAddViva = () => {
    setFormData((prev) => ({
      ...prev,
      vivaQuestions: [
        ...(prev.vivaQuestions || []),
        { question: '', answer: '', concept: '' },
      ],
    }));
  };

  const handleUpdateViva = (
    index: number,
    field: keyof ProjectVivaQuestion,
    value: string
  ) => {
    setFormData((prev) => {
      const updated = [...(prev.vivaQuestions || [])];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, vivaQuestions: updated };
    });
  };

  const handleRemoveViva = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      vivaQuestions: (prev.vivaQuestions || []).filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title?.trim()) {
      setError('Module title is required.');
      return;
    }
    onSave(formData);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        moduleToEdit
          ? `Edit Learning Module: ${moduleToEdit.title}`
          : `Add Learning Module to ${projectTitle || 'Project Kit'}`
      }
      size="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="p-3 border border-rose-200 bg-rose-50 text-rose-800 text-xs rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Content Type Picker */}
        <div>
          <label className="block text-xs font-bold text-stone-900 mb-2">
            Select Module Content Type *
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CONTENT_TYPES.map((type) => {
              const Icon = type.icon;
              const isSelected = formData.type === type.id;
              return (
                <button
                  key={type.id}
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, type: type.id }))}
                  className={`p-3 text-left border rounded-xl transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'border-stone-900 bg-stone-900 text-white shadow-xs'
                      : 'border-stone-200 bg-white hover:bg-stone-50 text-stone-700'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Icon
                      className={`w-4 h-4 ${isSelected ? 'text-orange-400' : 'text-stone-500'}`}
                    />
                    <span className="text-xs font-bold leading-tight">{type.label}</span>
                  </div>
                  <p
                    className={`text-[10px] line-clamp-1 ${
                      isSelected ? 'text-stone-300' : 'text-stone-400'
                    }`}
                  >
                    {type.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Basic Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-8">
            <label className="block text-xs font-bold text-stone-900 mb-1">Module Title *</label>
            <input
              type="text"
              required
              value={formData.title}
              onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="e.g. Ultrasonic Sensor Pinout & Distance Calculation"
              className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 font-bold focus:outline-hidden focus:ring-2 focus:ring-stone-900"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-stone-900 mb-1">Sequence Order</label>
            <input
              type="number"
              min="1"
              value={formData.order}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, order: Number(e.target.value) }))
              }
              className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 text-center font-bold"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-stone-900 mb-1">Est. Time</label>
            <input
              type="text"
              value={formData.estimatedTime || ''}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, estimatedTime: e.target.value }))
              }
              placeholder="20 mins"
              className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 text-center"
            />
          </div>
        </div>

        {/* Module Photo Upload */}
        <div className="p-4 bg-stone-50 border border-stone-200/80 rounded-2xl space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <label className="block text-xs font-bold text-stone-900">
                Lesson Cover or Schematic Diagram
              </label>
              <p className="text-[11px] text-stone-500">
                Visual photo or illustration shown at the top of the lab card.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl cursor-pointer shadow-2xs transition-colors">
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-orange-400" />
              )}
              <span>Upload Diagram</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageUpload}
              />
            </label>
          </div>

          <input
            type="text"
            value={formData.image || ''}
            onChange={(e) => setFormData((prev) => ({ ...prev, image: e.target.value }))}
            placeholder="Or enter image URL (https://...)"
            className="w-full px-3.5 py-2 text-xs border border-stone-200 rounded-xl bg-white text-stone-900"
          />

          {formData.image && (
            <div className="w-48 aspect-video rounded-xl overflow-hidden border border-stone-200 bg-white shadow-2xs">
              <img
                src={formData.image}
                alt="Module visual preview"
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          )}
        </div>

        {/* Overview content */}
        <div>
          <label className="block text-xs font-bold text-stone-900 mb-1">
            Module Instructions & Theory Description
          </label>
          <textarea
            rows={4}
            value={formData.content || ''}
            onChange={(e) => setFormData((prev) => ({ ...prev, content: e.target.value }))}
            placeholder="Detailed explanation, guidance, or introduction for this lesson..."
            className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:ring-2 focus:ring-stone-900"
          />
        </div>

        {/* CONDITIONAL SUB-EDITORS ACCORDING TO CONTENT TYPE */}

        {/* 1. ASSEMBLY STEPS */}
        {formData.type === 'assembly' && (
          <div className="space-y-3 p-4 border border-stone-200/80 bg-stone-50 rounded-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-stone-900">
                  Step-by-Step Mechanical Instructions
                </h4>
                <p className="text-[11px] text-stone-500">
                  Add photos and sequential steps for building the hardware.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddStep}
                className="px-3 py-1.5 bg-stone-900 text-white text-xs font-bold rounded-xl hover:bg-stone-800 cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 text-orange-400" />
                <span>Add Step</span>
              </button>
            </div>

            <div className="space-y-3">
              {(formData.steps || []).map((step, idx) => (
                <div
                  key={idx}
                  className="p-4 border border-stone-200 bg-white rounded-xl space-y-3 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 bg-stone-100 text-stone-800 text-[10px] font-bold uppercase rounded-md font-mono">
                      Step #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveStep(idx)}
                      className="p-1 text-stone-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={step.title}
                    onChange={(e) => handleUpdateStep(idx, 'title', e.target.value)}
                    placeholder="Step Title (e.g. Mount TT Gear Motors to Base Acrylic)"
                    className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg bg-stone-50 font-bold"
                  />

                  <textarea
                    rows={2}
                    value={step.instruction}
                    onChange={(e) => handleUpdateStep(idx, 'instruction', e.target.value)}
                    placeholder="Detailed assembly instruction..."
                    className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
                  />

                  {/* Step Photo Upload */}
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <input
                        type="text"
                        value={step.image || ''}
                        onChange={(e) => handleUpdateStep(idx, 'image', e.target.value)}
                        placeholder="Step Photo URL (https://...)"
                        className="w-full px-3 py-1.5 text-xs border border-stone-200 rounded-lg text-stone-800"
                      />
                    </div>
                    <label className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1.5 shrink-0 transition-colors">
                      {uploadingStepIdx === idx ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 text-stone-500" />
                      )}
                      <span>Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleStepImageUpload(idx, f);
                        }}
                      />
                    </label>
                  </div>

                  {step.image && (
                    <div className="w-32 aspect-video rounded-lg overflow-hidden border border-stone-200 bg-stone-50">
                      <img
                        src={step.image}
                        alt={`Step ${idx + 1}`}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  )}

                  <input
                    type="text"
                    value={step.tips || ''}
                    onChange={(e) => handleUpdateStep(idx, 'tips', e.target.value)}
                    placeholder="Pro-tip / Warning (e.g. Do not overtighten M3 screws)"
                    className="w-full px-3 py-1.5 text-[11px] border border-amber-200 bg-amber-50/50 rounded-lg text-amber-900"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2. PINOUT / WIRING */}
        {formData.type === 'wiring' && (
          <div className="space-y-3 p-4 border border-stone-200/80 bg-stone-50 rounded-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-stone-900">
                  Pin-to-Pin Circuit Connection Table
                </h4>
                <p className="text-[11px] text-stone-500">
                  Exact wiring instructions between controller and components.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddPin}
                className="px-3 py-1.5 bg-stone-900 text-white text-xs font-bold rounded-xl hover:bg-stone-800 cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 text-orange-400" />
                <span>Add Wire</span>
              </button>
            </div>

            <div className="space-y-2">
              {(formData.pinConnections || []).map((conn, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-2.5 border border-stone-200 rounded-xl shadow-2xs"
                >
                  <input
                    type="text"
                    value={conn.fromComponent}
                    onChange={(e) => handleUpdatePin(idx, 'fromComponent', e.target.value)}
                    placeholder="From (e.g. Arduino)"
                    className="sm:col-span-3 px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg font-bold"
                  />
                  <input
                    type="text"
                    value={conn.fromPin}
                    onChange={(e) => handleUpdatePin(idx, 'fromPin', e.target.value)}
                    placeholder="Pin (e.g. D11)"
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg font-mono text-center"
                  />
                  <span className="sm:col-span-1 text-center text-xs text-stone-400 font-bold">
                    →
                  </span>
                  <input
                    type="text"
                    value={conn.toComponent}
                    onChange={(e) => handleUpdatePin(idx, 'toComponent', e.target.value)}
                    placeholder="To (e.g. HC-SR04)"
                    className="sm:col-span-3 px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg font-bold"
                  />
                  <input
                    type="text"
                    value={conn.toPin}
                    onChange={(e) => handleUpdatePin(idx, 'toPin', e.target.value)}
                    placeholder="Pin (e.g. Trig)"
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg font-mono text-center"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemovePin(idx)}
                    className="sm:col-span-1 p-1 text-stone-400 hover:text-rose-600 rounded-lg flex justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. FIRMWARE CODE */}
        {formData.type === 'programming' && (
          <div className="space-y-3 p-4 border border-stone-200/80 bg-stone-50 rounded-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-stone-900">Microcontroller Firmware Code</h4>
              <select
                value={formData.codeLanguage || 'cpp'}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, codeLanguage: e.target.value }))
                }
                className="px-3 py-1.5 text-xs border border-stone-200 rounded-lg bg-white font-mono cursor-pointer"
              >
                <option value="cpp">Arduino C++</option>
                <option value="python">MicroPython / CircuitPython</option>
                <option value="javascript">JavaScript / Node.js</option>
              </select>
            </div>

            <textarea
              rows={8}
              value={formData.code || ''}
              onChange={(e) => setFormData((prev) => ({ ...prev, code: e.target.value }))}
              placeholder="// Paste complete microcontroller firmware code here..."
              className="w-full p-3 text-xs font-mono bg-stone-900 text-orange-300 border border-stone-800 rounded-xl focus:outline-hidden"
            />
          </div>
        )}

        {/* 4. VIDEO */}
        {formData.type === 'video' && (
          <div className="p-4 border border-stone-200/80 bg-stone-50 rounded-2xl space-y-3">
            <label className="block text-xs font-bold text-stone-900">
              Video Stream / YouTube URL
            </label>
            <input
              type="text"
              value={formData.videoUrl || ''}
              onChange={(e) => setFormData((prev) => ({ ...prev, videoUrl: e.target.value }))}
              placeholder="https://www.youtube.com/watch?v=... or https://..."
              className="w-full px-3.5 py-2.5 text-xs border border-stone-200 rounded-xl bg-white"
            />
          </div>
        )}

        {/* 5. TROUBLESHOOTING */}
        {formData.type === 'troubleshooting' && (
          <div className="space-y-3 p-4 border border-stone-200/80 bg-stone-50 rounded-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-stone-900">
                Common Hardware & Software Issues
              </h4>
              <button
                type="button"
                onClick={handleAddTrouble}
                className="px-3 py-1.5 bg-stone-900 text-white text-xs font-bold rounded-xl hover:bg-stone-800 cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 text-orange-400" />
                <span>Add Issue</span>
              </button>
            </div>

            <div className="space-y-2">
              {(formData.troubleshootingItems || []).map((t, idx) => (
                <div
                  key={idx}
                  className="p-3 border border-stone-200 bg-white rounded-xl space-y-2 shadow-2xs"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-bold text-stone-500 uppercase font-mono">
                      Issue #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTrouble(idx)}
                      className="p-1 text-stone-400 hover:text-rose-600 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={t.problem}
                    onChange={(e) => handleUpdateTrouble(idx, 'problem', e.target.value)}
                    placeholder="Symptom / Problem (e.g. Robot motors do not spin)"
                    className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg font-bold"
                  />
                  <input
                    type="text"
                    value={t.possibleCause || ''}
                    onChange={(e) => handleUpdateTrouble(idx, 'possibleCause', e.target.value)}
                    placeholder="Root Cause (e.g. Missing common GND connection)"
                    className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={t.solution}
                    onChange={(e) => handleUpdateTrouble(idx, 'solution', e.target.value)}
                    placeholder="Fix (e.g. Wire Arduino GND to motor driver GND terminal)"
                    className="w-full px-2.5 py-1.5 text-xs border border-emerald-200 bg-emerald-50/50 rounded-lg text-emerald-950 font-medium"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. VIVA */}
        {formData.type === 'viva' && (
          <div className="space-y-3 p-4 border border-stone-200/80 bg-stone-50 rounded-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-stone-900">Viva Voce Questions & Answers</h4>
              <button
                type="button"
                onClick={handleAddViva}
                className="px-3 py-1.5 bg-stone-900 text-white text-xs font-bold rounded-xl hover:bg-stone-800 cursor-pointer flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5 text-orange-400" />
                <span>Add Question</span>
              </button>
            </div>

            <div className="space-y-2">
              {(formData.vivaQuestions || []).map((q, idx) => (
                <div
                  key={idx}
                  className="p-3 border border-stone-200 bg-white rounded-xl space-y-2 shadow-2xs"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-bold text-stone-500 uppercase font-mono">
                      Q#{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveViva(idx)}
                      className="p-1 text-stone-400 hover:text-rose-600 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={q.question}
                    onChange={(e) => handleUpdateViva(idx, 'question', e.target.value)}
                    placeholder="Viva Question (e.g. Why do we need an H-Bridge driver?)"
                    className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg font-bold"
                  />
                  <textarea
                    rows={2}
                    value={q.answer}
                    onChange={(e) => handleUpdateViva(idx, 'answer', e.target.value)}
                    placeholder="Comprehensive Answer..."
                    className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg"
                  />
                  <input
                    type="text"
                    value={q.concept}
                    onChange={(e) => handleUpdateViva(idx, 'concept', e.target.value)}
                    placeholder="Underlying Concept (e.g. Transistor H-Bridge Switching)"
                    className="w-full px-2.5 py-1.5 text-[11px] border border-orange-200 bg-orange-50/50 rounded-lg text-orange-950 font-medium"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7. SUBMISSION REQUIREMENTS */}
        {formData.type === 'submission' && (
          <div className="p-4 border border-stone-200/80 bg-stone-50 rounded-2xl space-y-3">
            <h4 className="text-xs font-bold text-stone-900">
              Student Submission & Certificate Rubric
            </h4>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="flex items-center gap-2.5 p-3 bg-white border border-stone-200 rounded-xl cursor-pointer shadow-2xs">
                <input
                  type="checkbox"
                  checked={formData.submissionRequirements?.requirePhotos ?? true}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      submissionRequirements: {
                        ...(prev.submissionRequirements || {
                          requirePhotos: true,
                          requireVideo: true,
                          requireCodeLink: true,
                          requireReflection: true,
                        }),
                        requirePhotos: e.target.checked,
                      },
                    }))
                  }
                  className="w-4 h-4 rounded text-stone-900"
                />
                <span className="font-bold text-stone-900">Require Circuit Photos</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 bg-white border border-stone-200 rounded-xl cursor-pointer shadow-2xs">
                <input
                  type="checkbox"
                  checked={formData.submissionRequirements?.requireVideo ?? true}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      submissionRequirements: {
                        ...(prev.submissionRequirements || {
                          requirePhotos: true,
                          requireVideo: true,
                          requireCodeLink: true,
                          requireReflection: true,
                        }),
                        requireVideo: e.target.checked,
                      },
                    }))
                  }
                  className="w-4 h-4 rounded text-stone-900"
                />
                <span className="font-bold text-stone-900">Require Video Demo Link</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 bg-white border border-stone-200 rounded-xl cursor-pointer shadow-2xs">
                <input
                  type="checkbox"
                  checked={formData.submissionRequirements?.requireCodeLink ?? true}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      submissionRequirements: {
                        ...(prev.submissionRequirements || {
                          requirePhotos: true,
                          requireVideo: true,
                          requireCodeLink: true,
                          requireReflection: true,
                        }),
                        requireCodeLink: e.target.checked,
                      },
                    }))
                  }
                  className="w-4 h-4 rounded text-stone-900"
                />
                <span className="font-bold text-stone-900">Require Firmware Link</span>
              </label>

              <label className="flex items-center gap-2.5 p-3 bg-white border border-stone-200 rounded-xl cursor-pointer shadow-2xs">
                <input
                  type="checkbox"
                  checked={formData.submissionRequirements?.requireReflection ?? true}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      submissionRequirements: {
                        ...(prev.submissionRequirements || {
                          requirePhotos: true,
                          requireVideo: true,
                          requireCodeLink: true,
                          requireReflection: true,
                        }),
                        requireReflection: e.target.checked,
                      },
                    }))
                  }
                  className="w-4 h-4 rounded text-stone-900"
                />
                <span className="font-bold text-stone-900">Require Reflection Text</span>
              </label>
            </div>
          </div>
        )}

        {/* Published status toggle */}
        <div className="flex items-center justify-between p-3.5 bg-stone-50 border border-stone-200/80 rounded-xl">
          <div>
            <span className="text-xs font-bold text-stone-900 block">Published in Learn Hub</span>
            <span className="text-[11px] text-stone-500">
              When enabled, students with kit access will see this module.
            </span>
          </div>
          <input
            type="checkbox"
            checked={formData.published}
            onChange={(e) => setFormData((prev) => ({ ...prev, published: e.target.checked }))}
            className="w-4 h-4 rounded text-stone-900 cursor-pointer"
          />
        </div>

        {/* Modal Actions */}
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
            disabled={isUploading || uploadingStepIdx !== null}
            className="px-6 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-2 shadow-xs disabled:opacity-50"
          >
            {isUploading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-400" />
                <span>Uploading...</span>
              </>
            ) : (
              <span>Save Learning Module</span>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
};
