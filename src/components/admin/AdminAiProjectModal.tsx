import React, { useState } from 'react';
import { Modal } from '../common/Modal';
import { Project, Product } from '../../types';
import { productService, sanitizeProductSlugForWrite } from '../../services/productService';
import { learningService } from '../../services/learningService';
import { apiRequest } from '../../lib/api';
import {
  Bot,
  Layers,
  Cpu,
  Boxes,
  Code2,
  CheckCircle2,
  AlertCircle,
  Clock,
  IndianRupee,
  FileText,
  HelpCircle,
  Check,
  ChevronRight,
  Loader2,
  Download,
  Save,
  ArrowRight,
  RefreshCw,
  Zap,
  ShieldAlert,
  Wrench,
  Sparkles,
  Copy,
  Plus,
  Trash2,
  Edit3,
  BookOpen,
  ShoppingBag,
  Sliders,
  CheckSquare,
  AlertTriangle,
} from 'lucide-react';

interface AdminAiProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  products?: Product[];
}

type TabKey =
  | 'overview'
  | 'technical'
  | 'bom'
  | 'cost'
  | 'circuit'
  | 'software'
  | 'build_plan'
  | 'testing'
  | 'troubleshooting'
  | 'safety'
  | 'curriculum'
  | 'viva'
  | 'submission'
  | 'marketplace'
  | 'raw_json';

