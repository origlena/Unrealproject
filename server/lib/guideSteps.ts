export type GuideStepType = 'intro' | 'checklist' | 'code' | 'diagram' | 'submit';

export type GuideCodeLanguage = 'arduino' | 'cpp' | 'micropython' | 'text';

export interface GuideChecklistItem {
  name: string;
  qty: string | number;
  note?: string;
  linkedPartSlug?: string;
}

export interface GuideWiringNote {
  from: string;
  to: string;
  note?: string;
}

export interface GuideIntroStep {
  stepType: 'intro';
  title: string;
  overview: string;
  buildTime?: string;
  difficulty?: string;
  coverImageUrl?: string;
  outcomes?: string[];
}

export interface GuideChecklistStep {
  stepType: 'checklist';
  title: string;
  items: GuideChecklistItem[];
}

export interface GuideCodeStep {
  stepType: 'code';
  title: string;
  isNoCode?: boolean;
  language: GuideCodeLanguage;
  codeSnippet: string;
  instructions?: string;
}

export interface GuideDiagramStep {
  stepType: 'diagram';
  title: string;
  diagramImageUrl: string;
  caption?: string;
  wiringNotes?: GuideWiringNote[];
  safetyNote?: string;
}

export interface GuideSubmitStep {
  stepType: 'submit';
  title: string;
  submissionPrompt: string;
  tips?: string[];
}

export type GuideStep =
  | GuideIntroStep
  | GuideChecklistStep
  | GuideCodeStep
  | GuideDiagramStep
  | GuideSubmitStep;

export const DEFAULT_SUBMISSION_PROMPT =
  'Upload 1 clear, bright photo of your wired and working project build (JPEG, PNG, or WebP). Your photo is kept privately for 5 days for verification and auto-deleted afterward.';

export const DEFAULT_SUBMISSION_TIPS: string[] = [
  'Photograph your build in good daylight or bright room lighting.',
  'Make sure the main board and key sensor connections are clearly visible.',
  'Power the kit ON if it has an LED, screen, or indicator light.',
];

export const DEFAULT_CODE_INSTRUCTIONS =
  '1. Install Arduino IDE (or Thonny for MicroPython) on your computer.\n2. Select the matching board and USB COM port.\n3. Paste or open the downloaded sketch and click Upload.';

function cleanStr(val: unknown): string {
  return typeof val === 'string' ? val.trim() : val == null ? '' : String(val).trim();
}

function sanitizeImageUrl(raw: unknown): string {
  const url = cleanStr(raw);
  if (!url) return '';
  if (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/')) {
    return url;
  }
  return '';
}

function normalizeLanguage(raw: unknown): GuideCodeLanguage {
  const val = cleanStr(raw).toLowerCase();
  if (val.includes('python') || val === 'py' || val === 'micropython') return 'micropython';
  if (val === 'arduino' || val === 'ino') return 'arduino';
  if (val === 'text' || val === 'none' || val === 'plain') return 'text';
  return 'cpp';
}

function normalizeChecklistItems(raw: unknown): GuideChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  const out: GuideChecklistItem[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const name = item.trim();
      if (name) out.push({ name, qty: 1 });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, any>;
    const name = cleanStr(obj.name || obj.partName || obj.title);
    if (!name) continue;
    const qty = obj.qty ?? obj.quantity ?? 1;
    const note = cleanStr(obj.note || obj.description);
    const linkedPartSlug = cleanStr(obj.linkedPartSlug || obj.partSlug);
    out.push({
      name,
      qty: typeof qty === 'number' || typeof qty === 'string' ? qty : 1,
      ...(note ? { note } : {}),
      ...(linkedPartSlug ? { linkedPartSlug } : {}),
    });
  }
  return out;
}

function normalizeWiringNotes(raw: unknown): GuideWiringNote[] {
  if (!Array.isArray(raw)) return [];
  const out: GuideWiringNote[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, any>;
    const from =
      cleanStr(obj.from) ||
      [cleanStr(obj.fromComponent), cleanStr(obj.fromPin)].filter(Boolean).join(' ');
    const to =
      cleanStr(obj.to) ||
      [cleanStr(obj.toBoard || obj.toComponent), cleanStr(obj.toPin)].filter(Boolean).join(' ');
    const note = cleanStr(obj.note || obj.voltageWarning || obj.wireColor);
    if (!from && !to) continue;
    out.push({
      from: from || 'Component',
      to: to || 'Controller',
      ...(note ? { note } : {}),
    });
  }
  return out;
}

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => cleanStr(x)).filter(Boolean);
}

