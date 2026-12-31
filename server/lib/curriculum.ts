export type CurriculumStepType =
  | 'intro'
  | 'pin_config'
  | 'code'
  | 'testing_viva'
  | 'submission';

export type CurriculumCodeLanguage = 'arduino' | 'cpp' | 'micropython';

export interface CurriculumBomItem {
  partName: string;
  qty: string | number;
  linkedPartSlug?: string;
}

export interface CurriculumPinConfig {
  fromComponent: string;
  fromPin: string;
  toBoard: string;
  toPin: string;
  wireColor?: string;
  voltageWarning?: string;
}

export interface CurriculumVivaQuestion {
  question: string;
  answer: string;
  concept?: string;
}

export interface CurriculumStep {
  id: string;
  order: number;
  stepType: CurriculumStepType;
  title: string;
  estimatedMinutes: number;
  contentMarkdown: string;
  imageUrl?: string;
  bomItems?: CurriculumBomItem[];
  pinConfigs?: CurriculumPinConfig[];
  codeSnippet?: string;
  codeLanguage?: CurriculumCodeLanguage;
  vivaQuestions?: CurriculumVivaQuestion[];
  submissionPrompt?: string;
}

const VALID_STEP_TYPES = new Set<CurriculumStepType>([
  'intro',
  'pin_config',
  'code',
  'testing_viva',
  'submission',
]);

function normalizeCodeLanguage(raw?: unknown): CurriculumCodeLanguage {
  const val = String(raw || '').trim().toLowerCase();
  if (val.includes('python') || val === 'micropython' || val === 'py') return 'micropython';
  if (val === 'arduino' || val === 'ino') return 'arduino';
  return 'cpp';
}

function sanitizeImageUrl(raw?: unknown): string | undefined {
  const url = String(raw || '').trim();
  if (!url) return undefined;
  if (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/')) {
    return url;
  }
  return undefined;
}

export function normalizeCurriculumSteps(rawSteps: unknown): CurriculumStep[] {
  if (!Array.isArray(rawSteps)) return [];
  const normalized: CurriculumStep[] = [];

  rawSteps.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const step = raw as Record<string, any>;
    const rawType = String(step.stepType || step.type || '').trim().toLowerCase();
    const mappedType: CurriculumStepType = VALID_STEP_TYPES.has(rawType as CurriculumStepType)
      ? (rawType as CurriculumStepType)
      : rawType === 'wiring' || rawType === 'pinout'
        ? 'pin_config'
        : rawType === 'programming' || rawType === 'firmware'
          ? 'code'
          : rawType === 'testing' || rawType === 'viva' || rawType === 'troubleshooting'
            ? 'testing_viva'
            : rawType === 'final'
              ? 'submission'
              : 'intro';

    const title = String(step.title || `Step ${idx + 1}`).trim();
    if (!title) return;

    const estimatedMinutes = Math.max(
      1,
      Math.min(600, Math.round(Number(step.estimatedMinutes ?? step.durationMinutes ?? 15) || 15))
    );

    const bomItems: CurriculumBomItem[] | undefined = Array.isArray(step.bomItems)
      ? step.bomItems
          .filter((b: any) => b && String(b.partName || b.name || '').trim())
          .map((b: any) => ({
            partName: String(b.partName || b.name || '').trim(),
            qty: b.qty ?? b.quantity ?? 1,
            ...(String(b.linkedPartSlug || '').trim()
              ? { linkedPartSlug: String(b.linkedPartSlug).trim() }
              : {}),
          }))
      : undefined;

    const pinConfigs: CurriculumPinConfig[] | undefined = Array.isArray(step.pinConfigs)
      ? step.pinConfigs
          .filter((p: any) => p && (String(p.fromComponent || '').trim() || String(p.toBoard || p.toComponent || '').trim()))
          .map((p: any) => ({
            fromComponent: String(p.fromComponent || '').trim(),
            fromPin: String(p.fromPin || '').trim(),
            toBoard: String(p.toBoard || p.toComponent || '').trim(),
            toPin: String(p.toPin || '').trim(),
            ...(String(p.wireColor || '').trim() ? { wireColor: String(p.wireColor).trim() } : {}),
            ...(String(p.voltageWarning || '').trim()
              ? { voltageWarning: String(p.voltageWarning).trim() }
              : {}),
          }))
      : undefined;

    const vivaQuestions: CurriculumVivaQuestion[] | undefined = Array.isArray(step.vivaQuestions)
      ? step.vivaQuestions
          .filter((q: any) => q && String(q.question || '').trim())
          .map((q: any) => ({
            question: String(q.question || '').trim(),
            answer: String(q.answer || '').trim(),
            ...(String(q.concept || '').trim() ? { concept: String(q.concept).trim() } : {}),
          }))
      : undefined;

    const imageUrl = sanitizeImageUrl(step.imageUrl || step.image || step.diagram);
    const codeSnippet = typeof step.codeSnippet === 'string'
      ? step.codeSnippet
      : typeof step.code === 'string'
        ? step.code
        : undefined;
    const submissionPrompt =
      typeof step.submissionPrompt === 'string' && step.submissionPrompt.trim()
        ? step.submissionPrompt.trim()
        : undefined;

    normalized.push({
      id: String(step.id || `step-${idx + 1}`).trim(),
      order: Number.isFinite(Number(step.order)) ? Number(step.order) : idx + 1,
      stepType: mappedType,
      title,
      estimatedMinutes,
      contentMarkdown: String(step.contentMarkdown ?? step.content ?? step.description ?? '').trim(),
      ...(imageUrl ? { imageUrl } : {}),
      ...(bomItems && bomItems.length > 0 ? { bomItems } : {}),
      ...(pinConfigs && pinConfigs.length > 0 ? { pinConfigs } : {}),
      ...(codeSnippet !== undefined ? { codeSnippet } : {}),
      ...(mappedType === 'code' || step.codeLanguage
        ? { codeLanguage: normalizeCodeLanguage(step.codeLanguage) }
        : {}),
      ...(vivaQuestions && vivaQuestions.length > 0 ? { vivaQuestions } : {}),
      ...(submissionPrompt ? { submissionPrompt } : {}),
    });
  });

  normalized.sort((a, b) => a.order - b.order);
  return normalized.map((s, idx) => ({ ...s, order: idx + 1 }));
}

