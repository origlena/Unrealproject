import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  CheckCircle2,
  Code2,
  Image as ImageIcon,
  ListChecks,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
  AlertTriangle,
  Download,
} from 'lucide-react';
import {
  GuideChecklistItem,
  GuideChecklistStep,
  GuideCodeLanguage,
  GuideCodeStep,
  GuideDiagramStep,
  GuideIntroStep,
  GuideStep,
  GuideSubmitStep,
  GuideWiringNote,
  normalizeGuideSteps,
} from '../../utils/guideSteps';
import { storageService } from '../../services/storageService';

interface AdminGuideEditorProps {
  projectTitle: string;
  projectData?: Record<string, any> | null;
  kitContents?: any[];
  saving?: boolean;
  onSave: (steps: GuideStep[]) => Promise<void>;
}

const TAB_DEFS = [
  { key: 'intro', label: '1. Intro', icon: BookOpen },
  { key: 'checklist', label: '2. Checklist', icon: ListChecks },
  { key: 'code', label: '3. Code', icon: Code2 },
  { key: 'diagram', label: '4. Diagram', icon: ImageIcon },
  { key: 'submit', label: '5. Submit', icon: Camera },
] as const;

type EditorTabKey = (typeof TAB_DEFS)[number]['key'];

function parseInTheBoxItems(raw: any): GuideChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  const parsed: GuideChecklistItem[] = [];
  for (const entry of raw) {
    if (typeof entry === 'string') {
      const clean = entry.trim();
      if (!clean) continue;
      const qtyMatch = clean.match(/^(\d+)\s*[x×]\s*(.+)$/i);
      parsed.push({
        name: qtyMatch ? qtyMatch[2].trim() : clean,
        qty: qtyMatch ? qtyMatch[1] : '1',
      });
    } else if (entry && typeof entry === 'object') {
      const name = String(entry.name || entry.title || entry.item || '').trim();
      if (!name) continue;
      parsed.push({
        name,
        qty: String(entry.qty || entry.quantity || '1').trim(),
        note: String(entry.note || entry.spec || '').trim() || undefined,
      });
    }
  }
  return parsed;
}