/**
 * Shared 5-step Project Guide normalizer used across Web /learn/:slug,
 * Admin Learn Guide Editor, and GET /api/mobile/learn/:slug.
 *
 * Always outputs EXACTLY 5 steps in strict linear order:
 * 1. intro -> 2. checklist -> 3. code -> 4. diagram -> 5. submit
 *
 * Seamlessly migrates existing V9 curriculumSteps[], legacy modules[]/lessons[],
 * and flat project fields without losing any kit data.
 */
export function normalizeGuideSteps(projectData: Record<string, any> | null | undefined): GuideStep[] {
  const data = projectData && typeof projectData === 'object' ? projectData : {};
  const title = cleanStr(data.title || data.name || 'Project Kit');

  const rawGuideSteps = Array.isArray(data.guideSteps) ? data.guideSteps : [];
  const findGuideStep = (type: GuideStepType): Record<string, any> | null =>
    rawGuideSteps.find((s: any) => s && typeof s === 'object' && cleanStr(s.stepType).toLowerCase() === type) || null;

  const rawCurriculum = Array.isArray(data.curriculumSteps)
    ? data.curriculumSteps
    : Array.isArray(data.curriculum)
      ? data.curriculum
      : [];
  const findLegacyV9 = (types: string[]): Record<string, any> | null =>
    rawCurriculum.find(
      (s: any) => s && typeof s === 'object' && types.includes(cleanStr(s.stepType || s.type).toLowerCase())
    ) || null;

  const legacyModules = Array.isArray(data.modules)
    ? data.modules
    : Array.isArray(data.lessons)
      ? data.lessons
      : [];
  const findLegacyMod = (types: string[]): Record<string, any> | null =>
    legacyModules.find(
      (m: any) => m && typeof m === 'object' && types.includes(cleanStr(m.type).toLowerCase())
    ) || null;

  // --- 1. INTRO ---
  const gIntro = findGuideStep('intro');
  const v9Intro = findLegacyV9(['intro']);
  const modIntro = findLegacyMod(['intro', 'overview']);
  const introOutcomes = normalizeStringList(
    gIntro?.outcomes ?? data.learningObjectives ?? data.outcomes
  );
  const introStep: GuideIntroStep = {
    stepType: 'intro',
    title: cleanStr(gIntro?.title) || 'Introduction',
    overview:
      cleanStr(gIntro?.overview) ||
      cleanStr(v9Intro?.contentMarkdown || v9Intro?.content) ||
      cleanStr(modIntro?.content || modIntro?.description) ||
      cleanStr(data.shortDescription || data.description) ||
      `Follow this simple 5-step guide to build, wire, and verify your ${title}.`,
    ...(cleanStr(gIntro?.buildTime || data.estimatedBuildTime || data.estimatedTime)
      ? { buildTime: cleanStr(gIntro?.buildTime || data.estimatedBuildTime || data.estimatedTime) }
      : {}),
    ...(cleanStr(gIntro?.difficulty || data.difficulty)
      ? { difficulty: cleanStr(gIntro?.difficulty || data.difficulty) }
      : {}),
    ...(sanitizeImageUrl(gIntro?.coverImageUrl || v9Intro?.imageUrl || data.coverImage || data.thumbnail)
      ? { coverImageUrl: sanitizeImageUrl(gIntro?.coverImageUrl || v9Intro?.imageUrl || data.coverImage || data.thumbnail) }
      : {}),
    ...(introOutcomes.length > 0 ? { outcomes: introOutcomes } : {}),
  };

  // --- 2. COMPONENT CHECKLIST ---
  const gChecklist = findGuideStep('checklist');
  const modParts = findLegacyMod(['components', 'bom', 'checklist', 'parts']);
  const checklistItems = (() => {
    if (gChecklist && Array.isArray(gChecklist.items)) {
      return normalizeChecklistItems(gChecklist.items);
    }
    const fromV9 = normalizeChecklistItems(v9Intro?.bomItems);
    if (fromV9.length > 0) return fromV9;
    const fromKitContents = normalizeChecklistItems(data.kitContents);
    if (fromKitContents.length > 0) return fromKitContents;
    const fromIncluded = normalizeChecklistItems(data.includedItems);
    if (fromIncluded.length > 0) return fromIncluded;
    const fromRequired = normalizeChecklistItems(data.requiredComponents);
    if (fromRequired.length > 0) return fromRequired;
    return normalizeChecklistItems(modParts?.items || modParts?.bomItems);
  })();
  const checklistStep: GuideChecklistStep = {
    stepType: 'checklist',
    title: cleanStr(gChecklist?.title) || 'Component Checklist',
    items: checklistItems,
  };

  // --- 3. CODE ---
  const gCode = findGuideStep('code');
  const v9Code = findLegacyV9(['code', 'programming', 'firmware']);
  const modCode = findLegacyMod(['code', 'programming', 'firmware']);
  const codeSnippet =
    typeof gCode?.codeSnippet === 'string'
      ? gCode.codeSnippet
      : typeof v9Code?.codeSnippet === 'string'
        ? v9Code.codeSnippet
        : typeof v9Code?.code === 'string'
          ? v9Code.code
          : typeof modCode?.code === 'string'
            ? modCode.code
            : typeof modCode?.codeSnippet === 'string'
              ? modCode.codeSnippet
              : typeof data.code === 'string'
                ? data.code
                : typeof data.code?.snippet === 'string'
                  ? data.code.snippet
                  : '';
  const isNoCode = Boolean(gCode?.isNoCode ?? data.isNoCode ?? false);
  const codeStep: GuideCodeStep = {
    stepType: 'code',
    title: cleanStr(gCode?.title) || (isNoCode ? 'Setup & Calibration' : 'Code & Upload'),
    isNoCode,
    language: isNoCode
      ? normalizeLanguage(gCode?.language || 'text')
      : normalizeLanguage(gCode?.language || v9Code?.codeLanguage || modCode?.codeLanguage || data.codeLanguage || 'arduino'),
    codeSnippet,
    instructions:
      cleanStr(gCode?.instructions) ||
      cleanStr(v9Code?.contentMarkdown || v9Code?.content) ||
      cleanStr(modCode?.content || modCode?.description) ||
      (isNoCode
        ? 'This kit requires no coding! Power it on and follow the calibration notes below before moving to the Diagram step.'
        : DEFAULT_CODE_INSTRUCTIONS),
  };

  // --- 4. DIAGRAM (IMAGE) ---
  const gDiagram = findGuideStep('diagram');
  const v9Pin = findLegacyV9(['pin_config', 'wiring', 'pinout', 'diagram']);
  const modWiring = findLegacyMod(['wiring', 'pin_config', 'diagram', 'circuit']);
  const diagramImageUrl = sanitizeImageUrl(
    gDiagram?.diagramImageUrl ||
      gDiagram?.imageUrl ||
      v9Pin?.diagramImageUrl ||
      v9Pin?.diagramUrl ||
      v9Pin?.imageUrl ||
      v9Pin?.image ||
      v9Pin?.diagram ||
      modWiring?.imageUrl ||
      modWiring?.diagramUrl ||
      data.diagramImageUrl ||
      data.wiringDiagramUrl ||
      data.circuitDiagramUrl
  );
  const wiringNotes = (() => {
    if (gDiagram && Array.isArray(gDiagram.wiringNotes)) {
      return normalizeWiringNotes(gDiagram.wiringNotes);
    }
    const fromV9 = normalizeWiringNotes(v9Pin?.pinConfigs || v9Pin?.pinConnections);
    if (fromV9.length > 0) return fromV9;
    const fromMod = normalizeWiringNotes(modWiring?.pinConnections || modWiring?.pinConfigs);
    if (fromMod.length > 0) return fromMod;
    return normalizeWiringNotes(data.pinConfigs);
  })();
  const safetyNote =
    cleanStr(gDiagram?.safetyNote) ||
    cleanStr(v9Pin?.voltageWarning) ||
    (Array.isArray(data.safetyNotes) ? data.safetyNotes.map(cleanStr).filter(Boolean).join(' ') : cleanStr(data.safetyNotes)) ||
    cleanStr(
      (v9Pin?.pinConfigs || []).find((p: any) => p?.voltageWarning)?.voltageWarning
    );
  const diagramStep: GuideDiagramStep = {
    stepType: 'diagram',
    title: cleanStr(gDiagram?.title) || 'Circuit & Wiring Diagram',
    diagramImageUrl,
    ...(cleanStr(gDiagram?.caption || v9Pin?.contentMarkdown || modWiring?.description)
      ? { caption: cleanStr(gDiagram?.caption || v9Pin?.contentMarkdown || modWiring?.description).slice(0, 600) }
      : {}),
    ...(wiringNotes.length > 0 ? { wiringNotes } : {}),
    ...(safetyNote ? { safetyNote } : {}),
  };

  // --- 5. SUBMIT ---
  const gSubmit = findGuideStep('submit');
  const v9Submit = findLegacyV9(['submission', 'final']);
  const modSubmit = findLegacyMod(['submission']);
  const submitTips = normalizeStringList(gSubmit?.tips);
  const submitStep: GuideSubmitStep = {
    stepType: 'submit',
    title: cleanStr(gSubmit?.title) || 'Submit & Get Certificate',
    submissionPrompt:
      cleanStr(gSubmit?.submissionPrompt) ||
      cleanStr(v9Submit?.submissionPrompt || v9Submit?.contentMarkdown) ||
      cleanStr(modSubmit?.content || modSubmit?.description) ||
      cleanStr(data.submissionPrompt) ||
      DEFAULT_SUBMISSION_PROMPT,
    tips: submitTips.length > 0 ? submitTips : DEFAULT_SUBMISSION_TIPS,
  };

  return [introStep, checklistStep, codeStep, diagramStep, submitStep];
}

