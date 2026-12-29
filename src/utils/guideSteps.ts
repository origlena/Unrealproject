export {
  DEFAULT_CODE_INSTRUCTIONS,
  DEFAULT_SUBMISSION_PROMPT,
  DEFAULT_SUBMISSION_TIPS,
  formatPhotoCountdown,
  guideStepsToLegacyCurriculumSteps,
  normalizeGuideSteps,
  sanitizeStudentProse,
  stripInternalDraftText,
  stripMarkdownSyntax,
} from '../../server/lib/guideSteps';

export type {
  GuideChecklistItem,
  GuideChecklistStep,
  GuideCodeLanguage,
  GuideCodeStep,
  GuideDiagramStep,
  GuideIntroStep,
  GuideStep,
  GuideStepType,
  GuideSubmitStep,
  GuideWiringNote,
} from '../../server/lib/guideSteps';
