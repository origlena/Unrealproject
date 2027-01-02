export type UserRole = 'customer' | 'educator' | 'admin';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoURL?: string;
  role: UserRole;
  phone?: string;
  phoneVerified?: boolean;
  bio?: string;
  specialization?: string;
  gradeLevel?: string;
  educationLevel?: string;
  institution?: string;
  stemFocus?: string[];
  city?: string;
  state?: string;
  contactEmail?: string;
  authProvider?: string;
  profileCompleted?: boolean;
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
  linkedProjectSlug?: string;
  productType?: 'kit' | 'part';
  product_type?: 'kit' | 'part';
  specs?: string[];
  tags?: string[];
  featured?: boolean;
  conceptImage?: boolean;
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
  vivaQuestions?: ProjectVivaQuestion[];
  submissionPrompt?: string;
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
  curriculumSteps?: CurriculumStep[];
  submissionPrompt?: string;
  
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
export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type AddressLabel = 'Home' | 'Work' | 'Hostel' | 'Other';

export interface SavedAddress {
  id: string;
  userId: string;
  label: AddressLabel;
  customLabel?: string;
  fullName: string;
  phone: string;
  altPhone?: string;
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  deliveryInstructions?: string;
  latitude: number | null;
  longitude: number | null;
  formattedMapAddress?: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AddressPayload {
  label: AddressLabel;
  customLabel?: string;
  fullName: string;
  phone: string;
  altPhone?: string;
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  deliveryInstructions?: string;
  latitude?: number | null;
  longitude?: number | null;
  formattedMapAddress?: string;
  isDefault?: boolean;
}

export interface GeoLocationResult {
  latitude: number;
  longitude: number;
  localityTitle: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  formattedMapAddress: string;
  countryCode?: string;
}

export interface GeoSearchSuggestion {
  displayName: string;
  localityTitle: string;
  lat: number;
  lng: number;
  pincode: string;
  city: string;
  state: string;
  addressLine2: string;
}

export interface ShippingAddress {
  savedAddressId?: string | null;
  label?: AddressLabel | null;
  customLabel?: string;
  fullName: string;
  email: string;
  phone: string;
  altPhone?: string;
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  deliveryInstructions?: string;
  latitude?: number | null;
  longitude?: number | null;
  formattedMapAddress?: string;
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
  itemType?: 'product' | 'project' | 'part';
  productType?: 'kit' | 'part';
  projectSlug?: string | null;
  product_id?: string;
  project_id?: string | null;
  item_type?: 'product' | 'project' | 'part';
  product_type?: 'kit' | 'part';
  project_slug?: string | null;
}

export interface Order {
  id: string;
  orderNumber?: string;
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
  paymentVerifiedAt?: string;
  paymentVerifiedBy?: string;
  paymentRejectedAt?: string;
  paymentRejectedBy?: string;
  paymentRejectionReason?: string;
  utrNumber?: string;
  orderStatus: OrderStatus;
  trackingNumber?: string;
  courierName?: string;
  trackingUrl?: string;
  hasDigitalLab?: boolean;
  unlockedLabSlugs?: string[];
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

export interface AppliedCoupon {
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  discountAmount: number;
  minOrderAmount: number;
  description?: string | null;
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

export type SubmissionStatus = 'pending' | 'reviewed' | 'approved' | 'rejected' | 'expired' | 'changes_requested';

export interface ProjectSubmission {
  id: string;
  userId: string;
  userEmail: string;
  userName?: string;
  projectId: string;
  projectTitle: string;
  projectSlug: string;
  photoUrls: string[];
  photoSignedUrl?: string | null;
  photoExpiresAt?: string | null;
  photoPurgedAt?: string | null;
  hoursRemaining?: number | null;
  buildNote?: string;
  videoUrl?: string;
  description: string;
  codeUrl?: string;
  reflection?: string;
  status: SubmissionStatus;
  feedback?: string;
  reviewNote?: string;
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
  title?: string;
  organization?: string;
  signatureUrl?: string; // Data URL or storage URL
  enabled: boolean;
}

export interface CertificateSettings {
  issuerName?: string;
  issuerTagline?: string;
  certificatePrefix?: string;
  certificateTitle?: string;
  bodyStatement?: string;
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
  verificationUrl?: string;
  issuerName?: string;
  issuerTagline?: string;
  certificateTitle?: string;
  bodyStatement?: string;
  status: CertificateStatus;
  signatory1?: CertificateSignatory;
  signatory2?: CertificateSignatory;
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
  issuerName?: string;
  issuerTagline?: string;
  verificationUrl?: string;
  signatoriesSnapshot?: CertificateSignatory[];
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


