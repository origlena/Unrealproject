import React, { useState } from 'react';
import {
  CurriculumStep,
  CurriculumStepType,
  CurriculumBomItem,
  CurriculumPinConfig,
  CurriculumCodeLanguage,
  ProjectVivaQuestion,
} from '../../types';
import { storageService } from '../../services/storageService';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  Sparkles,
  BookOpen,
  Cpu,
  Code2,
  HelpCircle,
  Camera,
  Upload,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface AdminCurriculumBuilderProps {
  projectTitle: string;
  initialSteps: CurriculumStep[];
  saving: boolean;
  onSave: (steps: CurriculumStep[]) => Promise<void>;
}

const STEP_TYPE_META: Record<
  CurriculumStepType,
  { label: string; badge: string; icon: any }
> = {
  intro: { label: 'Intro & BOM', badge: 'Step Type: Intro', icon: BookOpen },
  pin_config: { label: 'Pin Config & Wiring', badge: 'Step Type: Pin Config', icon: Cpu },
  code: { label: 'Code & Firmware', badge: 'Step Type: Code', icon: Code2 },
  testing_viva: { label: 'Testing & Viva', badge: 'Step Type: Viva', icon: HelpCircle },
  submission: { label: 'Photo Submission', badge: 'Step Type: Submission', icon: Camera },
};