/**
 * Mirrors clean 5-step guideSteps back into legacy curriculumSteps[] shape
 * so any existing clients/tools reading curriculumSteps remain compatible.
 */
export function guideStepsToLegacyCurriculumSteps(steps: GuideStep[]) {
  const intro = steps.find((s): s is GuideIntroStep => s.stepType === 'intro');
  const checklist = steps.find((s): s is GuideChecklistStep => s.stepType === 'checklist');
  const code = steps.find((s): s is GuideCodeStep => s.stepType === 'code');
  const diagram = steps.find((s): s is GuideDiagramStep => s.stepType === 'diagram');
  const submit = steps.find((s): s is GuideSubmitStep => s.stepType === 'submit');

  return [
    {
      id: 'step-intro',
      order: 1,
      stepType: 'intro' as const,
      title: intro?.title || 'Introduction',
      estimatedMinutes: 10,
      contentMarkdown: intro?.overview || '',
      ...(intro?.coverImageUrl ? { imageUrl: intro.coverImageUrl } : {}),
      ...(checklist?.items?.length
        ? {
            bomItems: checklist.items.map((item) => ({
              partName: item.name,
              qty: item.qty,
              ...(item.linkedPartSlug ? { linkedPartSlug: item.linkedPartSlug } : {}),
            })),
          }
        : {}),
    },
    {
      id: 'step-pin-config',
      order: 2,
      stepType: 'pin_config' as const,
      title: diagram?.title || 'Circuit & Wiring Diagram',
      estimatedMinutes: 20,
      contentMarkdown: [diagram?.caption, diagram?.safetyNote].filter(Boolean).join('\n\n'),
      ...(diagram?.diagramImageUrl ? { imageUrl: diagram.diagramImageUrl } : {}),
      ...(diagram?.wiringNotes?.length
        ? {
            pinConfigs: diagram.wiringNotes.map((w) => ({
              fromComponent: w.from,
              fromPin: '',
              toBoard: w.to,
              toPin: '',
              ...(w.note ? { voltageWarning: w.note } : {}),
            })),
          }
        : {}),
    },
    {
      id: 'step-code',
      order: 3,
      stepType: 'code' as const,
      title: code?.title || 'Code & Upload',
      estimatedMinutes: 15,
      contentMarkdown: code?.instructions || '',
      codeLanguage: code?.language === 'text' ? 'arduino' : code?.language || 'arduino',
      codeSnippet: code?.codeSnippet || '',
    },
    {
      id: 'step-submit',
      order: 4,
      stepType: 'submission' as const,
      title: submit?.title || 'Submit & Get Certificate',
      estimatedMinutes: 5,
      contentMarkdown: submit?.submissionPrompt || DEFAULT_SUBMISSION_PROMPT,
      submissionPrompt: submit?.submissionPrompt || DEFAULT_SUBMISSION_PROMPT,
    },
  ];
}
