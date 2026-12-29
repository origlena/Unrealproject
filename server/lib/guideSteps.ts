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

function unescapeJsonSlashes(text: string): string {
  return text.replace(/\\\//g, '/').replace(/\\n/g, '\n');
}

export function stripInternalDraftText(text: string): string {
  let out = unescapeJsonSlashes(String(text || ''));
  // Remove *Bench Verification Required: ...* or plain Bench Verification Required: ...
  out = out.replace(/^\s*\*?\s*bench\s+verification\s+required\s*:[^\n]*\*?\s*$/gim, '');
  out = out.replace(/\*?\s*bench\s+verification\s+required\s*:[^\n]*\*?/gi, '');
  // Remove parenthetical draft hints such as (Bench-verify pins before publishing)
  out = out.replace(/\(\s*bench[- ]verify[^)\n]*\)/gi, '');
  // Remove explicit internal draft metadata lines
  out = out.replace(/^\s*\*?\s*(?:internal\s+draft\s+note|needsBenchVerification|admin\s+draft\s+note)\s*:[^\n]*\*?\s*$/gim, '');
  return out;
}

export function stripMarkdownSyntax(text: string, opts: { stripListMarkers?: boolean } = {}): string {
  let out = String(text || '').replace(/\r\n/g, '\n');
  // Strip heading markers like ## Title
  out = out.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  // Strip markdown links [label](url) -> label
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');
  // Strip bold **...** / __...__
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '$1');
  out = out.replace(/__([^_\n]+)__/g, '$1');
  // Strip inline code `...`
  out = out.replace(/`([^`\n]+)`/g, '$1');
  // Strip standalone italic *...* phrases
  out = out.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;!?]|$)/g, '$1$2');
  if (opts.stripListMarkers) {
    out = out.replace(/^\s*[-*•]\s+/gm, '');
  }
  out = out.replace(/\n{3,}/g, '\n\n').trim();
  return out;
}

export function sanitizeStudentProse(
  raw: unknown,
  opts: { stripListMarkers?: boolean } = {}
): string {
  const base = cleanStr(raw);
  if (!base) return '';
  return stripMarkdownSyntax(stripInternalDraftText(base), opts);
}

export function formatPhotoCountdown(
  hoursRemaining: number | null | undefined,
  expiresAt?: string | null,
  nowMs: number = Date.now()
): string {
  let hrs: number | null = null;
  if (expiresAt) {
    const parsed = Date.parse(expiresAt);
    if (Number.isFinite(parsed)) {
      hrs = (parsed - nowMs) / 3_600_000;
    }
  }
  if (hrs === null && typeof hoursRemaining === 'number' && Number.isFinite(hoursRemaining)) {
    hrs = hoursRemaining;
  }
  if (hrs === null) {
    return '5 days retention';
  }
  if (hrs <= 0) return 'Expired';
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    const remHours = Math.floor(hrs % 24);
    return remHours > 0 ? `${days}d ${remHours}h left` : `${days}d left`;
  }
  const wholeHours = Math.floor(hrs);
  const remMinutes = Math.max(0, Math.floor((hrs - wholeHours) * 60));
  if (wholeHours >= 1) {
    return remMinutes > 0 ? `${wholeHours}h ${remMinutes}m left` : `${wholeHours}h left`;
  }
  return `${Math.max(1, Math.ceil(hrs * 60))}m left`;
}

function cleanStr(val: unknown): string {
  return typeof val === 'string' ? val.trim() : val == null ? '' : String(val).trim();
}

function sanitizeImageUrl(raw: unknown): string {
  const url = unescapeJsonSlashes(cleanStr(raw));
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

function parseChecklistNameAndQty(rawName: string, rawQty: unknown): { name: string; qty: string | number } {
  const cleanedName = sanitizeStudentProse(rawName, { stripListMarkers: true });
  const prefixMatch = cleanedName.match(/^(\d+)\s*[x×]\s+(.+)$/i);
  const qtyFromPrefix = prefixMatch ? Number(prefixMatch[1]) : null;
  const finalName = prefixMatch ? prefixMatch[2].trim() : cleanedName;

  if (typeof rawQty === 'number' && Number.isFinite(rawQty) && rawQty > 0) {
    if (qtyFromPrefix && qtyFromPrefix > 1 && rawQty === 1) {
      return { name: finalName, qty: qtyFromPrefix };
    }
    return { name: finalName, qty: rawQty };
  }
  if (typeof rawQty === 'string' && rawQty.trim()) {
    const trimmedQty = rawQty.trim().replace(/^[x×]\s*/i, '');
    const numeric = Number(trimmedQty);
    if (qtyFromPrefix && qtyFromPrefix > 1 && numeric === 1) {
      return { name: finalName, qty: qtyFromPrefix };
    }
    return { name: finalName, qty: Number.isFinite(numeric) && numeric > 0 ? numeric : trimmedQty };
  }
  return { name: finalName, qty: qtyFromPrefix && qtyFromPrefix > 0 ? qtyFromPrefix : 1 };
}

function normalizeChecklistItems(raw: unknown): GuideChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  const out: GuideChecklistItem[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const parsed = parseChecklistNameAndQty(item, 1);
      if (parsed.name) out.push({ name: parsed.name, qty: parsed.qty });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, any>;
    const rawName = cleanStr(obj.name || obj.partName || obj.title);
    if (!rawName) continue;
    const parsed = parseChecklistNameAndQty(rawName, obj.qty ?? obj.quantity ?? 1);
    if (!parsed.name) continue;
    const note = sanitizeStudentProse(obj.note || obj.description, { stripListMarkers: true });
    const linkedPartSlug = cleanStr(obj.linkedPartSlug || obj.partSlug);
    out.push({
      name: parsed.name,
      qty: parsed.qty,
      ...(note ? { note } : {}),
      ...(linkedPartSlug ? { linkedPartSlug } : {}),
    });
  }
  return out;
}

function unwrapJsonValue(raw: unknown, maxDepth = 3): unknown {
  let current = raw;
  for (let i = 0; i < maxDepth; i++) {
    if (typeof current !== 'string') break;
    const trimmed = current.trim();
    if (!trimmed) break;
    if (
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
      (trimmed.startsWith('"') && trimmed.endsWith('"'))
    ) {
      try {
        current = JSON.parse(trimmed);
        continue;
      } catch {
        break;
      }
    }
    break;
  }
  return current;
}

function parseWiringEntry(rawEntry: unknown): GuideWiringNote[] {
  const entry = unwrapJsonValue(rawEntry);
  if (Array.isArray(entry)) {
    return entry.flatMap((sub) => parseWiringEntry(sub));
  }
  if (typeof entry === 'string') {
    const lines = entry
      .split(/\r?\n/)
      .map((l) => sanitizeStudentProse(l, { stripListMarkers: true }))
      .filter(Boolean);
    const parsed: GuideWiringNote[] = [];
    for (const line of lines) {
      const arrowParts = line.split(/\s*(?:->|→|=>)\s*/);
      if (arrowParts.length >= 2) {
        const from = arrowParts[0].trim();
        let toRaw = arrowParts.slice(1).join(' -> ').trim();
        let note = '';
        const parenMatch = toRaw.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
        if (parenMatch) {
          toRaw = parenMatch[1].trim();
          note = parenMatch[2].trim();
        }
        if (from || toRaw) {
          parsed.push({
            from: from || 'Component',
            to: toRaw || 'Controller',
            ...(note ? { note } : {}),
          });
        }
      } else if (line) {
        parsed.push({ from: line, to: 'Controller' });
      }
    }
    return parsed;
  }
  if (!entry || typeof entry !== 'object') return [];
  const obj = entry as Record<string, any>;
  const from = sanitizeStudentProse(
    cleanStr(obj.from) ||
      [cleanStr(obj.fromComponent), cleanStr(obj.fromPin)].filter(Boolean).join(' '),
    { stripListMarkers: true }
  );
  const to = sanitizeStudentProse(
    cleanStr(obj.to) ||
      [cleanStr(obj.toBoard || obj.toComponent), cleanStr(obj.toPin)].filter(Boolean).join(' '),
    { stripListMarkers: true }
  );
  const note = sanitizeStudentProse(obj.note || obj.voltageWarning || obj.wireColor, {
    stripListMarkers: true,
  });
  if (!from && !to) return [];
  return [
    {
      from: from || 'Component',
      to: to || 'Controller',
      ...(note ? { note } : {}),
    },
  ];
}

function normalizeWiringNotes(raw: unknown): GuideWiringNote[] {
  const unwrapped = unwrapJsonValue(raw);
  if (typeof unwrapped === 'string') {
    return parseWiringEntry(unwrapped);
  }
  if (!Array.isArray(unwrapped)) return [];
  return unwrapped.flatMap((entry) => parseWiringEntry(entry));
}

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => sanitizeStudentProse(x, { stripListMarkers: true })).filter(Boolean);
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
  const title = sanitizeStudentProse(data.title || data.name || 'Project Kit') || 'Project Kit';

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
  const introOverview =
    sanitizeStudentProse(
      cleanStr(gIntro?.overview) ||
        cleanStr(v9Intro?.contentMarkdown || v9Intro?.content) ||
        cleanStr(modIntro?.content || modIntro?.description) ||
        cleanStr(data.shortDescription || data.description)
    ) || `Follow this simple 5-step guide to build, wire, and verify your ${title}.`;
  const introBuildTime = sanitizeStudentProse(
    gIntro?.buildTime || data.estimatedBuildTime || data.estimatedTime
  );
  const introDifficulty = sanitizeStudentProse(gIntro?.difficulty || data.difficulty);
  const introCoverImageUrl = sanitizeImageUrl(
    gIntro?.coverImageUrl || v9Intro?.imageUrl || data.coverImage || data.thumbnail
  );
  const introStep: GuideIntroStep = {
    stepType: 'intro',
    title: sanitizeStudentProse(gIntro?.title) || 'Introduction',
    overview: introOverview,
    ...(introBuildTime ? { buildTime: introBuildTime } : {}),
    ...(introDifficulty ? { difficulty: introDifficulty } : {}),
    ...(introCoverImageUrl ? { coverImageUrl: introCoverImageUrl } : {}),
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
    title: sanitizeStudentProse(gChecklist?.title) || 'Component Checklist',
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
  const codeInstructions =
    sanitizeStudentProse(
      cleanStr(gCode?.instructions) ||
        cleanStr(v9Code?.contentMarkdown || v9Code?.content) ||
        cleanStr(modCode?.content || modCode?.description)
    ) ||
    (isNoCode
      ? 'This kit requires no coding! Power it on and follow the calibration notes below before moving to the Diagram step.'
      : DEFAULT_CODE_INSTRUCTIONS);
  const codeStep: GuideCodeStep = {
    stepType: 'code',
    title: sanitizeStudentProse(gCode?.title) || (isNoCode ? 'Setup & Calibration' : 'Code & Upload'),
    isNoCode,
    language: isNoCode
      ? normalizeLanguage(gCode?.language || 'text')
      : normalizeLanguage(gCode?.language || v9Code?.codeLanguage || modCode?.codeLanguage || data.codeLanguage || 'arduino'),
    codeSnippet,
    instructions: codeInstructions,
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
    if (gDiagram && gDiagram.wiringNotes !== undefined) {
      const fromGuide = normalizeWiringNotes(gDiagram.wiringNotes);
      if (fromGuide.length > 0) return fromGuide;
    }
    const fromV9 = normalizeWiringNotes(v9Pin?.pinConfigs || v9Pin?.pinConnections);
    if (fromV9.length > 0) return fromV9;
    const fromMod = normalizeWiringNotes(modWiring?.pinConnections || modWiring?.pinConfigs);
    if (fromMod.length > 0) return fromMod;
    const fromData = normalizeWiringNotes(data.pinConfigs);
    if (fromData.length > 0) return fromData;
    const mdText = stripInternalDraftText(cleanStr(v9Pin?.contentMarkdown || modWiring?.description));
    if (mdText) {
      const arrowLines = mdText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => /(?:->|→|=>)/.test(l));
      if (arrowLines.length > 0) {
        return normalizeWiringNotes(arrowLines);
      }
    }
    return [];
  })();

  const rawSafetyNote =
    cleanStr(gDiagram?.safetyNote) ||
    cleanStr(v9Pin?.voltageWarning) ||
    (Array.isArray(data.safetyNotes) ? data.safetyNotes.map(cleanStr).filter(Boolean).join(' ') : cleanStr(data.safetyNotes)) ||
    cleanStr((v9Pin?.pinConfigs || []).find((p: any) => p?.voltageWarning)?.voltageWarning);
  const safetyNote = sanitizeStudentProse(rawSafetyNote, { stripListMarkers: true });

  const explicitDiagramCaption = sanitizeStudentProse(gDiagram?.caption, { stripListMarkers: true });
  const fallbackDiagramCaptionRaw = sanitizeStudentProse(
    v9Pin?.contentMarkdown || modWiring?.description,
    { stripListMarkers: true }
  );
  const diagramCaption = (() => {
    if (explicitDiagramCaption) return explicitDiagramCaption.slice(0, 600);
    if (!fallbackDiagramCaptionRaw) return '';
    if (wiringNotes.length > 0) {
      const nonArrowLines = fallbackDiagramCaptionRaw
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !/(?:->|→|=>)/.test(l));
      return nonArrowLines.join('\n').trim().slice(0, 600);
    }
    return fallbackDiagramCaptionRaw.slice(0, 600);
  })();

  const diagramStep: GuideDiagramStep = {
    stepType: 'diagram',
    title: sanitizeStudentProse(gDiagram?.title) || 'Circuit & Wiring Diagram',
    diagramImageUrl,
    ...(diagramCaption ? { caption: diagramCaption } : {}),
    ...(wiringNotes.length > 0 ? { wiringNotes } : {}),
    ...(safetyNote ? { safetyNote } : {}),
  };

  // --- 5. SUBMIT ---
  const gSubmit = findGuideStep('submit');
  const v9Submit = findLegacyV9(['submission', 'final']);
  const modSubmit = findLegacyMod(['submission']);
  const submitTips = normalizeStringList(gSubmit?.tips);
  const submissionPrompt =
    sanitizeStudentProse(
      cleanStr(gSubmit?.submissionPrompt) ||
        cleanStr(v9Submit?.submissionPrompt || v9Submit?.contentMarkdown) ||
        cleanStr(modSubmit?.content || modSubmit?.description) ||
        cleanStr(data.submissionPrompt)
    ) || DEFAULT_SUBMISSION_PROMPT;
  const submitStep: GuideSubmitStep = {
    stepType: 'submit',
    title: sanitizeStudentProse(gSubmit?.title) || 'Submit & Get Certificate',
    submissionPrompt,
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