function createEmptyStep(type: CurriculumStepType, order: number): CurriculumStep {
  return {
    id: `step-${type}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    order,
    stepType: type,
    title: STEP_TYPE_META[type].label,
    estimatedMinutes: type === 'pin_config' ? 25 : type === 'code' ? 20 : 10,
    contentMarkdown: '',
    ...(type === 'intro' ? { bomItems: [{ partName: '', qty: 1 }] } : {}),
    ...(type === 'pin_config'
      ? { pinConfigs: [{ fromComponent: '', fromPin: '', toBoard: 'Arduino / ESP32', toPin: '', wireColor: 'Red', voltageWarning: '' }] }
      : {}),
    ...(type === 'code' ? { codeLanguage: 'arduino' as CurriculumCodeLanguage, codeSnippet: '' } : {}),
    ...(type === 'testing_viva' ? { vivaQuestions: [{ question: '', answer: '', concept: '' }] } : {}),
    ...(type === 'submission'
      ? {
          submissionPrompt:
            'Upload 1 clear photo of your working wired hardware build (JPEG/PNG/WebP, max 1.5 MB). Photos are auto-deleted from private storage 5 days after upload.',
        }
      : {}),
  };
}

function createStandardFiveStepTemplate(projectTitle: string): CurriculumStep[] {
  const ts = Date.now();
  return [
    {
      id: `step-intro-${ts}`,
      order: 1,
      stepType: 'intro',
      title: 'Introduction & Bill of Materials',
      estimatedMinutes: 10,
      contentMarkdown: `Welcome to the ${projectTitle} Digital Lab. Unpack all components from your kit box and verify every part before wiring.`,
      bomItems: [
        { partName: 'Microcontroller Board (Arduino / ESP32)', qty: 1 },
        { partName: 'Sensor Module', qty: 1 },
        { partName: 'Jumper Wires Pack (M-M / M-F)', qty: 10 },
        { partName: 'USB Data Cable / Power Supply', qty: 1 },
      ],
    },
    {
      id: `step-pin-${ts + 1}`,
      order: 2,
      stepType: 'pin_config',
      title: 'Pin Configuration & Circuit Wiring',
      estimatedMinutes: 25,
      contentMarkdown:
        'Keep power disconnected while wiring. Verify VCC vs GND polarity and sensor voltage rating (3.3V vs 5V) before connecting USB.',
      pinConfigs: [
        {
          fromComponent: 'Sensor Module',
          fromPin: 'VCC',
          toBoard: 'Controller Board',
          toPin: '5V / 3.3V',
          wireColor: 'Red',
          voltageWarning: 'Match rated voltage (3.3V max on ESP32 GPIO).',
        },
        {
          fromComponent: 'Sensor Module',
          fromPin: 'GND',
          toBoard: 'Controller Board',
          toPin: 'GND',
          wireColor: 'Black',
          voltageWarning: 'Mandatory common ground reference.',
        },
        {
          fromComponent: 'Sensor Module',
          fromPin: 'SIG / OUT',
          toBoard: 'Controller Board',
          toPin: 'D2 / GPIO4',
          wireColor: 'Yellow',
        },
      ],
    },
    {
      id: `step-code-${ts + 2}`,
      order: 3,
      stepType: 'code',
      title: 'Firmware & Code Upload',
      estimatedMinutes: 20,
      contentMarkdown:
        'Open Arduino IDE (or Thonny for MicroPython), select the matching board & COM port, paste the sketch below, and click Upload.',
      codeLanguage: 'arduino',
      codeSnippet: `// CraftoLearn — ${projectTitle} Starter Sketch
const int SENSOR_PIN = 2;

void setup() {
  Serial.begin(9600);
  pinMode(SENSOR_PIN, INPUT);
  Serial.println("CraftoLearn Lab Ready!");
}

void loop() {
  int val = digitalRead(SENSOR_PIN);
  Serial.print("Sensor Reading: ");
  Serial.println(val);
  delay(250);
}`,
    },
    {
      id: `step-viva-${ts + 3}`,
      order: 4,
      stepType: 'testing_viva',
      title: 'Testing, Troubleshooting & Viva Prep',
      estimatedMinutes: 15,
      contentMarkdown:
        'Power on and test on a dry non-conductive surface. Practice these viva questions before uploading your final build photo.',
      vivaQuestions: [
        {
          question: 'Why must all modules share a common GND wire?',
          answer: 'A common ground establishes a single 0V reference so HIGH/LOW logic signals are read accurately.',
          concept: 'Ground Reference Potential',
        },
        {
          question: 'What happens if VCC and GND are swapped?',
          answer: 'Reverse polarity can overheat or permanently damage the board regulator and sensor IC.',
          concept: 'Circuit Safety',
        },
      ],
    },
    {
      id: `step-submit-${ts + 4}`,
      order: 5,
      stepType: 'submission',
      title: 'Final Build Photo Submission',
      estimatedMinutes: 5,
      contentMarkdown:
        'Power on your completed build and take one clear photo showing the controller board, wired sensors, and working output. Approved builds unlock your verified dual-signature certificate.',
      submissionPrompt:
        'Upload 1 clear photo of your working wired hardware build (JPEG/PNG/WebP, max 1.5 MB). Photos are stored privately for mentor review and automatically deleted 5 days after upload.',
    },
  ];
}

export const AdminCurriculumBuilder: React.FC<AdminCurriculumBuilderProps> = ({
  projectTitle,
  initialSteps,
  saving,
  onSave,
}) => {
  const [steps, setSteps] = useState<CurriculumStep[]>(initialSteps || []);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);

  React.useEffect(() => {
    setSteps(Array.isArray(initialSteps) ? initialSteps : []);
    setDirty(false);
    setFeedback(null);
  }, [initialSteps, projectTitle]);

  const mutateSteps = (updater: (prev: CurriculumStep[]) => CurriculumStep[]) => {
    setSteps((prev) =>
      updater(prev).map((s, idx) => ({
        ...s,
        order: idx + 1,
      }))
    );
    setDirty(true);
    setFeedback(null);
  };

  const handleLoadTemplate = () => {
    if (
      steps.length > 0 &&
      !confirm('Replace current curriculum steps with the standard 5-step CraftoLearn template?')
    ) {
      return;
    }
    setSteps(createStandardFiveStepTemplate(projectTitle || 'STEM Hardware Kit'));
    setDirty(true);
    setFeedback({ type: 'ok', text: 'Loaded standard 5-step template. Click Save Curriculum to publish.' });
  };

  const handleDiagramUpload = async (stepIdx: number, file: File) => {
    try {
      setUploadingIdx(stepIdx);
      setFeedback(null);
      const url = await storageService.uploadImage(file, 'labs');
      mutateSteps((prev) =>
        prev.map((s, idx) => (idx === stepIdx ? { ...s, imageUrl: url } : s))
      );
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Diagram upload failed.' });
    } finally {
      setUploadingIdx(null);
    }
  };

  const handleMove = (idx: number, dir: -1 | 1) => {
    mutateSteps((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const handleSave = async () => {
    try {
      setFeedback(null);
      await onSave(steps.map((s, idx) => ({ ...s, order: idx + 1 })));
      setDirty(false);
      setFeedback({ type: 'ok', text: 'V9 Multi-Step Curriculum saved!' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Failed to save curriculum.' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-[#EEF6EC] border border-[#C6E6D0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-extrabold text-[#111C15]">
            V9 Multi-Step Digital Lab Builder
          </h4>
          <p className="text-xs text-[#435247]">
            Build ordered steps: Intro &amp; BOM → Pin Config → Code → Testing/Viva → Build Photo Submission.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#C6E6D0] text-[#0D5C23] hover:bg-[#F7FAF6] text-xs font-bold cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Load Standard 5-Step Template
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D5C23] hover:bg-[#084218] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'Saving...' : dirty ? 'Save Curriculum *' : 'Save Curriculum'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Quick Add Step Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mr-1">
          Add Step:
        </span>
        {(Object.keys(STEP_TYPE_META) as CurriculumStepType[]).map((t) => {
          const meta = STEP_TYPE_META[t];
          const Icon = meta.icon;
          return (
            <button
              key={t}
              type="button"
              onClick={() => mutateSteps((prev) => [...prev, createEmptyStep(t, prev.length + 1)])}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-200 hover:border-[#0D5C23] text-xs font-bold text-stone-700 hover:text-[#0D5C23] cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <Icon className="w-3.5 h-3.5" />
              <span>{meta.label}</span>
            </button>
          );
        })}
      </div>

      {steps.length === 0 ? (
        <div className="p-8 text-center rounded-2xl border border-dashed border-stone-300 bg-white space-y-3">
          <p className="text-sm font-bold text-stone-900">No V9 curriculum steps yet</p>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Click "Load Standard 5-Step Template" for an instant Intro, Pin Config, Arduino Code, Viva &amp; Photo Submission flow.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {steps.map((step, idx) => {
            const meta = STEP_TYPE_META[step.stepType] || STEP_TYPE_META.intro;
            const Icon = meta.icon;

            return (
              <div
                key={step.id || idx}
                className="p-4 sm:p-5 rounded-2xl bg-white border border-stone-200 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-[#0D5C23] text-white text-xs font-mono font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#EEF6EC] text-[#0D5C23] text-[10px] font-bold uppercase">
                      <Icon className="w-3 h-3" />
                      {meta.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      className="p-1.5 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 disabled:opacity-30 cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === steps.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      className="p-1.5 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100 disabled:opacity-30 cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => mutateSteps((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 rounded-lg border border-stone-200 text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete step"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Common Header Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">Step Title</label>
                    <input
                      type="text"
                      value={step.title}
                      onChange={(e) =>
                        mutateSteps((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s))
                        )
                      }
                      className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl font-bold text-stone-900"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">Step Type</label>
                    <select
                      value={step.stepType}
                      onChange={(e) =>
                        mutateSteps((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, stepType: e.target.value as CurriculumStepType } : s
                          )
                        )
                      }
                      className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl bg-white font-bold text-stone-800"
                    >
                      <option value="intro">Intro &amp; BOM</option>
                      <option value="pin_config">Pin Config</option>
                      <option value="code">Code</option>
                      <option value="testing_viva">Testing &amp; Viva</option>
                      <option value="submission">Submission</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">Est. Minutes</label>
                    <input
                      type="number"
                      min={1}
                      max={600}
                      value={step.estimatedMinutes}
                      onChange={(e) =>
                        mutateSteps((prev) =>
                          prev.map((s, i) =>
                            i === idx
                              ? { ...s, estimatedMinutes: Math.max(1, Number(e.target.value) || 1) }
                              : s
                          )
                        )
                      }
                      className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl font-mono text-stone-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-stone-700 mb-1">
                    Lesson Notes / Instructions (Markdown supported)
                  </label>
                  <textarea
                    rows={3}
                    value={step.contentMarkdown}
                    onChange={(e) =>
                      mutateSteps((prev) =>
                        prev.map((s, i) =>
                          i === idx ? { ...s, contentMarkdown: e.target.value } : s
                        )
                      )
                    }
                    className="w-full px-3 py-2 text-xs border border-stone-200 rounded-xl text-stone-900"
                  />
                </div>

                {/* Type-specific fields */}
                {step.stepType === 'intro' && (
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-800">Bill of Materials (BOM)</span>
                      <button
                        type="button"
                        onClick={() =>
                          mutateSteps((prev) =>
                            prev.map((s, i) =>
                              i === idx
                                ? {
                                    ...s,
                                    bomItems: [...(s.bomItems || []), { partName: '', qty: 1 }],
                                  }
                                : s
                            )
                          )
                        }
                        className="text-[11px] font-bold text-[#0D5C23] hover:underline cursor-pointer"
                      >
                        + Add Part
                      </button>
                    </div>
                    {(step.bomItems || []).map((item: CurriculumBomItem, bIdx: number) => (
                      <div key={bIdx} className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={item.partName}
                          placeholder="Part name (e.g. HC-SR04 Ultrasonic Sensor)"
                          onChange={(e) =>
                            mutateSteps((prev) =>
                              prev.map((s, i) => {
                                if (i !== idx) return s;
                                const next = [...(s.bomItems || [])];
                                next[bIdx] = { ...next[bIdx], partName: e.target.value };
                                return { ...s, bomItems: next };
                              })
                            )
                          }
                          className="col-span-6 px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg bg-white"
                        />
                        <input
                          type="text"
                          value={String(item.qty)}
                          placeholder="Qty"
                          onChange={(e) =>
                            mutateSteps((prev) =>
                              prev.map((s, i) => {
                                if (i !== idx) return s;
                                const next = [...(s.bomItems || [])];
                                next[bIdx] = { ...next[bIdx], qty: e.target.value };
                                return { ...s, bomItems: next };
                              })
                            )
                          }
                          className="col-span-2 px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg bg-white font-mono text-center"
                        />
                        <input
                          type="text"
                          value={item.linkedPartSlug || ''}
                          placeholder="part-slug (opt)"
                          onChange={(e) =>
                            mutateSteps((prev) =>
                              prev.map((s, i) => {
                                if (i !== idx) return s;
                                const next = [...(s.bomItems || [])];
                                next[bIdx] = { ...next[bIdx], linkedPartSlug: e.target.value };
                                return { ...s, bomItems: next };
                              })
                            )
                          }
                          className="col-span-3 px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg bg-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            mutateSteps((prev) =>
                              prev.map((s, i) =>
                                i === idx
                                  ? { ...s, bomItems: (s.bomItems || []).filter((_, j) => j !== bIdx) }
                                  : s
                              )
                            )
                          }
                          className="col-span-1 p-1 text-stone-400 hover:text-rose-600 cursor-pointer flex justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {step.stepType === 'pin_config' && (
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-stone-800">
                        Pin-to-Pin Configuration &amp; Circuit Diagram
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-[11px] font-bold text-stone-700 cursor-pointer hover:border-[#0D5C23]">
                          {uploadingIdx === idx ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Upload className="w-3 h-3 text-[#0D5C23]" />
                          )}
                          <span>Upload Diagram</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleDiagramUpload(idx, file);
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            mutateSteps((prev) =>
                              prev.map((s, i) =>
                                i === idx
                                  ? {
                                      ...s,
                                      pinConfigs: [
                                        ...(s.pinConfigs || []),
                                        {
                                          fromComponent: '',
                                          fromPin: '',
                                          toBoard: 'Controller',
                                          toPin: '',
                                          wireColor: 'Red',
                                          voltageWarning: '',
                                        },
                                      ],
                                    }
                                  : s
                              )
                            )
                          }
                          className="text-[11px] font-bold text-[#0D5C23] hover:underline cursor-pointer"
                        >
                          + Add Wire
                        </button>
                      </div>
                    </div>

                    {step.imageUrl && (
                      <div className="flex items-center gap-3 p-2 bg-white border border-stone-200 rounded-xl">
                        <img
                          src={step.imageUrl}
                          alt="Circuit diagram"
                          className="h-16 w-28 object-cover rounded-lg border border-stone-100"
                        />
                        <span className="text-[11px] text-stone-500 truncate flex-1 font-mono">
                          {step.imageUrl}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            mutateSteps((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, imageUrl: '' } : s))
                            )
                          }
                          className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {(step.pinConfigs || []).map((pin: CurriculumPinConfig, pIdx: number) => (
                      <div key={pIdx} className="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-xl border border-stone-200">
                        <input
                          type="text"
                          placeholder="From component"
                          value={pin.fromComponent}
                          onChange={(e) =>
                            mutateSteps((prev) =>
                              prev.map((s, i) => {
                                if (i !== idx) return s;
                                const next = [...(s.pinConfigs || [])];
                                next[pIdx] = { ...next[pIdx], fromComponent: e.target.value };
                                return { ...s, pinConfigs: next };
                              })
                            )
                          }
                          className="col-span-3 px-2 py-1.5 text-xs border border-stone-200 rounded-lg"
                        />
                        <input
                          type="text"
                          placeholder="Pin"
                          value={pin.fromPin}
                          onChange={(e) =>
                            mutateSteps((prev) =>
                              prev.map((s, i) => {
                                if (i !== idx) return s;
                                const next = [...(s.pinConfigs || [])];
                                next[pIdx] = { ...next[pIdx], fromPin: e.target.value };
                                return { ...s, pinConfigs: next };
                              })
                            )
                          }
                          className="col-span-2 px-2 py-1.5 text-xs border border-stone-200 rounded-lg font-mono text-center"
                        />
                        <input
                          type="text"
                          placeholder="To board"
                          value={pin.toBoard}
                          onChange={(e) =>
                            mutateSteps((prev) =>
                              prev.map((s, i) => {
                                if (i !== idx) return s;
                                const next = [...(s.pinConfigs || [])];
                                next[pIdx] = { ...next[pIdx], toBoard: e.target.value };
                                return { ...s, pinConfigs: next };
                              })
                            )
                          }
                          className="col-span-3 px-2 py-1.5 text-xs border border-stone-200 rounded-lg"
                        />
                        <input
                          type="text"
                          placeholder="Pin"
                          value={pin.toPin}
                          onChange={(e) =>
                            mutateSteps((prev) =>
                              prev.map((s, i) => {
                                if (i !== idx) return s;
                                const next = [...(s.pinConfigs || [])];
                                next[pIdx] = { ...next[pIdx], toPin: e.target.value };
                                return { ...s, pinConfigs: next };
                              })
                            )
                          }
                          className="col-span-2 px-2 py-1.5 text-xs border border-stone-200 rounded-lg font-mono text-center"
                        />
                        <input
                          type="text"
                          placeholder="Color"
                          value={pin.wireColor || ''}
                          onChange={(e) =>
                            mutateSteps((prev) =>
                              prev.map((s, i) => {
                                if (i !== idx) return s;
                                const next = [...(s.pinConfigs || [])];
                                next[pIdx] = { ...next[pIdx], wireColor: e.target.value };
                                return { ...s, pinConfigs: next };
                              })
                            )
                          }
                          className="col-span-1 px-1.5 py-1.5 text-[11px] border border-stone-200 rounded-lg text-center"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            mutateSteps((prev) =>
                              prev.map((s, i) =>
                                i === idx
                                  ? { ...s, pinConfigs: (s.pinConfigs || []).filter((_, j) => j !== pIdx) }
                                  : s
                              )
                            )
                          }
                          className="col-span-1 p-1 text-stone-400 hover:text-rose-600 cursor-pointer flex justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="text"
                          placeholder="Voltage / safety warning (optional, e.g. 3.3V logic only!)"
                          value={pin.voltageWarning || ''}
                          onChange={(e) =>
                            mutateSteps((prev) =>
                              prev.map((s, i) => {
                                if (i !== idx) return s;
                                const next = [...(s.pinConfigs || [])];
                                next[pIdx] = { ...next[pIdx], voltageWarning: e.target.value };
                                return { ...s, pinConfigs: next };
                              })
                            )
                          }
                          className="col-span-12 px-2.5 py-1 text-[11px] border border-amber-200 bg-amber-50/50 rounded-lg text-amber-900"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {step.stepType === 'code' && (
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-800">Firmware Code Snippet</span>
                      <select
                        value={step.codeLanguage || 'arduino'}
                        onChange={(e) =>
                          mutateSteps((prev) =>
                            prev.map((s, i) =>
                              i === idx
                                ? { ...s, codeLanguage: e.target.value as CurriculumCodeLanguage }
                                : s
                            )
                          )
                        }
                        className="px-2.5 py-1 text-xs border border-stone-200 rounded-lg bg-white font-mono"
                      >
                        <option value="arduino">Arduino (.ino)</option>
                        <option value="cpp">C++ (.cpp)</option>
                        <option value="micropython">MicroPython (.py)</option>
                      </select>
                    </div>
                    <textarea
                      rows={8}
                      value={step.codeSnippet || ''}
                      onChange={(e) =>
                        mutateSteps((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, codeSnippet: e.target.value } : s))
                        )
                      }
                      placeholder="// Paste ready-to-upload code here..."
                      className="w-full p-3 text-xs font-mono bg-[#111C15] text-emerald-300 rounded-xl border border-stone-800"
                    />
                  </div>
                )}

                {step.stepType === 'testing_viva' && (
                  <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-800">Viva Voce Q&amp;A</span>
                      <button
                        type="button"
                        onClick={() =>
                          mutateSteps((prev) =>
                            prev.map((s, i) =>
                              i === idx
                                ? {
                                    ...s,
                                    vivaQuestions: [
                                      ...(s.vivaQuestions || []),
                                      { question: '', answer: '', concept: '' },
                                    ],
                                  }
                                : s
                            )
                          )
                        }
                        className="text-[11px] font-bold text-[#0D5C23] hover:underline cursor-pointer"
                      >
                        + Add Question
                      </button>
                    </div>
                    {(step.vivaQuestions || []).map((q: ProjectVivaQuestion, qIdx: number) => (
                      <div key={qIdx} className="p-2.5 rounded-xl bg-white border border-stone-200 space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="Question"
                            value={q.question}
                            onChange={(e) =>
                              mutateSteps((prev) =>
                                prev.map((s, i) => {
                                  if (i !== idx) return s;
                                  const next = [...(s.vivaQuestions || [])];
                                  next[qIdx] = { ...next[qIdx], question: e.target.value };
                                  return { ...s, vivaQuestions: next };
                                })
                              )
                            }
                            className="flex-1 px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg font-bold"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              mutateSteps((prev) =>
                                prev.map((s, i) =>
                                  i === idx
                                    ? {
                                        ...s,
                                        vivaQuestions: (s.vivaQuestions || []).filter(
                                          (_, j) => j !== qIdx
                                        ),
                                      }
                                    : s
                                )
                              )
                            }
                            className="p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          placeholder="Expected Answer"
                          value={q.answer}
                          onChange={(e) =>
                            mutateSteps((prev) =>
                              prev.map((s, i) => {
                                if (i !== idx) return s;
                                const next = [...(s.vivaQuestions || [])];
                                next[qIdx] = { ...next[qIdx], answer: e.target.value };
                                return { ...s, vivaQuestions: next };
                              })
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-xs border border-stone-200 rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {step.stepType === 'submission' && (
                  <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200 space-y-2">
                    <label className="block text-xs font-bold text-amber-950">
                      Student Photo Submission Prompt
                    </label>
                    <textarea
                      rows={2}
                      value={step.submissionPrompt || ''}
                      onChange={(e) =>
                        mutateSteps((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, submissionPrompt: e.target.value } : s
                          )
                        )
                      }
                      placeholder="Tell the student exactly what to capture in their final build photo..."
                      className="w-full px-3 py-2 text-xs border border-amber-200 rounded-lg bg-white text-stone-900"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