/**
 * Resolves a project's ordered V9 curriculumSteps[] with seamless backward-compatible fallback
 * from legacy modules / lessons / wiringInformation / code / vivaQuestions / submissionPrompt.
 */
export function resolveProjectCurriculumSteps(projectData: Record<string, any> | null | undefined): CurriculumStep[] {
  const data = projectData && typeof projectData === 'object' ? projectData : {};

  // 1. Primary V9 curriculumSteps[]
  if (Array.isArray(data.curriculumSteps) && data.curriculumSteps.length > 0) {
    return normalizeCurriculumSteps(data.curriculumSteps);
  }
  if (Array.isArray(data.curriculum) && data.curriculum.length > 0) {
    return normalizeCurriculumSteps(data.curriculum);
  }

  // 2. Fallback from legacy modules[] / lessons[]
  const legacyModules = Array.isArray(data.modules)
    ? data.modules
    : Array.isArray(data.lessons)
      ? data.lessons
      : [];
  const derived: CurriculumStep[] = [];

  if (legacyModules.length > 0) {
    legacyModules.forEach((mod: any, idx: number) => {
      if (!mod || typeof mod !== 'object' || mod.published === false) return;
      const t = String(mod.type || 'intro').toLowerCase();
      const stepType: CurriculumStepType =
        t === 'wiring' || t === 'pin_config'
          ? 'pin_config'
          : t === 'programming' || t === 'code'
            ? 'code'
            : t === 'testing' || t === 'viva' || t === 'troubleshooting' || t === 'testing_viva'
              ? 'testing_viva'
              : t === 'submission'
                ? 'submission'
                : 'intro';

      const minsMatch = String(mod.estimatedTime || '').match(/\d+/);
      const estimatedMinutes = minsMatch ? Math.max(1, parseInt(minsMatch[0], 10)) : 15;

      const pinConfigs = Array.isArray(mod.pinConnections)
        ? mod.pinConnections.map((p: any) => ({
            fromComponent: String(p.fromComponent || '').trim(),
            fromPin: String(p.fromPin || '').trim(),
            toBoard: String(p.toComponent || p.toBoard || '').trim(),
            toPin: String(p.toPin || '').trim(),
            ...(p.notes ? { voltageWarning: String(p.notes).trim() } : {}),
          }))
        : undefined;

      derived.push({
        id: String(mod.id || `legacy-mod-${idx + 1}`),
        order: Number(mod.order) || idx + 1,
        stepType,
        title: String(mod.title || `Step ${idx + 1}`).trim(),
        estimatedMinutes,
        contentMarkdown: String(mod.content || mod.description || '').trim(),
        ...(sanitizeImageUrl(mod.image || mod.diagram)
          ? { imageUrl: sanitizeImageUrl(mod.image || mod.diagram) }
          : {}),
        ...(pinConfigs && pinConfigs.length > 0 ? { pinConfigs } : {}),
        ...(mod.code ? { codeSnippet: String(mod.code), codeLanguage: normalizeCodeLanguage(mod.codeLanguage) } : {}),
        ...(Array.isArray(mod.vivaQuestions) && mod.vivaQuestions.length > 0
          ? { vivaQuestions: mod.vivaQuestions }
          : {}),
        ...(stepType === 'submission'
          ? {
              submissionPrompt:
                mod.submissionRequirements?.instructions ||
                String(data.submissionPrompt || '').trim() ||
                'Upload a clear photo of your working, wired hardware build to earn your verified dual-signature certificate.',
            }
          : {}),
      });
    });

    if (derived.length > 0) {
      return normalizeCurriculumSteps(derived);
    }
  }

  // 3. Fallback from flat legacy project fields
  const title = String(data.title || 'Project Kit').trim();
  const introBom: CurriculumBomItem[] = Array.isArray(data.requiredComponents)
    ? data.requiredComponents
        .filter((c: any) => c && (c.name || c.partName))
        .map((c: any) => ({
          partName: String(c.name || c.partName).trim(),
          qty: c.quantity ?? c.qty ?? 1,
        }))
    : [];

  if (data.description || introBom.length > 0) {
    derived.push({
      id: 'legacy-intro',
      order: 1,
      stepType: 'intro',
      title: `Introduction & Kit Checklist`,
      estimatedMinutes: 15,
      contentMarkdown: String(data.description || data.shortDescription || `Unpack your ${title} and inspect every component before wiring.`).trim(),
      ...(introBom.length > 0 ? { bomItems: introBom } : {}),
    });
  }

  const wiringRows = Array.isArray(data.wiringInformation?.connections)
    ? data.wiringInformation.connections
    : Array.isArray(data.wiringNotes)
      ? data.wiringNotes
      : [];
  if (wiringRows.length > 0 || typeof data.wiringNotes === 'string') {
    derived.push({
      id: 'legacy-pin-config',
      order: derived.length + 1,
      stepType: 'pin_config',
      title: 'Pin Configuration & Wiring',
      estimatedMinutes: 25,
      contentMarkdown: typeof data.wiringNotes === 'string'
        ? data.wiringNotes
        : 'Connect each module pin carefully while keeping power disconnected.',
      ...(wiringRows.length > 0
        ? {
            pinConfigs: wiringRows.map((p: any) => ({
              fromComponent: String(p.fromComponent || p.from || '').trim(),
              fromPin: String(p.fromPin || '').trim(),
              toBoard: String(p.toBoard || p.toComponent || p.to || '').trim(),
              toPin: String(p.toPin || '').trim(),
              ...(p.wireColor ? { wireColor: String(p.wireColor).trim() } : {}),
              ...(p.voltageWarning || p.notes
                ? { voltageWarning: String(p.voltageWarning || p.notes).trim() }
                : {}),
            })),
          }
        : {}),
    });
  }

  if (data.code?.code || typeof data.code === 'string') {
    derived.push({
      id: 'legacy-code',
      order: derived.length + 1,
      stepType: 'code',
      title: 'Upload Firmware & Code',
      estimatedMinutes: 20,
      contentMarkdown: String(data.code?.explanation || 'Flash the code to your microcontroller and open the Serial Monitor.').trim(),
      codeLanguage: normalizeCodeLanguage(data.code?.language),
      codeSnippet: String(typeof data.code === 'string' ? data.code : data.code?.code || ''),
    });
  }

  const vivaList = Array.isArray(data.vivaQuestions)
    ? data.vivaQuestions
    : Array.isArray(data.vivaQuestions?.items)
      ? data.vivaQuestions.items
      : [];
  if (vivaList.length > 0 || data.testingInstructions?.procedure) {
    derived.push({
      id: 'legacy-testing-viva',
      order: derived.length + 1,
      stepType: 'testing_viva',
      title: 'Testing & Viva Review',
      estimatedMinutes: 15,
      contentMarkdown: String(data.testingInstructions?.procedure || 'Verify power rails, sensor readings, and review these viva questions.').trim(),
      ...(vivaList.length > 0 ? { vivaQuestions: vivaList } : {}),
    });
  }

  if (derived.length > 0) {
    derived.push({
      id: 'legacy-submission',
      order: derived.length + 1,
      stepType: 'submission',
      title: 'Final Build Photo Submission',
      estimatedMinutes: 10,
      contentMarkdown: 'Upload a clear photo of your completed, powered-on hardware build. Our mentors review photos within 5 days and issue your verified dual-signature certificate.',
      submissionPrompt:
        String(data.submissionPrompt || '').trim() ||
        'Take one bright photo showing your microcontroller, wired sensors, and working output. Photos are auto-deleted from private storage 5 days after upload.',
    });
  }

  return normalizeCurriculumSteps(derived);
}