export const AdminGuideEditor: React.FC<AdminGuideEditorProps> = ({
  projectTitle,
  projectData,
  kitContents,
  saving = false,
  onSave,
}) => {
  const [activeTab, setActiveTab] = useState<EditorTabKey>('intro');
  const [steps, setSteps] = useState<GuideStep[]>(() => normalizeGuideSteps(projectData || {}));
  const [dirty, setDirty] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [uploadingDiagram, setUploadingDiagram] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const diagramInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSteps(normalizeGuideSteps(projectData || {}));
    setDirty(false);
    setStatusMsg(null);
  }, [projectTitle, projectData]);

  const introStep = steps[0] as GuideIntroStep;
  const checklistStep = steps[1] as GuideChecklistStep;
  const codeStep = steps[2] as GuideCodeStep;
  const diagramStep = steps[3] as GuideDiagramStep;
  const submitStep = steps[4] as GuideSubmitStep;

  const updateStep = <T extends GuideStep>(index: number, patch: Partial<T>) => {
    setSteps((prev) =>
      prev.map((step, idx) => (idx === index ? ({ ...step, ...patch } as GuideStep) : step))
    );
    setDirty(true);
    setStatusMsg(null);
  };

  const handleSave = async () => {
    try {
      setStatusMsg(null);
      await onSave(steps);
      setDirty(false);
      setStatusMsg({ type: 'ok', text: '5-step guide saved successfully.' });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Failed to save guide.' });
    }
  };

  const handleUploadDiagram = async (file?: File | null) => {
    if (!file) return;
    try {
      setUploadingDiagram(true);
      setStatusMsg(null);
      const url = await storageService.uploadImage(file, 'diagrams');
      updateStep<GuideDiagramStep>(3, { diagramImageUrl: url });
      setStatusMsg({ type: 'ok', text: 'Diagram uploaded to catalog-media/diagrams/.' });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Diagram upload failed.' });
    } finally {
      setUploadingDiagram(false);
      if (diagramInputRef.current) diagramInputRef.current.value = '';
    }
  };

  const handleUploadCover = async (file?: File | null) => {
    if (!file) return;
    try {
      setUploadingCover(true);
      setStatusMsg(null);
      const url = await storageService.uploadImage(file, 'diagrams');
      updateStep<GuideIntroStep>(0, { coverImageUrl: url });
      setStatusMsg({ type: 'ok', text: 'Cover image uploaded.' });
    } catch (err: any) {
      setStatusMsg({ type: 'err', text: err?.message || 'Cover upload failed.' });
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const handleImportKitContents = () => {
    const imported = parseInTheBoxItems(kitContents);
    if (imported.length === 0) {
      setStatusMsg({
        type: 'err',
        text: 'No "In the Box" items found on this Kit product yet. Add them in Catalog first or enter parts below.',
      });
      return;
    }
    const existingNames = new Set(checklistStep.items.map((i) => i.name.toLowerCase().trim()));
    const merged = [
      ...checklistStep.items.filter((i) => i.name.trim().length > 0),
      ...imported.filter((i) => !existingNames.has(i.name.toLowerCase().trim())),
    ];
    updateStep<GuideChecklistStep>(1, { items: merged });
    setStatusMsg({
      type: 'ok',
      text: `Imported ${imported.length} item${imported.length === 1 ? '' : 's'} from Kit's In-The-Box list.`,
    });
  };

  return (
    <div className="bg-white border border-[#EAECEB] rounded-2xl overflow-hidden">
      {/* Top Bar */}
      <div className="px-4 sm:px-6 py-4 border-b border-[#EAECEB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold text-[#111613]">
            5-Step Guide Editor · {projectTitle}
          </h3>
          <p className="text-xs text-[#647068]">
            Students follow these 5 steps in order: Intro → Checklist → Code → Diagram → Submit
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="h-9 px-4 rounded-xl bg-[#0B5D2A] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          <span>{saving ? 'Saving...' : dirty ? 'Save Guide *' : 'Save Guide'}</span>
        </button>
      </div>

      {/* 5 Step Tabs */}
      <div className="px-4 sm:px-6 py-2.5 bg-[#F5F6F5] border-b border-[#EAECEB] flex items-center gap-1.5 overflow-x-auto">
        {TAB_DEFS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0B5D2A] text-white'
                  : 'bg-white border border-[#EAECEB] text-[#647068] hover:text-[#111613]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {statusMsg && (
        <div
          className={`mx-4 sm:mx-6 mt-4 p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            statusMsg.type === 'ok'
              ? 'bg-[#EFF6FF] border-[#C6E6D0] text-[#0B5D2A]'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMsg.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Active Tab Body */}
      <div className="p-4 sm:p-6 space-y-5">
        {/* 1. INTRO */}
        {activeTab === 'intro' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#111613]">Step Title</label>
                <input
                  type="text"
                  value={introStep.title}
                  onChange={(e) => updateStep<GuideIntroStep>(0, { title: e.target.value })}
                  className="w-full h-10 px-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#111613]">Difficulty</label>
                  <select
                    value={introStep.difficulty || 'Beginner'}
                    onChange={(e) => updateStep<GuideIntroStep>(0, { difficulty: e.target.value })}
                    className="w-full h-10 px-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613] font-semibold"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#111613]">Build Time</label>
                  <input
                    type="text"
                    value={introStep.buildTime || ''}
                    onChange={(e) => updateStep<GuideIntroStep>(0, { buildTime: e.target.value })}
                    placeholder="e.g. 45 mins"
                    className="w-full h-10 px-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613]"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#111613]">Overview</label>
              <textarea
                rows={4}
                value={introStep.overview}
                onChange={(e) => updateStep<GuideIntroStep>(0, { overview: e.target.value })}
                placeholder="Write a clear, student-friendly introduction explaining what this kit builds."
                className="w-full p-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#111613]">
                What Students Will Build / Learn (one per line)
              </label>
              <textarea
                rows={3}
                value={(introStep.outcomes || []).join('\n')}
                onChange={(e) =>
                  updateStep<GuideIntroStep>(0, {
                    outcomes: e.target.value
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean),
                  })
                }
                placeholder={'Wire an ultrasonic sensor safely\nUpload Arduino distance-reading code\nTest and calibrate alarm range'}
                className="w-full p-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613]"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#111613]">Cover Image URL (Optional)</label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={introStep.coverImageUrl || ''}
                  onChange={(e) => updateStep<GuideIntroStep>(0, { coverImageUrl: e.target.value })}
                  placeholder="https://..."
                  className="flex-1 h-10 px-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613]"
                />
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleUploadCover(e.target.files?.[0])}
                />
                <button
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => coverInputRef.current?.click()}
                  className="h-10 px-4 rounded-xl border border-[#EAECEB] bg-[#F5F6F5] hover:bg-[#EAECEB] text-xs font-bold text-[#111613] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {uploadingCover ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>{uploadingCover ? 'Uploading...' : 'Upload Cover'}</span>
                </button>
              </div>
              {introStep.coverImageUrl && (
                <img
                  src={introStep.coverImageUrl}
                  alt="Guide cover preview"
                  className="h-32 w-56 object-cover rounded-xl border border-[#EAECEB] bg-[#F5F6F5]"
                />
              )}
            </div>
          </div>
        )}

        {/* 2. COMPONENT CHECKLIST */}
        {activeTab === 'checklist' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <h4 className="text-xs font-extrabold text-[#111613]">
                  Parts Included ({checklistStep.items.length})
                </h4>
                <p className="text-[11px] text-[#647068]">
                  Students tap each part to check it off before assembling.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleImportKitContents}
                  className="h-9 px-3 rounded-xl border border-[#C6E6D0] bg-[#EFF6FF] hover:bg-[#e0f0db] text-[#0B5D2A] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Import from Kit&apos;s In-The-Box</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateStep<GuideChecklistStep>(1, {
                      items: [...checklistStep.items, { name: '', qty: '1', note: '' }],
                    })
                  }
                  className="h-9 px-3 rounded-xl bg-[#0B5D2A] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Part</span>
                </button>
              </div>
            </div>

            {checklistStep.items.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-[#EAECEB] bg-[#F5F6F5] text-xs text-[#647068]">
                No parts listed yet. Click <strong>Import from Kit&apos;s In-The-Box</strong> or <strong>Add Part</strong>.
              </div>
            ) : (
              <div className="space-y-2">
                {checklistStep.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl border border-[#EAECEB] bg-[#F5F6F5]/60"
                  >
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => {
                        const next = [...checklistStep.items];
                        next[idx] = { ...next[idx], name: e.target.value };
                        updateStep<GuideChecklistStep>(1, { items: next });
                      }}
                      placeholder="Part name (e.g. HC-SR04 Ultrasonic Sensor)"
                      className="col-span-12 sm:col-span-5 h-9 px-2.5 text-xs border border-[#EAECEB] rounded-lg bg-white text-[#111613]"
                    />
                    <input
                      type="text"
                      value={item.qty || ''}
                      onChange={(e) => {
                        const next = [...checklistStep.items];
                        next[idx] = { ...next[idx], qty: e.target.value };
                        updateStep<GuideChecklistStep>(1, { items: next });
                      }}
                      placeholder="Qty"
                      className="col-span-3 sm:col-span-2 h-9 px-2.5 text-xs font-mono border border-[#EAECEB] rounded-lg bg-white text-[#111613]"
                    />
                    <input
                      type="text"
                      value={item.note || ''}
                      onChange={(e) => {
                        const next = [...checklistStep.items];
                        next[idx] = { ...next[idx], note: e.target.value };
                        updateStep<GuideChecklistStep>(1, { items: next });
                      }}
                      placeholder="Short tip (optional)"
                      className="col-span-7 sm:col-span-4 h-9 px-2.5 text-xs border border-[#EAECEB] rounded-lg bg-white text-[#111613]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = checklistStep.items.filter((_, i) => i !== idx);
                        updateStep<GuideChecklistStep>(1, { items: next });
                      }}
                      className="col-span-2 sm:col-span-1 h-9 rounded-lg border border-[#EAECEB] bg-white hover:bg-rose-50 hover:text-rose-700 text-[#647068] flex items-center justify-center cursor-pointer"
                      aria-label="Remove part"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

          </div>
        )}

        {/* 3. CODE */}
        {activeTab === 'code' && (
          <div className="space-y-4">
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-[#EAECEB] bg-[#F5F6F5] cursor-pointer">
              <div>
                <span className="block text-xs font-extrabold text-[#111613]">
                  No-coding kit (electronics-only setup)
                </span>
                <span className="block text-[11px] text-[#647068]">
                  Turn this on if students don&apos;t need to upload firmware code for this kit.
                </span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(codeStep.isNoCode)}
                onChange={(e) => updateStep<GuideCodeStep>(2, { isNoCode: e.target.checked })}
                className="w-4 h-4 accent-[#0B5D2A]"
              />
            </label>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#111613]">Language</label>
              <select
                value={codeStep.language || 'arduino'}
                onChange={(e) =>
                  updateStep<GuideCodeStep>(2, { language: e.target.value as GuideCodeLanguage })
                }
                className="w-full sm:w-64 h-10 px-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613] font-semibold"
              >
                <option value="arduino">Arduino (.ino)</option>
                <option value="cpp">C++ (.cpp)</option>
                <option value="micropython">MicroPython (.py)</option>
                <option value="text">Plain Text (.txt)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#111613]">
                Setup &amp; Upload Instructions
              </label>
              <textarea
                rows={3}
                value={codeStep.instructions || ''}
                onChange={(e) => updateStep<GuideCodeStep>(2, { instructions: e.target.value })}
                placeholder={'1. Install Arduino IDE.\n2. Select your board and COM port.\n3. Click Upload.'}
                className="w-full p-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#111613]">Sketch / Source Code</label>
              <textarea
                rows={12}
                value={codeStep.codeSnippet || ''}
                onChange={(e) => updateStep<GuideCodeStep>(2, { codeSnippet: e.target.value })}
                placeholder="// Paste the tested, working code here..."
                className="w-full p-3 text-xs font-mono border border-[#EAECEB] rounded-xl bg-[#111613] text-[#E6F4EA] leading-relaxed"
              />
            </div>
          </div>
        )}

        {/* 4. DIAGRAM (IMAGE) */}
        {activeTab === 'diagram' && (
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold text-[#111613]">
                    Wiring Diagram Image (Recommended)
                  </h4>
                  <p className="text-[11px] text-[#647068]">
                    Uploads to public <span className="font-mono">catalog-media/diagrams/</span> with fullscreen zoom &amp; pan for students.
                  </p>
                </div>

                <input
                  ref={diagramInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleUploadDiagram(e.target.files?.[0])}
                />
                <button
                  type="button"
                  disabled={uploadingDiagram}
                  onClick={() => diagramInputRef.current?.click()}
                  className="h-9 px-4 rounded-xl bg-[#0B5D2A] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {uploadingDiagram ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{uploadingDiagram ? 'Uploading...' : 'Upload Diagram Image'}</span>
                </button>
              </div>

              <input
                type="url"
                value={diagramStep.diagramImageUrl || ''}
                onChange={(e) => updateStep<GuideDiagramStep>(3, { diagramImageUrl: e.target.value })}
                placeholder="Or paste an image URL (https://...)"
                className="w-full h-10 px-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613]"
              />

              {diagramStep.diagramImageUrl ? (
                <div className="rounded-xl border border-[#EAECEB] bg-[#F5F6F5] p-2 space-y-2">
                  <img
                    src={diagramStep.diagramImageUrl}
                    alt={diagramStep.caption || 'Circuit diagram preview'}
                    className="w-full max-h-80 object-contain rounded-lg bg-white"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => updateStep<GuideDiagramStep>(3, { diagramImageUrl: '' })}
                      className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                    >
                      Remove Image
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-8 rounded-xl border border-dashed border-[#EAECEB] bg-[#F5F6F5] text-center space-y-1">
                  <ImageIcon className="w-6 h-6 text-[#647068] mx-auto opacity-60" />
                  <p className="text-xs font-bold text-[#111613]">No diagram image uploaded yet</p>
                  <p className="text-[11px] text-[#647068]">
                    Students will see &ldquo;Diagram image coming soon&rdquo; until you upload one.
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#111613]">Caption (Optional)</label>
              <input
                type="text"
                value={diagramStep.caption || ''}
                onChange={(e) => updateStep<GuideDiagramStep>(3, { caption: e.target.value })}
                placeholder="e.g. Complete wiring diagram for Arduino Uno & Ultrasonic Sensor"
                className="w-full h-10 px-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#111613]">
                Safety Check / Voltage Warning (Optional)
              </label>
              <textarea
                rows={2}
                value={diagramStep.safetyNote || ''}
                onChange={(e) => updateStep<GuideDiagramStep>(3, { safetyNote: e.target.value })}
                placeholder="e.g. Double-check GND and 5V polarity before plugging in USB power."
                className="w-full p-3 text-xs border border-amber-200 rounded-xl bg-amber-50/50 text-[#111613]"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#111613]">
                  Quick Wiring Reference Notes (Optional)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const next: GuideWiringNote[] = [
                      ...(diagramStep.wiringNotes || []),
                      { from: '', to: '', note: '' },
                    ];
                    updateStep<GuideDiagramStep>(3, { wiringNotes: next });
                  }}
                  className="text-xs font-bold text-[#0B5D2A] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Row
                </button>
              </div>
              {(diagramStep.wiringNotes || []).map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={row.from}
                    onChange={(e) => {
                      const next = [...(diagramStep.wiringNotes || [])];
                      next[idx] = { ...next[idx], from: e.target.value };
                      updateStep<GuideDiagramStep>(3, { wiringNotes: next });
                    }}
                    placeholder="From (e.g. Trig)"
                    className="col-span-4 h-9 px-2.5 text-xs font-mono border border-[#EAECEB] rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    value={row.to}
                    onChange={(e) => {
                      const next = [...(diagramStep.wiringNotes || [])];
                      next[idx] = { ...next[idx], to: e.target.value };
                      updateStep<GuideDiagramStep>(3, { wiringNotes: next });
                    }}
                    placeholder="To (e.g. D9)"
                    className="col-span-4 h-9 px-2.5 text-xs font-mono border border-[#EAECEB] rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    value={row.note || ''}
                    onChange={(e) => {
                      const next = [...(diagramStep.wiringNotes || [])];
                      next[idx] = { ...next[idx], note: e.target.value };
                      updateStep<GuideDiagramStep>(3, { wiringNotes: next });
                    }}
                    placeholder="Wire color / note"
                    className="col-span-3 h-9 px-2.5 text-xs border border-[#EAECEB] rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = (diagramStep.wiringNotes || []).filter((_, i) => i !== idx);
                      updateStep<GuideDiagramStep>(3, { wiringNotes: next });
                    }}
                    className="col-span-1 h-9 rounded-lg border border-[#EAECEB] bg-white hover:bg-rose-50 hover:text-rose-700 text-[#647068] flex items-center justify-center cursor-pointer"
                    aria-label="Remove wiring note"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. SUBMIT */}
        {activeTab === 'submit' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#C6E6D0] text-xs text-[#0B5D2A]">
              Student build photos are stored privately in <span className="font-mono font-bold">student-uploads</span> for <strong>5 days</strong> for admin verification and auto-deleted afterward.
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#111613]">Photo Submission Prompt</label>
              <textarea
                rows={3}
                value={submitStep.submissionPrompt}
                onChange={(e) => updateStep<GuideSubmitStep>(4, { submissionPrompt: e.target.value })}
                className="w-full p-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#111613]">
                Photo Tips for Students (one per line)
              </label>
              <textarea
                rows={3}
                value={(submitStep.tips || []).join('\n')}
                onChange={(e) =>
                  updateStep<GuideSubmitStep>(4, {
                    tips: e.target.value
                      .split('\n')
                      .map((l) => l.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full p-3 text-xs border border-[#EAECEB] rounded-xl bg-white text-[#111613]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