export const AdminAiProjectModal: React.FC<AdminAiProjectModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  products = [],
}) => {
  // Input parameters
  const [prompt, setPrompt] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [selectedClass, setSelectedClass] = useState('Class 8 - 10 (Age 13+)');
  const [platform, setPlatform] = useState('Arduino Uno / Nano (ATmega328P)');
  const [sensorRequirements, setSensorRequirements] = useState('');
  const [actuatorRequirements, setActuatorRequirements] = useState('');
  const [estimatedBuildTime, setEstimatedBuildTime] = useState('2 - 3 Hours');
  const [budget, setBudget] = useState('2500');
  const [category, setCategory] = useState('Robotics & Automation');
  const [constraints, setConstraints] = useState('No soldering required, use plug-and-play DuPont connectors');
  const [safetyRequirements, setSafetyRequirements] = useState('Low voltage DC power, age-appropriate for middle/high school');
  const [additionalInstructions, setAdditionalInstructions] = useState('');

  // Execution state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Section regeneration modal/state
  const [regenSection, setRegenSection] = useState<string | null>(null);
  const [regenInstruction, setRegenInstruction] = useState('');
  const [regenLoading, setRegenLoading] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);

  const presetIdeas = [
    {
      title: 'Autonomous Obstacle Rover',
      prompt: 'Autonomous 2-wheel obstacle avoidance rover with ultrasonic distance sensor, L298N H-Bridge driver, and 7.4V battery pack.',
      platform: 'Arduino Uno / Nano (ATmega328P)',
      category: 'Robotics & Automation',
    },
    {
      title: 'Smart IoT Weather Station',
      prompt: 'IoT indoor microclimate logger with DHT22 temperature/humidity sensor, OLED 0.96" display, and Wi-Fi telemetry reporting.',
      platform: 'ESP32 Wi-Fi + Bluetooth (30-Pin NodeMCU)',
      category: 'IoT & Smart Systems',
    },
    {
      title: 'Smart Automated Plant Care',
      prompt: 'Closed-loop soil moisture sensor system with 5V mini submersible water pump, relay module, and automatic threshold watering.',
      platform: 'Arduino Uno / Nano (ATmega328P)',
      category: 'Green Energy & Physics',
    },
    {
      title: 'Solar Tracker System',
      prompt: 'Dual LDR light differential solar panel tracker with SG90 micro servos to track azimuth sun movement.',
      platform: 'Arduino Uno / Nano (ATmega328P)',
      category: 'Green Energy & Physics',
    },
  ];

  const handleSelectPreset = (preset: typeof presetIdeas[0]) => {
    setPrompt(preset.prompt);
    setPlatform(preset.platform);
    setCategory(preset.category);
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      setError('Please describe your project kit idea or choose a preset.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setProposal(null);
      setSaveSuccess(false);

      const inventoryList = products.map((p) => ({
        name: p.name,
        price: p.price,
        inStock: p.stock > 0,
      }));

      const data = await apiRequest<any>('/api/admin/ai-generate-project-proposal', {
        method: 'POST',
        authRequired: true,
        body: JSON.stringify({
          prompt,
          selectedClass,
          difficulty: selectedDifficulty,
          platform,
          sensorRequirements,
          actuatorRequirements,
          estimatedBuildTime,
          budget,
          category,
          constraints,
          safetyRequirements,
          additionalInstructions,
          inventoryComponents: inventoryList,
        }),
      });
      setProposal(data);
      setActiveTab('overview');
    } catch (err: any) {
      console.error('AI Project Generation failed:', err);
      setError(err.message || 'Failed to generate proposal.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerateSection = async (sectionKey: string) => {
    if (!proposal) return;
    try {
      setRegenLoading(true);
      setError(null);

      const projectContext = {
        title: proposal.projectInformation?.title || proposal.projectOverview?.title,
        targetAge: proposal.projectInformation?.targetAge || selectedClass,
        difficulty: proposal.projectInformation?.difficulty || selectedDifficulty,
        microcontroller: proposal.hardwareArchitecture?.microcontroller || platform,
        description: proposal.projectInformation?.description || proposal.projectOverview?.description,
      };

      const updatedPart = await apiRequest<any>('/api/admin/ai-regenerate-section', {
        method: 'POST',
        authRequired: true,
        body: JSON.stringify({
          section: sectionKey,
          projectContext,
          customInstruction: regenInstruction,
        }),
      });
      setProposal((prev: any) => ({
        ...prev,
        ...updatedPart,
      }));
      setRegenSection(null);
      setRegenInstruction('');
    } catch (err: any) {
      console.error('Section regeneration failed:', err);
      setError(err.message || 'Failed to regenerate section.');
    } finally {
      setRegenLoading(false);
    }
  };

  const handleSaveDraft = async (includeCurriculum: boolean = true) => {
    if (!proposal) return;
    try {
      setSaving(true);
      setError(null);

      const info = proposal.projectInformation || proposal.projectOverview || {};
      const cost = proposal.costEstimation || proposal.pricingAndCost || {};
      const bom = proposal.billOfMaterials?.requiredComponents || proposal.kitContents || [];
      const specs = proposal.marketplaceContent?.specifications || proposal.specifications || [];
      const curriculum = proposal.learningCurriculum || proposal.learningPlan || [];

      // Create unified Project Kit in public.products (product_type='kit', DRAFT status)
      // Server auto-syncs the matching public.projects Digital Lab row cleanly.
      const title = info.title || 'Untitled STEM Kit';
      const safeSlug = sanitizeProductSlugForWrite(info.slug, title) || `kit-${Date.now()}`;
      const coverUrl =
        info.coverImage ||
        'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=800&auto=format&fit=crop&q=80';

      const kitProductPayload: any = {
        name: title,
        slug: safeSlug,
        shortDescription: info.shortDescription || info.tagline || '',
        description: info.description || '',
        thumbnail: coverUrl,
        images: [coverUrl],
        difficulty: info.difficulty || selectedDifficulty,
        estimatedBuildTime: info.estimatedBuildTime || estimatedBuildTime,
        recommendedClass: info.targetAge || selectedClass,
        categoryName: info.category || category,
        status: 'draft', // NEVER AUTO PUBLISH
        price: Number(cost.suggestedRetailPrice || cost.recommendedRetailPrice) || 1999,
        compareAtPrice: Number(cost.compareAtPrice) || 2499,
        stock: 15,
        sku: `CL-KIT-${title.substring(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'STEM'}-${Math.floor(100 + Math.random() * 900)}`,
        productType: 'kit',
        product_type: 'kit',
        linkedProjectSlug: safeSlug,
        projectSlug: safeSlug,
        includedItems: bom.map((k: any) => `${k.quantity || 1}x ${k.name}`),
        learningOutcomes: info.skillsLearned || proposal.learningObjectives || [],
        kitContents: bom.map((k: any) => ({
          name: k.name,
          quantity: k.quantity || 1,
          description: k.purpose || k.description || '',
          isIncluded: k.isRequired !== false,
          estimatedUnitCost: k.estimatedUnitCost || 0,
        })),
        specifications: specs,
        learningObjectives: info.skillsLearned || proposal.learningObjectives || [],
        safetyNotes: proposal.safety?.ageAppropriateGuidance || proposal.safetyNotes || '',
        labEnabled: includeCurriculum,
        modules: includeCurriculum ? curriculum : [],
      };

      const newProductId = await productService.createProduct(kitProductPayload);
      const ensured = await productService.ensureKitProject(newProductId);
      const newProjectId = ensured.projectId;

      if (includeCurriculum && newProjectId && curriculum.length > 0) {
        await learningService.saveProjectModules(newProjectId, curriculum);
      }

      setSaveSuccess(true);
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1200);
    } catch (err: any) {
      console.error('Error saving AI project draft:', err);
      setError(err.message || 'Failed to save project draft to Supabase.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyJson = () => {
    if (!proposal) return;
    navigator.clipboard.writeText(JSON.stringify(proposal, null, 2));
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const handleDownloadJson = () => {
    if (!proposal) return;
    const blob = new Blob([JSON.stringify(proposal, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${proposal.projectInformation?.slug || 'project-kit'}-draft.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: { key: TabKey; label: string; icon: any }[] = [
    { key: 'overview', label: '1. Overview & Specs', icon: Layers },
    { key: 'technical', label: '2. Technical Architecture', icon: Cpu },
    { key: 'bom', label: `3. BOM (${(proposal?.billOfMaterials?.requiredComponents?.length || proposal?.kitContents?.length) || 0})`, icon: Boxes },
    { key: 'cost', label: '4. Cost & Pricing', icon: IndianRupee },
    { key: 'circuit', label: '5. Circuit & Pins', icon: Zap },
    { key: 'software', label: '6. Code & Logic', icon: Code2 },
    { key: 'build_plan', label: '7. Assembly Plan', icon: Wrench },
    { key: 'testing', label: '8. QA & Testing', icon: CheckSquare },
    { key: 'troubleshooting', label: '9. Diagnostics', icon: AlertTriangle },
    { key: 'safety', label: '10. Safety & Lab', icon: ShieldAlert },
    { key: 'curriculum', label: `11. Curriculum (${(proposal?.learningCurriculum?.length || proposal?.learningPlan?.length) || 0})`, icon: BookOpen },
    { key: 'viva', label: '12. Viva Voce Q&A', icon: HelpCircle },
    { key: 'submission', label: '13. Submission Rubric', icon: FileText },
    { key: 'marketplace', label: '14. Store Listing', icon: ShoppingBag },
    { key: 'raw_json', label: '15. Raw JSON', icon: Download },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="CraftoLearn — AI Project Creator V2 (Admin Studio)"
      size="2xl"
    >
      <div className="space-y-6">
        {/* Banner with core principle */}
        <div className="p-4 border border-stone-200 bg-stone-50 rounded-xl flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-stone-900 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Bot className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-xs font-bold text-stone-900">CraftoLearn Project Architect V2</h4>
                <span className="px-2 py-0.5 bg-amber-100 text-amber-900 text-[10px] font-extrabold rounded-md uppercase tracking-wider">
                  AI Assists. Admin Decides.
                </span>
              </div>
              <p className="text-[11px] text-stone-600 leading-relaxed mt-0.5">
                Generate production-ready STEM project proposals with verified bill of materials, circuit schedules, draft firmware, multi-phase assembly guides, and a complete 9-module digital curriculum.
              </p>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* INPUT STAGE                                                               */}
        {/* ========================================================================= */}
        {!proposal && (
          <div className="space-y-5">
            {/* Presets */}
            <div>
              <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block mb-2">
                Quick Project Templates
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {presetIdeas.map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className="p-2.5 text-left border border-stone-200 hover:border-stone-400 bg-white hover:bg-stone-50 rounded-xl transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-900 group-hover:text-stone-950">
                        {preset.title}
                      </span>
                      <span className="text-[10px] text-stone-500">{preset.platform.split(' ')[0]}</span>
                    </div>
                    <p className="text-[10px] text-stone-500 line-clamp-1 mt-0.5">{preset.prompt}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Core Prompt */}
            <div>
              <label className="block text-xs font-bold text-stone-900 mb-1.5">
                Physical STEM Kit Idea & Educational Goal *
              </label>
              <textarea
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. 2-Wheel autonomous obstacle avoidance robot using ultrasonic distance sensing and L298N H-Bridge dual motor driver for Class 8-10 students. Must include complete acrylic chassis, motors, wheel mounts, and breadboard circuit."
                className="w-full p-3 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 placeholder:text-stone-400 focus:outline-hidden focus:ring-2 focus:ring-stone-900"
              />
            </div>

            {/* Hardware & Target Matrix */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-stone-800 mb-1">Target Group</label>
                <select
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="w-full p-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:ring-2 focus:ring-stone-900"
                >
                  <option value="Class 4 - 6 (Age 9 - 11)">Class 4 - 6 (Age 9 - 11)</option>
                  <option value="Class 7 - 9 (Age 12 - 14)">Class 7 - 9 (Age 12 - 14)</option>
                  <option value="Class 8 - 10 (Age 13+)">Class 8 - 10 (Age 13+)</option>
                  <option value="Class 10 - 12 (Age 15 - 18)">Class 10 - 12 (Age 15 - 18)</option>
                  <option value="Engineering & Maker (Age 18+)">Engineering & Maker (Age 18+)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-800 mb-1">Difficulty</label>
                <select
                  value={selectedDifficulty}
                  onChange={(e) => setSelectedDifficulty(e.target.value as any)}
                  className="w-full p-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:ring-2 focus:ring-stone-900"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-800 mb-1">Hardware / Microcontroller</label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="w-full p-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:ring-2 focus:ring-stone-900"
                >
                  <option value="Arduino Uno / Nano (ATmega328P)">Arduino Uno / Nano (ATmega328P)</option>
                  <option value="ESP32 Wi-Fi + Bluetooth (30-Pin NodeMCU)">ESP32 Wi-Fi + Bluetooth (NodeMCU)</option>
                  <option value="Raspberry Pi Pico (RP2040 Dual ARM)">Raspberry Pi Pico (RP2040)</option>
                  <option value="STM32 BluePill (ARM Cortex-M3)">STM32 BluePill (ARM Cortex-M3)</option>
                  <option value="8051 / AT89S52 Microcontroller">8051 / AT89S52 Microcontroller</option>
                  <option value="Discrete Electronics (555 Timer / Op-Amp)">Discrete Electronics (555 Timer)</option>
                </select>
              </div>
            </div>

            {/* Additional parameters */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-stone-800 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full p-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:ring-2 focus:ring-stone-900"
                >
                  <option value="Robotics & Automation">Robotics & Automation</option>
                  <option value="IoT & Smart Systems">IoT & Smart Systems</option>
                  <option value="Green Energy & Physics">Green Energy & Physics</option>
                  <option value="AI & Electronics">AI & Electronics</option>
                  <option value="Wearables & Bio-Sensing">Wearables & Bio-Sensing</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-800 mb-1">Estimated Assembly Time</label>
                <select
                  value={estimatedBuildTime}
                  onChange={(e) => setEstimatedBuildTime(e.target.value)}
                  className="w-full p-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:ring-2 focus:ring-stone-900"
                >
                  <option value="1 - 2 Hours">1 - 2 Hours</option>
                  <option value="2 - 3 Hours">2 - 3 Hours</option>
                  <option value="3 - 5 Hours">3 - 5 Hours</option>
                  <option value="Multi-day Workshop">Multi-day Workshop</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-stone-800 mb-1">Target Budget (INR)</label>
                <input
                  type="number"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="2500"
                  className="w-full p-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:ring-2 focus:ring-stone-900"
                />
              </div>
            </div>

            {/* Constraints & Safety */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-stone-800 mb-1">Build Constraints / Notes</label>
                <input
                  type="text"
                  value={constraints}
                  onChange={(e) => setConstraints(e.target.value)}
                  placeholder="e.g. No soldering, plug-and-play jumper cables, acrylic frame"
                  className="w-full p-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:ring-2 focus:ring-stone-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-stone-800 mb-1">Safety Requirements</label>
                <input
                  type="text"
                  value={safetyRequirements}
                  onChange={(e) => setSafetyRequirements(e.target.value)}
                  placeholder="e.g. 5V-9V DC max, no hazardous chemical batteries"
                  className="w-full p-2.5 text-xs border border-stone-200 rounded-xl bg-white text-stone-900 focus:ring-2 focus:ring-stone-900"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 border border-rose-200 bg-rose-50 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-2">
              <button
                type="button"
                disabled={loading || !prompt.trim()}
                onClick={handleGenerate}
                className="w-full py-3.5 px-4 bg-stone-900 hover:bg-stone-800 active:bg-black text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                    <span>Architecting Comprehensive STEM Kit Proposal & Curriculum...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>Generate Complete STEM Project Proposal (V2)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* PROPOSAL PREVIEW & EDITING STUDIO                                        */}
        {/* ========================================================================= */}
        {proposal && (
          <div className="space-y-5">
            {/* Top Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-stone-100 rounded-xl border border-stone-200">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 bg-amber-200 text-amber-900 text-[10px] font-extrabold rounded-md uppercase">
                  DRAFT STATE
                </span>
                <h3 className="text-xs font-bold text-stone-900 truncate max-w-xs">
                  {proposal.projectInformation?.title || proposal.projectOverview?.title}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-stone-50 text-stone-700 border border-stone-200 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors"
                  title="Copy full JSON structure"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copySuccess ? 'Copied!' : 'Copy JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-stone-50 text-stone-700 border border-stone-200 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors"
                  title="Download JSON file"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export</span>
                </button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-stone-200 gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-stone-900 text-white shadow-xs'
                        : 'text-stone-600 hover:bg-stone-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: OVERVIEW & SPECS */}
            {activeTab === 'overview' && (
              <div className="space-y-4">
                <div className="p-4 border border-stone-200 bg-white rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      {proposal.projectInformation?.category || proposal.projectOverview?.category}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRegenSection('marketplace')}
                      className="text-[11px] font-bold text-stone-600 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> Regenerate Overview
                    </button>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-stone-400 uppercase">Kit Title</label>
                    <input
                      type="text"
                      value={proposal.projectInformation?.title || proposal.projectOverview?.title || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProposal((prev: any) => ({
                          ...prev,
                          projectInformation: { ...prev.projectInformation, title: val },
                          projectOverview: { ...prev.projectOverview, title: val },
                        }));
                      }}
                      className="w-full text-sm font-extrabold text-stone-900 p-2 border border-stone-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-stone-400 uppercase">Tagline / Short Summary</label>
                    <input
                      type="text"
                      value={proposal.projectInformation?.tagline || proposal.projectInformation?.shortDescription || proposal.projectOverview?.shortDescription || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProposal((prev: any) => ({
                          ...prev,
                          projectInformation: { ...prev.projectInformation, tagline: val, shortDescription: val },
                          projectOverview: { ...prev.projectOverview, shortDescription: val },
                        }));
                      }}
                      className="w-full text-xs text-stone-700 p-2 border border-stone-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-stone-400 uppercase">Full Description</label>
                    <textarea
                      rows={3}
                      value={proposal.projectInformation?.description || proposal.projectOverview?.description || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProposal((prev: any) => ({
                          ...prev,
                          projectInformation: { ...prev.projectInformation, description: val },
                          projectOverview: { ...prev.projectOverview, description: val },
                        }));
                      }}
                      className="w-full text-xs text-stone-700 p-2 border border-stone-200 rounded-lg leading-relaxed"
                    />
                  </div>

                  {proposal.projectInformation?.problemStatement && (
                    <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1">
                      <span className="text-[10px] font-bold text-stone-500 uppercase">Real-World Engineering Challenge</span>
                      <p className="text-xs text-stone-700">{proposal.projectInformation.problemStatement}</p>
                    </div>
                  )}

                  {/* Key Skills */}
                  {proposal.projectInformation?.skillsLearned && (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[10px] font-bold text-stone-500 uppercase">Core Skills Learned</span>
                      <div className="flex flex-wrap gap-1.5">
                        {proposal.projectInformation.skillsLearned.map((skill: string, i: number) => (
                          <span key={i} className="px-2.5 py-1 bg-stone-100 text-stone-800 text-xs font-semibold rounded-lg border border-stone-200">
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: TECHNICAL ARCHITECTURE */}
            {activeTab === 'technical' && (
              <div className="space-y-4">
                <div className="p-4 border border-stone-200 bg-white rounded-xl space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <Cpu className="w-4 h-4 text-stone-700" />
                      Physics & Electronics Working Principles
                    </h4>
                  </div>

                  <div className="p-3 bg-stone-50 rounded-lg border border-stone-200">
                    <span className="text-[10px] font-bold text-stone-400 uppercase block mb-1">How It Works</span>
                    <p className="text-xs text-stone-700 leading-relaxed">
                      {proposal.technicalOverview?.howItWorks || 'System utilizes closed-loop sensor sampling and digital outputs to respond to environment.'}
                    </p>
                  </div>

                  {proposal.technicalOverview?.systemArchitecture && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1">
                        <span className="text-[10px] font-bold text-emerald-800 uppercase block">1. Input Transducers</span>
                        <p className="text-xs text-stone-700">{proposal.technicalOverview.systemArchitecture.input}</p>
                      </div>
                      <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1">
                        <span className="text-[10px] font-bold text-blue-800 uppercase block">2. Microcontroller Core</span>
                        <p className="text-xs text-stone-700">{proposal.technicalOverview.systemArchitecture.processing}</p>
                      </div>
                      <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1">
                        <span className="text-[10px] font-bold text-teal-800 uppercase block">3. Physical Actuators</span>
                        <p className="text-xs text-stone-700">{proposal.technicalOverview.systemArchitecture.output}</p>
                      </div>
                      <div className="p-3 bg-stone-50 rounded-lg border border-stone-200 space-y-1">
                        <span className="text-[10px] font-bold text-amber-800 uppercase block">4. Control Algorithm</span>
                        <p className="text-xs text-stone-700">{proposal.technicalOverview.systemArchitecture.controlLogic}</p>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div className="p-3 border border-stone-200 rounded-lg">
                      <span className="text-[10px] font-bold text-stone-400 uppercase block">Power Supply Requirements</span>
                      <span className="text-xs font-bold text-stone-800">
                        {proposal.hardwareArchitecture?.powerRequirements || proposal.hardwareArchitecture?.powerSupply || '5V DC Logic / 7.4V DC Motors'}
                      </span>
                    </div>
                    <div className="p-3 border border-stone-200 rounded-lg">
                      <span className="text-[10px] font-bold text-stone-400 uppercase block">Electrical Considerations</span>
                      <span className="text-xs text-stone-700">
                        {proposal.hardwareArchitecture?.electricalConsiderations || 'Decouple motor inductive surges with bypass capacitors.'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: BOM */}
            {activeTab === 'bom' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-stone-600">
                    Physical components required to assemble the complete kit.
                  </span>
                  <button
                    type="button"
                    onClick={() => setRegenSection('bom')}
                    className="text-[11px] font-bold text-stone-600 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Regenerate BOM
                  </button>
                </div>

                <div className="overflow-x-auto border border-stone-200 rounded-xl bg-white">
                  <table className="w-full text-left text-xs text-stone-600">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-700 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="py-2.5 px-3">Component Name</th>
                        <th className="py-2.5 px-3">Qty</th>
                        <th className="py-2.5 px-3">Engineering Purpose</th>
                        <th className="py-2.5 px-3">Est. Cost</th>
                        <th className="py-2.5 px-3">Inventory Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {(proposal.billOfMaterials?.requiredComponents || proposal.kitContents || []).map((item: any, idx: number) => (
                        <tr key={idx} className="hover:bg-stone-50">
                          <td className="py-2.5 px-3 font-bold text-stone-900">
                            {item.name}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-stone-700">
                            {item.quantity}
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-stone-600">
                            {item.purpose || item.description}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-stone-800">
                            ₹{item.estimatedUnitCost || 0}
                          </td>
                          <td className="py-2.5 px-3">
                            {item.status === 'in_inventory' ? (
                              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-md border border-emerald-200">
                                In Inventory
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-amber-50 text-amber-800 text-[10px] font-bold rounded-md border border-amber-200">
                                New Component
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 4: COST & PRICING */}
            {activeTab === 'cost' && (
              <div className="space-y-4">
                <div className="p-4 border border-stone-200 bg-white rounded-xl space-y-4">
                  <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                    <IndianRupee className="w-4 h-4 text-emerald-700" />
                    Kit Financial Modeling & Commercial Margins
                  </h4>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
                      <span className="text-[10px] font-bold text-stone-400 block uppercase">Est. Components</span>
                      <span className="text-sm font-bold text-stone-900">
                        ₹{proposal.costEstimation?.estimatedComponentCost || proposal.pricingAndCost?.estimatedComponentCost || 0}
                      </span>
                    </div>

                    <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
                      <span className="text-[10px] font-bold text-stone-400 block uppercase">Packaging & Misc</span>
                      <span className="text-sm font-bold text-stone-900">
                        ₹{(proposal.costEstimation?.estimatedPackagingCost || 150) + (proposal.costEstimation?.estimatedMiscCost || 90)}
                      </span>
                    </div>

                    <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                      <span className="text-[10px] font-bold text-emerald-700 block uppercase">Suggested Retail</span>
                      <span className="text-base font-extrabold text-emerald-900">
                        ₹{proposal.costEstimation?.suggestedRetailPrice || proposal.pricingAndCost?.recommendedRetailPrice || 1999}
                      </span>
                    </div>

                    <div className="p-3 bg-stone-50 rounded-xl border border-stone-200">
                      <span className="text-[10px] font-bold text-stone-400 block uppercase">Gross Margin</span>
                      <span className="text-sm font-bold text-emerald-700">
                        {proposal.costEstimation?.estimatedGrossMarginPercent || proposal.pricingAndCost?.marginPercent || 48}%
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-stone-500 italic">
                    {proposal.costEstimation?.costDisclaimer || 'AI-estimated financial breakdown for development planning. Supplier quotes and actual BOM costs must be reviewed by Admin.'}
                  </p>
                </div>
              </div>
            )}

            {/* TAB 5: CIRCUIT & PINS */}
            {activeTab === 'circuit' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-500" />
                    <span className="text-xs font-bold text-stone-900">Schematic & DuPont Pinout Schedule</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRegenSection('circuit')}
                    className="text-[11px] font-bold text-stone-600 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Regenerate Circuit Plan
                  </button>
                </div>

                <div className="overflow-x-auto border border-stone-200 rounded-xl bg-white">
                  <table className="w-full text-left text-xs text-stone-600">
                    <thead className="bg-stone-50 border-b border-stone-200 text-stone-700 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="py-2.5 px-3">From Component</th>
                        <th className="py-2.5 px-3">From Pin</th>
                        <th className="py-2.5 px-3">To Component</th>
                        <th className="py-2.5 px-3">To Pin</th>
                        <th className="py-2.5 px-3">Signal Purpose / Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 font-mono text-[11px]">
                      {(proposal.circuitPlan?.pinConnections || []).map((pin: any, idx: number) => (
                        <tr key={idx} className="hover:bg-stone-50">
                          <td className="py-2 px-3 font-sans font-bold text-stone-900">{pin.fromComponent}</td>
                          <td className="py-2 px-3 text-amber-700 font-bold">{pin.fromPin}</td>
                          <td className="py-2 px-3 font-sans text-stone-700">{pin.toComponent}</td>
                          <td className="py-2 px-3 text-blue-700 font-bold">{pin.toPin}</td>
                          <td className="py-2 px-3 font-sans text-stone-600">{pin.purpose || pin.notes || 'Signal line'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {proposal.circuitPlan?.powerConsiderations && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1">
                    <span className="font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" /> Power Precautions
                    </span>
                    <p>{proposal.circuitPlan.powerConsiderations}</p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 6: SOFTWARE & FIRMWARE */}
            {activeTab === 'software' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold text-stone-900">Embedded Firmware Architecture</span>
                    <span className="px-2 py-0.5 bg-amber-100 text-amber-900 text-[10px] font-bold rounded">
                      {proposal.softwarePlan?.verificationStatus || 'TEST REQUIRED'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRegenSection('code')}
                    className="text-[11px] font-bold text-stone-600 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Regenerate Code
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-stone-600">
                    <span><strong>Platform:</strong> {proposal.softwarePlan?.programmingPlatform || 'Arduino C++'}</span>
                    <span><strong>Libraries:</strong> {proposal.softwarePlan?.requiredLibraries?.join(', ') || 'Arduino.h'}</span>
                  </div>

                  <div className="p-3 bg-stone-900 rounded-xl border border-stone-800 text-stone-200 font-mono text-xs max-h-80 overflow-y-auto space-y-2">
                    <pre className="text-emerald-400 whitespace-pre-wrap">{proposal.softwarePlan?.draftCode || '// No draft code generated'}</pre>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 7: BUILD PLAN */}
            {activeTab === 'build_plan' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-stone-600">
                    Step-by-step physical assembly workflow for student makers.
                  </span>
                  <button
                    type="button"
                    onClick={() => setRegenSection('buildPlan')}
                    className="text-[11px] font-bold text-stone-600 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Regenerate Assembly Plan
                  </button>
                </div>

                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {(proposal.buildPlan?.phases || []).map((phase: any, pIdx: number) => (
                    <div key={pIdx} className="p-3.5 border border-stone-200 bg-white rounded-xl space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-stone-900 text-white text-[10px] font-bold flex items-center justify-center">
                          {phase.phaseNumber || pIdx + 1}
                        </span>
                        <h4 className="text-xs font-bold text-stone-900">{phase.title}</h4>
                      </div>
                      <p className="text-[11px] text-stone-600">{phase.objective}</p>

                      {phase.steps?.map((st: any, sIdx: number) => (
                        <div key={sIdx} className="p-2.5 bg-stone-50 rounded-lg text-xs space-y-1">
                          <span className="font-semibold text-stone-800 block">Step {st.stepNumber || sIdx + 1}: {st.instruction}</span>
                          {st.expectedResult && <span className="text-[11px] text-emerald-700 block">✓ Expected: {st.expectedResult}</span>}
                          {st.commonMistake && <span className="text-[11px] text-rose-700 block">⚠️ Common Mistake: {st.commonMistake}</span>}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 8: QA & TESTING */}
            {activeTab === 'testing' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-900">Quality Assurance & Sensor Calibration Checkpoints</span>
                  <button
                    type="button"
                    onClick={() => setRegenSection('testing')}
                    className="text-[11px] font-bold text-stone-600 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Regenerate QA Plan
                  </button>
                </div>

                <div className="space-y-2.5">
                  {(proposal.testingPlan?.checklist || []).map((chk: any, idx: number) => (
                    <div key={idx} className="p-3 bg-white border border-stone-200 rounded-xl space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-stone-900">{chk.testName}</span>
                        <span className="px-2 py-0.5 bg-stone-100 text-stone-700 text-[10px] font-mono rounded">
                          {chk.targetComponent}
                        </span>
                      </div>
                      <p className="text-stone-600"><strong>Procedure:</strong> {chk.procedure}</p>
                      <p className="text-emerald-700"><strong>Expected Behavior:</strong> {chk.expectedResult}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 9: TROUBLESHOOTING */}
            {activeTab === 'troubleshooting' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-900">Systematic Fault Isolation & Diagnostics</span>
                  <button
                    type="button"
                    onClick={() => setRegenSection('troubleshooting')}
                    className="text-[11px] font-bold text-stone-600 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Regenerate Diagnostics
                  </button>
                </div>

                <div className="space-y-2.5">
                  {(proposal.troubleshooting?.items || []).map((item: any, idx: number) => (
                    <div key={idx} className="p-3 bg-white border border-stone-200 rounded-xl space-y-1.5 text-xs">
                      <div className="flex items-center gap-1.5 text-rose-800 font-bold">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Problem: {item.problem}</span>
                      </div>
                      <div className="pl-5 space-y-1 text-[11px] text-stone-600">
                        <p><strong>Possible Cause:</strong> {item.possibleCause}</p>
                        {item.whatToCheck && <p><strong>What to Measure/Check:</strong> {item.whatToCheck}</p>}
                        <p className="text-emerald-700"><strong>Suggested Fix:</strong> {item.suggestedFix || item.solution}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 10: SAFETY & LAB */}
            {activeTab === 'safety' && (
              <div className="space-y-4">
                <div className="p-4 border border-stone-200 bg-white rounded-xl space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-stone-900 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-amber-600" />
                      Classroom & Maker Lab Safety Guidelines
                    </span>
                    <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 text-[10px] font-bold rounded">
                      {proposal.safety?.verificationStatus || 'REVIEW'}
                    </span>
                  </div>

                  <div className="space-y-2 pt-2">
                    <div className="p-2.5 bg-stone-50 rounded-lg">
                      <span className="font-bold text-stone-800 block mb-0.5">Electrical & Voltage Precautions</span>
                      <p className="text-stone-600">{proposal.safety?.electricalRisks || 'Low DC voltage only.'}</p>
                    </div>

                    <div className="p-2.5 bg-stone-50 rounded-lg">
                      <span className="font-bold text-stone-800 block mb-0.5">Thermal & Actuator Hazards</span>
                      <p className="text-stone-600">{proposal.safety?.heatRisks || 'Driver heatsink warmth during stall.'}</p>
                    </div>

                    <div className="p-2.5 bg-stone-50 rounded-lg">
                      <span className="font-bold text-stone-800 block mb-0.5">Age-Appropriate Supervision</span>
                      <p className="text-stone-600">{proposal.safety?.ageAppropriateGuidance || 'Recommended under mentor supervision.'}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 11: CURRICULUM */}
            {activeTab === 'curriculum' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-stone-600">
                    Complete 9-module digital curriculum structured for the CraftoLearn Learning Lab.
                  </span>
                  <button
                    type="button"
                    onClick={() => setRegenSection('curriculum')}
                    className="text-[11px] font-bold text-stone-600 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Regenerate Curriculum
                  </button>
                </div>

                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {(proposal.learningCurriculum || proposal.learningPlan || []).map((mod: any, idx: number) => (
                    <div key={idx} className="p-3.5 border border-stone-200 bg-white rounded-xl space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-md bg-stone-900 text-white text-[10px] font-bold flex items-center justify-center">
                            {mod.order || idx + 1}
                          </span>
                          <h4 className="text-xs font-bold text-stone-900">{mod.title}</h4>
                        </div>
                        <span className="px-2 py-0.5 bg-stone-100 text-stone-600 text-[10px] font-bold rounded uppercase">
                          {mod.type}
                        </span>
                      </div>

                      <p className="text-[11px] text-stone-600 leading-relaxed">
                        {mod.content}
                      </p>

                      {mod.steps && mod.steps.length > 0 && (
                        <div className="p-2 bg-stone-50 rounded-lg text-[11px] space-y-1">
                          <span className="font-bold text-stone-700 block">Steps ({mod.steps.length}):</span>
                          {mod.steps.map((s: any, sI: number) => (
                            <div key={sI} className="text-stone-600">
                              • <strong>{s.title}:</strong> {s.instruction}
                            </div>
                          ))}
                        </div>
                      )}

                      {mod.code && (
                        <div className="p-2 bg-stone-950 text-emerald-400 rounded-lg text-[10px] font-mono max-h-20 overflow-y-auto">
                          <code>{mod.code.substring(0, 180)}...</code>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 12: VIVA VOCE */}
            {activeTab === 'viva' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-900">Viva Voce & Conceptual Knowledge Evaluation</span>
                  <button
                    type="button"
                    onClick={() => setRegenSection('viva')}
                    className="text-[11px] font-bold text-stone-600 hover:text-stone-900 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Regenerate Viva Questions
                  </button>
                </div>

                <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                  {(proposal.vivaQuestions?.items || []).map((v: any, idx: number) => (
                    <div key={idx} className="p-3.5 bg-white border border-stone-200 rounded-xl space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-stone-900">Q{idx + 1}: {v.question}</span>
                        {v.category && (
                          <span className="px-2 py-0.5 bg-stone-100 text-stone-700 text-[10px] font-bold rounded">
                            {v.category}
                          </span>
                        )}
                      </div>
                      <p className="text-stone-700 bg-stone-50 p-2.5 rounded-lg leading-relaxed">
                        <strong>Expected Answer:</strong> {v.answer}
                      </p>
                      {v.concept && (
                        <span className="text-[10px] text-stone-500 font-semibold block">
                          Key Concept: {v.concept}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 13: SUBMISSION RUBRIC */}
            {activeTab === 'submission' && (
              <div className="space-y-4">
                <div className="p-4 border border-stone-200 bg-white rounded-xl space-y-3 text-xs">
                  <span className="font-bold text-stone-900 flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-[#0F766E]" />
                    Student Project Submission & Verified Certificate Rubric
                  </span>

                  <div className="p-3 bg-stone-50 rounded-lg space-y-1">
                    <span className="font-bold text-stone-800 block">Submission Instructions</span>
                    <p className="text-stone-600">{proposal.submissionRequirements?.instructions || 'Upload demo video and circuit photos.'}</p>
                  </div>

                  <div className="space-y-1.5 pt-2">
                    <span className="font-bold text-stone-800 block">Mentor Evaluation Rubric</span>
                    {(proposal.submissionRequirements?.evaluationRubric || []).map((rub: string, idx: number) => (
                      <div key={idx} className="p-2 bg-stone-50 border border-stone-200 rounded-lg text-stone-700">
                        {rub}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 14: MARKETPLACE STORE LISTING */}
            {activeTab === 'marketplace' && (
              <div className="space-y-4">
                <div className="p-4 border border-stone-200 bg-white rounded-xl space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-stone-900 flex items-center gap-1.5">
                      <ShoppingBag className="w-4 h-4 text-emerald-600" />
                      E-Commerce Storefront Kit Presentation
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <span className="text-[10px] font-bold text-stone-400 uppercase">Product Page Title</span>
                      <p className="font-bold text-stone-900">{proposal.marketplaceContent?.productTitle || proposal.projectInformation?.title}</p>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-stone-400 uppercase">Key Features (Bullet Points)</span>
                      <ul className="list-disc pl-4 space-y-1 text-stone-700 mt-1">
                        {(proposal.marketplaceContent?.keyFeatures || []).map((feat: string, i: number) => (
                          <li key={i}>{feat}</li>
                        ))}
                      </ul>
                    </div>

                    {proposal.marketplaceContent?.faqSuggestions && (
                      <div className="space-y-2 pt-2">
                        <span className="text-[10px] font-bold text-stone-400 uppercase">Student / Parent FAQs</span>
                        {proposal.marketplaceContent.faqSuggestions.map((faq: any, i: number) => (
                          <div key={i} className="p-2.5 bg-stone-50 rounded-lg space-y-1">
                            <span className="font-bold text-stone-800 block">Q: {faq.question}</span>
                            <p className="text-stone-600 text-[11px]">A: {faq.answer}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 15: RAW JSON */}
            {activeTab === 'raw_json' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-900">Complete AI Response Structure</span>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="text-xs font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    {copySuccess ? 'Copied!' : 'Copy to Clipboard'}
                  </button>
                </div>
                <div className="p-3 bg-stone-900 rounded-xl border border-stone-800 text-stone-300 font-mono text-xs max-h-96 overflow-y-auto">
                  <pre>{JSON.stringify(proposal, null, 2)}</pre>
                </div>
              </div>
            )}

            {/* SECTION REGENERATION MODAL */}
            {regenSection && (
              <div className="p-4 border-2 border-stone-900 bg-amber-50/50 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    Regenerate Section: {regenSection.toUpperCase()}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setRegenSection(null)}
                    className="text-xs font-bold text-stone-500 hover:text-stone-800 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                <p className="text-[11px] text-stone-600">
                  Provide custom instructions for the AI to rewrite only this section without changing the rest of your project draft.
                </p>

                <input
                  type="text"
                  value={regenInstruction}
                  onChange={(e) => setRegenInstruction(e.target.value)}
                  placeholder="e.g. Include I2C OLED display readouts and non-blocking sensor acquisition cadence"
                  className="w-full p-2.5 text-xs border border-stone-300 bg-white rounded-lg text-stone-900 focus:ring-2 focus:ring-stone-900"
                />

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={regenLoading}
                    onClick={() => handleRegenerateSection(regenSection)}
                    className="px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {regenLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                        <span>Regenerating {regenSection}...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                        <span>Execute Targeted Regeneration</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 border border-rose-200 bg-rose-50 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {saveSuccess && (
              <div className="p-3 border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Saved successfully as Draft! Admin can now review and publish.</span>
              </div>
            )}

            {/* Actions Footer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-stone-200">
              <button
                type="button"
                onClick={() => setProposal(null)}
                className="text-xs font-bold text-stone-500 hover:text-stone-800 cursor-pointer"
              >
                ← Back to Idea Prompt
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={saving || saveSuccess}
                  onClick={() => handleSaveDraft(false)}
                  className="flex-1 sm:flex-initial px-4 py-2.5 border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-bold rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                >
                  Save Physical Kit Only (Draft)
                </button>

                <button
                  type="button"
                  disabled={saving || saveSuccess}
                  onClick={() => handleSaveDraft(true)}
                  className="flex-1 sm:flex-initial px-4 py-2.5 bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-xs"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                      <span>Saving Draft...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4 text-emerald-400" />
                      <span>Save Kit + 9-Module Digital Lab (Draft)</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
