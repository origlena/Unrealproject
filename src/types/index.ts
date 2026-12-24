export type UserRole = 'customer' | 'educator' | 'admin';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  phone?: string;
  bio?: string;
  specialization?: string;
  gradeLevel?: string;
  avatarColor?: string;
  shippingAddress?: ShippingAddress;
  createdAt: string;
  updatedAt?: string;
}

export type ProductStatus = 'draft' | 'published' | 'archived';
export type ProjectStatus = 'draft' | 'published' | 'archived';
export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export interface Product {
  id: string;
  name: string;
  slug: string;
  shortDescription?: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  costPrice?: number;
  lowStockThreshold?: number;
  currency: string;
  images?: string[];
  thumbnail?: string;
  categoryId?: string;
  categoryName?: string;
  stock: number;
  sku?: string;
  status: ProductStatus;
  difficulty?: DifficultyLevel;
  estimatedBuildTime?: string;
  recommendedClass?: string;
  learningOutcomes?: string[];
  includedItems?: string[];
  projectId?: string;
  featured?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  imageUrl?: string;
  order?: number;
  status?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AssemblyStep {
  stepNumber: number;
  title: string;
  instructions: string;
  tip?: string;
  imageUrl?: string;
}

export interface PinConnection {
  fromComponent: string;
  fromPin: string;
  toComponent: string;
  toPin: string;
  notes?: string;
}

export interface TroubleshootingItem {
  problem: string;
  possibleCause?: string;
  solution: string;
}

export interface VivaQuestion {
  question: string;
  answer: string;
  concept?: string;
}

export interface ProjectStep {
  title: string;
  instruction: string;
  tips?: string;
  image?: string;
}

export interface ProjectVivaQuestion {
  question: string;
  answer: string;
  concept: string;
}

export interface ProjectModule {
  id: string;
  title: string;
  type: 'intro' | 'components' | 'assembly' | 'wiring' | 'programming' | 'testing' | 'theory' | 'troubleshooting' | 'viva' | 'docs';
  summary: string;
  content: string;
  steps?: ProjectStep[];
  codeSnippet?: string;
  codeLanguage?: string;
  diagramUrl?: string;
  vivaQuestions?: ProjectVivaQuestion[];
}

export interface ProjectModuleData {
  introduction?: {
    title?: string;
    content?: string;
  };
  assembly?: {
    title?: string;
    steps?: AssemblyStep[];
  };
  wiring?: {
    title?: string;
    diagramUrl?: string;
    connections?: PinConnection[];
  };
  code?: {
    title?: string;
    language?: string;
    codeSnippet?: string;
    explanation?: string;
    downloadUrl?: string;
  };
  testing?: {
    title?: string;
    checklist?: string[];
  };
  howItWorks?: {
    title?: string;
    scientificPrinciple?: string;
    realWorldApplications?: string[];
  };
  troubleshooting?: {
    title?: string;
    items?: TroubleshootingItem[];
  };
  viva?: {
    title?: string;
    questions?: VivaQuestion[];
  };
  documentation?: {
    title?: string;
    notes?: string;
  };
  [key: string]: any;
}

export interface ProjectComponent {
  name: string;
  quantity?: string | number;
  description?: string;
  image?: string;
  isRequired: boolean;
}

export interface BuildStep {
  id: string;
  stepNumber: number;
  title: string;
  description: string;
  image?: string;
  diagram?: string;
  videoUrl?: string;
  estimatedTime?: string;
  tips?: string;
  warnings?: string;
}

export interface WiringInformation {
  diagram?: string;
  instructions?: string;
  notes?: string;
}

export interface CodeBlock {
  language: string;
  code: string;
  explanation?: string;
}

export interface TestingInstruction {
  beforeTesting?: string;
  procedure?: string;
  expectedBehavior?: string;
}

export interface ProjectKitContentItem {
  name: string;
  quantity: number | string;
  description?: string;
  isIncluded?: boolean;
  componentId?: string;
}

export interface ProjectSpecification {
  label: string;
  value: string;
}

export interface ProjectLabModule {
  id: string;
  title: string;
  slug?: string;
  description?: string;
  order: number;
  type: 'intro' | 'components' | 'assembly' | 'wiring' | 'programming' | 'testing' | 'theory' | 'troubleshooting' | 'viva' | 'submission' | 'video' | 'resources';
  content?: string;
  image?: string;
  videoUrl?: string;
  diagram?: string;
  code?: string;
  codeLanguage?: string;
  estimatedTime?: string;
  published: boolean;
  steps?: ProjectStep[];
  pinConnections?: PinConnection[];
  troubleshootingItems?: TroubleshootingItem[];
  vivaQuestions?: ProjectVivaQuestion[];
  submissionRequirements?: {
    requirePhotos?: boolean;
    requireVideo?: boolean;
    requireCodeLink?: boolean;
    requireReflection?: boolean;
    instructions?: string;
  };
  resources?: Array<{ title: string; url: string; type: string }>;
}

export interface WiringNode {
  id: string;
  name: string;
  type?: string;
  pin?: string;
  voltage?: string;
  description?: string;
  x?: number;
  y?: number;
}

export interface WiringConnection {
  id: string;
  from: string;
  to: string;
  fromPin?: string;
  toPin?: string;
  wireColor?: string;
  signalType?: string;
  voltage?: string;
  notes?: string;
}

export interface InteractiveWiringDiagram {
  nodes: WiringNode[];
  connections: WiringConnection[];
}

export interface Project {
  id: string;
  title: string;
  slug: string;
  shortDescription?: string;
  description: string;
  coverImage?: string;
  gallery?: string[];
  status: ProjectStatus;
  difficulty: DifficultyLevel;
  estimatedBuildTime?: string;
  targetAge?: string; // targetAge/Class
  category?: string;

  // Marketplace Pricing & Stock (Physical Kit Product)
  price?: number;
  compareAtPrice?: number;
  originalPrice?: number;
  stock?: number;
  sku?: string;
  kitContents?: ProjectKitContentItem[];
  specifications?: ProjectSpecification[];
  
  // Learning Objectives (Marketplace Summary)
  learningObjectives?: string[];
  concepts?: string[];
  skills?: string[];
  
  // Hardware & Kit Contents
  requiredComponents?: ProjectComponent[];
  optionalComponents?: ProjectComponent[];
  safetyNotes?: string;
  
  // Build
  buildSteps?: BuildStep[];
  wiringInformation?: WiringInformation;
  interactiveWiringDiagram?: InteractiveWiringDiagram;
  code?: CodeBlock;
  testingInstructions?: TestingInstruction;
  troubleshooting?: TroubleshootingItem[];
  
  // Lab
  labEnabled?: boolean;
  modules?: ProjectLabModule[];
  
  // SEO
  metaTitle?: string;
  metaDescription?: string;

  // Legacy/Compatible
  thumbnail?: string;
  estimatedTime?: string;
  recommendedAge?: string;
  components?: string[];
  productId?: string;
  featured?: boolean;
  
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type PaymentStatus = 'pending' | 'verification_pending' | 'verified' | 'paid' | 'rejected' | 'failed' | 'refunded';
export type OrderStatus = 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';

export interface ShippingAddress {
  fullName: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  productSlug: string;
  price: number;
  quantity: number;
  thumbnail?: string;
  projectId?: string | null;
  linkedProjectSlug?: string | null;
}

export interface Order {
  id: string;
  userId: string;
  userEmail: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  currency: string;
  paymentMethod?: string;
  paymentStatus: PaymentStatus;
  paymentProofUrl?: string;
  paymentProofSubmittedAt?: string;
  paymentProofNotes?: string;
  paymentVerifiedAt?: string;
  paymentVerifiedBy?: string;
  paymentRejectedAt?: string;
  paymentRejectedBy?: string;
  paymentRejectionReason?: string;
  orderStatus: OrderStatus;
  trackingNumber?: string;
  shippingAddress: ShippingAddress;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category?: string;
  order?: number;
  createdAt: string;
}

export interface HeroBanner {
  id: string;
  title: string;
  imageUrl: string;
  mobileImageUrl?: string;
  linkUrl: string;
  isActive: boolean;
  order: number;
  createdAt: string;
  updatedAt?: string;
}

export interface SiteAnnouncement {
  id: string;
  title: string;
  message: string;
  active: boolean;
  type?: 'info' | 'promotion' | 'alert' | 'sale' | 'event' | 'coupon';
  badgeText?: string;
  linkUrl?: string;
  couponCode?: string;
  order?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface SiteSettings {
  storeName: string;
  tagline: string;
  supportEmail: string;
  supportPhone?: string;
  currencySymbol: string;
  currencyCode: string;
  freeShippingThreshold: number;
  standardShippingFee: number;
  paymentGatewayNotice: string;
  heroImage?: string;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minSpend: number;
  minOrderAmount?: number;
  isActive: boolean;
  active?: boolean;
  expiryDate: string;
  usageLimit: number;
  usedCount: number;
  description?: string;
  createdAt: string;
}

export interface FeedbackItem {
  id: string;
  message: string;
  rating?: number;
  userId?: string;
  userEmail?: string;
  name?: string;
  subject?: string;
  inquiryType?: string;
  projectName?: string;
  isFeatured?: boolean;
  isApproved?: boolean;
  verifiedBuyer?: boolean;
  adminReply?: string;
  timestamp: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SiteStats {
  averageRating: number;
  totalReviews: number;
  happyCustomers: number;
  projectsBuilt: number;
  projectCategories: number;
}

export interface UserProjectProgress {
  id?: string;
  userId: string;
  projectId: string;
  projectSlug?: string;
  completedSteps: string[];
  completedModules: string[];
  totalSteps?: number;
  isCompleted: boolean;
  lastAccessedAt: string;
  updatedAt: string;
}

export type SubmissionStatus = 'pending' | 'reviewed' | 'approved' | 'changes_requested';

export interface ProjectSubmission {
  id: string;
  userId: string;
  userEmail: string;
  userName?: string;
  projectId: string;
  projectTitle: string;
  projectSlug: string;
  photoUrls: string[];
  videoUrl?: string;
  description: string;
  codeUrl?: string;
  reflection?: string;
  status: SubmissionStatus;
  feedback?: string;
  createdAt: string;
  updatedAt: string;
  reviewedAt?: string;
  approvedAt?: string;
  approvedBy?: string;
  certificateId?: string;
  labEvidenceId?: string;
  labEvidence?: LabEvidenceSnapshot;
}

export type CertificateStatus = 'active' | 'revoked';

export interface CertificateSignatory {
  id: string; // 'signatory_1' | 'signatory_2'
  name: string;
  designation: string;
  organization?: string;
  signatureUrl?: string; // Data URL or storage URL
  enabled: boolean;
}

export interface CertificateSettings {
  signatory1: CertificateSignatory;
  signatory2: CertificateSignatory;
  updatedAt?: string;
  updatedBy?: string;
}

export interface Certificate {
  id: string;
  certificateId: string;
  userId: string;
  userEmail: string;
  projectId: string;
  submissionId: string;
  studentNameSnapshot: string;
  projectNameSnapshot: string;
  projectSlug: string;
  projectCategory?: string;
  projectDifficulty?: string;
  projectDescription?: string;
  projectSkills?: string[];
  projectKitComponents?: string[];
  hoursEstimate?: string;
  issuedAt: string;
  approvedBy: string;
  verificationId: string;
  status: CertificateStatus;
  signatoriesSnapshot?: CertificateSignatory[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicCertificateVerification {
  isValid: boolean;
  certificateId?: string;
  studentName?: string;
  projectName?: string;
  projectCategory?: string;
  projectDifficulty?: string;
  projectSkills?: string[];
  projectDescription?: string;
  issuedAt?: string;
  status?: 'VERIFIED' | 'REVOKED' | 'NOT_FOUND' | 'ERROR';
  projectSlug?: string;
  verifiedAt: string;
  message?: string;
}

export interface WishlistData {
  projectIds: string[];
  productIds: string[];
  updatedAt?: string;
}

export interface MappedComponentPart {
  componentName: string;
  quantity: number | string;
  isRequired?: boolean;
  description?: string;
  matchedProduct?: Product;
  isAvailable: boolean;
  compatibleAlternatives?: Product[];
}

export type ShowcaseVisibility = 'draft' | 'published';
export type ShowcaseModerationStatus = 'pending_review' | 'approved' | 'rejected' | 'hidden';

export interface ProjectShowcase {
  id: string;
  userId: string;
  makerDisplayName: string;
  makerUsername?: string;
  makerAvatarColor?: string;
  projectId: string;
  projectTitle: string;
  projectSlug: string;
  projectCategory?: string;
  projectDifficulty?: string;
  title: string;
  description: string;
  whatIBuilt: string;
  skills: string[];
  componentsUsed?: string[];
  challenges?: string;
  lessonsLearned?: string;
  media: string[];
  videoUrl?: string;
  visibility: ShowcaseVisibility;
  moderationStatus: ShowcaseModerationStatus;
  rejectionReason?: string;
  isFeatured: boolean;
  certificateId?: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface MakerProfile {
  userId: string;
  displayName: string;
  username: string; // unique slug for /maker/:username
  avatarColor?: string;
  bio?: string;
  specialization?: string;
  gradeLevel?: string;
  skills: string[];
  isPublic: boolean;
  interests?: string[];
  githubUrl?: string;
  portfolioUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EligibleShowcaseProject {
  project: Project;
  completedAt?: string;
  certificate?: Certificate;
  submission?: ProjectSubmission;
  hasExistingShowcase?: boolean;
  existingShowcaseId?: string;
}

// ==========================================
// V2.5 Classroom / Batch LMS Types
// ==========================================

export type ClassroomStatus = 'active' | 'archived';

export interface Classroom {
  id: string;
  ownerEducatorId: string;
  educatorName: string;
  educatorEmail?: string;
  name: string;
  description: string;
  gradeLevel: string;
  focus: string;
  session: string;
  joinCode: string;
  status: ClassroomStatus;
  startDate?: string;
  endDate?: string;
  studentCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type EnrollmentStatus = 'active' | 'dropped';

export interface ClassroomEnrollment {
  id: string;
  classroomId: string;
  studentUserId: string;
  studentName: string;
  studentAvatarColor?: string;
  joinedAt: string;
  status: EnrollmentStatus;
}

export type AssignmentStatus = 'active' | 'closed';

export interface ClassroomAssignment {
  id: string;
  classroomId: string;
  projectId: string;
  projectTitle: string;
  projectSlug: string;
  instructions: string;
  assignedBy: string;
  assignedAt: string;
  dueDate?: string;
  status: AssignmentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ClassroomFeedback {
  id: string;
  classroomId: string;
  assignmentId: string;
  projectId: string;
  studentUserId: string;
  submissionId: string;
  educatorId: string;
  educatorName: string;
  feedbackText: string;
  reviewAction: 'approved' | 'changes_requested';
  createdAt: string;
  updatedAt: string;
}

export interface StudentAssignmentProgress {
  assignmentId: string;
  projectId: string;
  projectTitle: string;
  projectSlug: string;
  dueDate?: string;
  instructions?: string;
  assignmentStatus: AssignmentStatus;
  learnAccess: boolean;
  learningProgressPercent: number;
  learningCompleted: boolean;
  submissionStatus?: SubmissionStatus;
  submissionId?: string;
  submissionDate?: string;
  certificateIssued: boolean;
  certificateId?: string;
  lastActivityAt?: string;
  teacherFeedback?: string;
  teacherFeedbackDate?: string;
}

export interface ClassroomStudentProgressItem {
  studentUserId: string;
  studentName: string;
  avatarColor?: string;
  makerUsername?: string;
  joinedAt: string;
  assignments: StudentAssignmentProgress[];
  overallCompletionPercent: number;
  completedAssignmentsCount: number;
  totalAssignmentsCount: number;
  certificatesCount: number;
}

export interface ClassroomAnalytics {
  totalStudents: number;
  totalAssignments: number;
  studentsWithLearnAccess: number;
  studentsStarted: number;
  studentsCompletedCurriculum: number;
  submissionsCount: number;
  awaitingReviewCount: number;
  approvedCount: number;
  needsRevisionCount: number;
  certificatesIssuedCount: number;
}

// ==========================================
// V2.6 Advanced Digital STEM Lab Types
// ==========================================

export type LabPinType = 'power_vcc' | 'ground' | 'digital_io' | 'analog_in' | 'pwm_out' | 'i2c_sda' | 'i2c_scl' | 'serial_rx' | 'serial_tx';

export interface LabPin {
  id: string;
  name: string;
  type: LabPinType;
  voltageRating?: string;
  isPWM?: boolean;
  description?: string;
}

export type LabComponentCategory = 'mcu' | 'sensor' | 'actuator' | 'power' | 'display' | 'passive' | 'breadboard';

export interface LabComponentSpec {
  id: string;
  name: string;
  category: LabComponentCategory;
  operatingVoltage: string;
  recommendedVoltage: string;
  maxCurrentDraw: string;
  description: string;
  pins: LabPin[];
  failureModes: string[];
  tips: string[];
  dimensions?: { width: number; height: number };
}

export interface LabCircuitNode {
  id: string;
  componentId: string;
  name: string;
  category: LabComponentCategory;
  x: number;
  y: number;
  pins: LabPin[];
  operatingVoltage?: string;
  customLabel?: string;
}

export interface LabCircuitWire {
  id: string;
  fromNodeId: string;
  fromPinId: string;
  toNodeId: string;
  toPinId: string;
  wireColor: string; // Hex color: '#ef4444' (5V), '#1c1917' (GND), '#10b981' (Signal), etc.
  signalType: string;
  voltage?: string;
  notes?: string;
}

export type ValidationStatus = 'PASS' | 'FAIL' | 'UNKNOWN';

export interface CircuitValidationIssue {
  type: 'error' | 'warning' | 'info';
  title: string;
  message: string;
  affectedNodes?: string[];
  affectedPins?: string[];
  fixSuggestion?: string;
}

export interface CircuitRuleResult {
  ruleId: string;
  name: string;
  status: ValidationStatus;
  description: string;
  details?: string;
}

export interface CircuitValidationResult {
  overallStatus: ValidationStatus;
  score: number; // 0 to 100
  issues: CircuitValidationIssue[];
  rules: CircuitRuleResult[];
  metrics: {
    totalNodes: number;
    totalWires: number;
    hasCommonGround: boolean;
    hasPowerRail: boolean;
    shortCircuitDetected: boolean;
    floatingSensorsCount: number;
  };
  validatedAt: string;
}

export type CodeLanguage = 'cpp' | 'python' | 'pseudocode';

export interface DeclaredPinUsage {
  pinName: string;
  pinNumber: string | number;
  mode?: 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP';
  codeLine?: number;
}

export interface CodeValidationResult {
  isValid: boolean;
  syntaxStatus: 'PASS' | 'FAIL' | 'UNKNOWN';
  declaredPins: DeclaredPinUsage[];
  usedLibraries: string[];
  timingAnalysis: {
    hasBlockingDelay: boolean;
    longestDelayMs: number;
    usesMillis: boolean;
    rating: 'NON_BLOCKING_OPTIMAL' | 'MODERATE_DELAYS' | 'HEAVY_BLOCKING_WARNING';
  };
  syntaxErrors: string[];
  recommendations: string[];
  validatedAt: string;
}

export interface PinCorrelationMatch {
  pinIdentifier: string;
  circuitConnection?: {
    nodeName: string;
    pinName: string;
    signalType: string;
  };
  codeDeclaration?: {
    pinName: string;
    pinNumber: string | number;
    mode?: string;
  };
  status: 'MATCH' | 'MISMATCH' | 'CIRCUIT_ONLY' | 'CODE_ONLY';
  message: string;
}

export interface CircuitCodeCorrelation {
  overallStatus: ValidationStatus;
  matchesCount: number;
  mismatchesCount: number;
  correlations: PinCorrelationMatch[];
  summary: string;
}

export interface ExperimentParameterSlider {
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  currentValue: number;
  description?: string;
}

export interface LiveTelemetrySample {
  timestamp: string;
  channel: string;
  value: number | string;
  unit?: string;
}

export interface StudentObservation {
  id: string;
  trialNumber: number;
  inputParameters: Record<string, number | string>;
  expectedOutput: string;
  observedOutput: string;
  notes: string;
  timestamp: string;
}

export interface LabMilestones {
  circuitBuilt: boolean;
  circuitVerified: boolean;
  codeValidated: boolean;
  circuitCodeCorrelated: boolean;
  experimentsExecuted: boolean;
  observationsLogged: boolean;
  evidenceCompiled: boolean;
}

export interface LabEvidenceSnapshot {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  projectId: string;
  projectTitle: string;
  projectSlug: string;
  circuitSummary: {
    nodeCount: number;
    wireCount: number;
    componentsList: string[];
    validationStatus: ValidationStatus;
    validationScore: number;
  };
  codeSummary: {
    language: CodeLanguage;
    snippet: string;
    syntaxStatus: 'PASS' | 'FAIL' | 'UNKNOWN';
    declaredPins: string[];
    usesNonBlockingTiming: boolean;
  };
  correlationSummary: {
    status: ValidationStatus;
    matchedCount: number;
    mismatchCount: number;
  };
  experimentSummary: {
    trialsCount: number;
    observations: StudentObservation[];
  };
  studentReflection: string;
  createdAt: string;
  isVerified: boolean;
}

export interface DigitalLabSession {
  id: string;
  userId: string;
  projectId: string;
  projectSlug: string;
  circuitNodes: LabCircuitNode[];
  circuitWires: LabCircuitWire[];
  circuitValidation?: CircuitValidationResult;
  code: string;
  codeLanguage: CodeLanguage;
  codeValidation?: CodeValidationResult;
  correlation?: CircuitCodeCorrelation;
  observations: StudentObservation[];
  milestones: LabMilestones;
  evidenceSnapshot?: LabEvidenceSnapshot;
  lastActiveTab?: string;
  createdAt: string;
  updatedAt: string;
}