export function buildStandardFiveStepTemplate(projectTitle = 'STEM Hardware Kit'): CurriculumStep[] {
  return [
    {
      id: `step-intro-${Date.now()}`,
      order: 1,
      stepType: 'intro',
      title: 'Introduction & Bill of Materials',
      estimatedMinutes: 10,
      contentMarkdown: `Welcome to the **${projectTitle}** 5-Step Learn guide. Unpack all components from your kit box, verify each item against the checklist below, and inspect headers for straight pins before wiring.`,
      bomItems: [
        { partName: 'Microcontroller Board (Arduino / ESP32)', qty: 1 },
        { partName: 'Sensor Module', qty: 1 },
        { partName: 'Jumper Wires Pack (M-M / M-F)', qty: 10 },
        { partName: 'USB Data Cable / Power Supply', qty: 1 },
      ],
    },
    {
      id: `step-pin-${Date.now() + 1}`,
      order: 2,
      stepType: 'pin_config',
      title: 'Pin Configuration & Circuit Wiring',
      estimatedMinutes: 25,
      contentMarkdown:
        'Keep USB and battery power **disconnected** while placing jumper wires. Double-check polarity (`VCC` vs `GND`) and verify voltage levels before powering on.',
      pinConfigs: [
        {
          fromComponent: 'Sensor Module',
          fromPin: 'VCC',
          toBoard: 'Controller Board',
          toPin: '5V / 3.3V',
          wireColor: 'Red',
          voltageWarning: 'Match sensor rated voltage (3.3V max on ESP32 GPIO).',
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
      id: `step-code-${Date.now() + 2}`,
      order: 3,
      stepType: 'code',
      title: 'Firmware & Code Upload',
      estimatedMinutes: 20,
      contentMarkdown:
        'Open Arduino IDE (or Thonny for MicroPython), select the correct board and COM port, paste the sketch below, and click **Upload**. Check the Serial Monitor at `9600` baud.',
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
      id: `step-viva-${Date.now() + 3}`,
      order: 4,
      stepType: 'testing_viva',
      title: 'Testing, Troubleshooting & Viva Prep',
      estimatedMinutes: 15,
      contentMarkdown:
        'Test the live circuit on a dry, non-conductive surface. If readings stay stuck at `0`, re-seat the jumper wires and confirm common `GND`. Practice these viva questions before submitting.',
      vivaQuestions: [
        {
          question: 'Why must all modules share a common GND wire?',
          answer: 'A common ground provides a single 0V reference potential so digital HIGH/LOW signals are read reliably across boards.',
          concept: 'Ground Reference & Signal Integrity',
        },
        {
          question: 'What happens if VCC and GND are swapped on a sensor?',
          answer: 'Reverse polarity can overheat or permanently damage voltage regulators and sensor ICs.',
          concept: 'Circuit Safety & Polarity',
        },
      ],
    },
    {
      id: `step-submit-${Date.now() + 4}`,
      order: 5,
      stepType: 'submission',
      title: 'Final Build Photo Submission',
      estimatedMinutes: 5,
      contentMarkdown:
        'Power on your completed build and take one clear, well-lit photo showing the controller board, wired sensor, and working output. Once approved by a CraftoLearn mentor, your verified dual-signature certificate is issued automatically.',
      submissionPrompt:
        'Upload 1 clear photo of your working wired hardware build (JPEG/PNG/WebP, max 1.5 MB). Photos are stored privately for mentor review and automatically deleted 5 days after upload.',
    },
  ];
}
