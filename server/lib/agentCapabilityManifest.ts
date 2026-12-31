/**
 * Single Source of Truth for CraftoLearn Website <-> Admin AI Agent Synchronization.
 *
 * Whenever a website feature, DB schema, API route, Learn guide step, or Admin tool changes:
 * 1. Bump SITE_CAPABILITY_VERSION
 * 2. Update LAST_SYNCED_FEATURES
 * 3. Add/update the matching entry in REGISTERED_AGENT_TOOLS
 * 4. Keep tests/server.test.ts manifest-integrity test green!
 *
 * See AGENT_SYNC_RULES.md at repository root for full checklist.
 */

export const SITE_CAPABILITY_VERSION = 'v9.4';

export interface SyncedFeatureNote {
  area: string;
  summary: string;
  routes?: string[];
}

export const LAST_SYNCED_FEATURES: SyncedFeatureNote[] = [
  {
    area: '5-Step Linear Learn Guide',
    summary:
      'Clean student Learn flow with 5 ordered steps: 1. Intro -> 2. Component Checklist -> 3. Code -> 4. Diagram (Image) -> 5. Submit (5-day expiring photo + dual-signature CL-CERT-* certificate). Zero Workbench/circuit-simulator clutter.',
    routes: ['/learn', '/learn/:slug', '/api/learn', '/api/learn/:slug', '/api/mobile/learn', '/api/mobile/learn/:slug'],
  },
  {
    area: 'Dual-Source Kit Entitlement & Auto-Heal',
    summary:
      'Idempotent server-side grantKitEntitlementsForOrder() runs on UPI bridge webhook, manual UTR auto-match, admin UTR approval, and payment webhook finalization. Dual-source resolver checks BOTH user_entitlements (id & user_id) AND paid/confirmed orders (items & data.items), strictly rejecting spare parts (product_type="part").',
    routes: ['/api/learn', '/api/mobile/learn', '/api/mobile/orders', '/api/webhooks/upi-bridge'],
  },
  {
    area: 'Admin Verification Queue & Certificates',
    summary:
      'Approve/reject expiring student build photos in /admin -> Learning -> Submissions to issue verifiable dual-signature CL-CERT-* certificates.',
    routes: ['/api/admin/submissions', '/api/admin/submissions/:id/review', '/api/certificates/:certId'],
  },
  {
    area: 'Unified Catalog (Kit = Project Kit)',
    summary:
      'Single Source of Truth: public.products with product_type="kit" auto-syncs to public.projects via catalogSync.ts; spare parts (product_type="part") stay strictly unlinked from Learn Guides.',
    routes: ['/kits', '/parts', '/api/store/products', '/api/store/projects'],
  },
  {
    area: 'Zero-Fee Unique-Paise UPI & Push Notifications',
    summary:
      'Locked unique-paise UPI sessions, CraftoPay Bridge HMAC webhook, manual 12-digit UTR queue, FCM HTTP v1 push notifications, and in-app notification center.',
    routes: ['/api/payments/upi/*', '/api/webhooks/upi-bridge', '/api/admin/upi/resolve', '/api/notifications'],
  },
  {
    area: 'Multi-Provider AI Copilot (Gemini / Groq / OpenRouter)',
    summary:
      '3 Gemini models, 3 Groq models, and 4+ OpenRouter models with intent-based Deep/Fast auto-routing, HTTP 404/429/400/5xx model-level failover, and fallbackTrail observability.',
    routes: ['/api/admin/ai-agent/providers', '/api/admin/ai-agent/chat', '/api/admin/ai-agent/test-provider'],
  },
  {
    area: 'Dedicated Gmail SMTP & 6-Digit Email OTP',
    summary:
      'Centralized serverless-safe SMTP mailer (craftolearn@gmail.com) powering 6-digit HMAC-hashed email OTP verification on Web & Mobile signup, Admin SMTP health monitoring, and confirmation-gated support emails.',
    routes: ['/api/auth/otp/send', '/api/auth/otp/verify-signup', '/api/mobile/auth/otp/send', '/api/mobile/auth/signup-verified', '/api/admin/email/status', '/api/admin/email/test'],
  },
  {
    area: 'WhatsApp Onboarding (/complete-profile), Navigation Tiles & Feedback Sync',
    summary:
      'First-time WhatsApp OTP onboarding via /complete-profile with graceful schema fallback (existing Email-linked accounts untouched), portal-rendered FeedbackModal + standalone /feedback page, 6 compact Home Navigation Tiles replacing bottom keyword pills, and synced mobile endpoints.',
    routes: [
      '/complete-profile',
      '/feedback',
      '/api/auth/complete-profile',
      '/api/mobile/auth/complete-profile',
      '/api/mobile/auth/whatsapp-otp/verify',
      '/api/mobile/feedback/me',
      '/api/mobile/feedback',
    ],
  },
];

export interface RegisteredAgentToolsByTier {
  tier1Read: string[];
  tier2Draft: string[];
  tier3ConfirmGated: string[];
  tier4Blocked: string[];
}

export const REGISTERED_AGENT_TOOLS: RegisteredAgentToolsByTier = {
  tier1Read: [
    'analyze_store_metrics',
    'get_pending_ops_queue',
    'audit_catalog_health',
    'search_catalog',
    'search_orders',
    'analyze_feedback_and_reviews',
    'list_storefront_and_marketing',
    'inspect_database_schema',
    'query_supabase_table',
    'get_entity_full_record',
    'list_submissions_and_certificates',
    'lookup_customer_360',
    'diagnose_user_learn_unlock',
    'get_email_activity',
  ],
  tier2Draft: [
    'draft_project_kit',
    'draft_spare_part',
    'bulk_draft_spare_parts',
    'draft_lab_curriculum',
    'draft_complete_kit_bundle',
    'draft_category',
    'draft_coupon',
    'draft_faq_or_announcement',
  ],
  tier3ConfirmGated: [
    'propose_update_product_pricing_stock',
    'propose_update_product_details',
    'propose_unlink_part_from_lab',
    'propose_bulk_update_stock_or_price',
    'propose_sync_kits_to_labs',
    'propose_toggle_coupon',
    'propose_send_broadcast',
    'propose_update_order_tracking',
    'propose_update_lab_section',
    'propose_review_submission',
    'propose_manage_certificate',
    'propose_grant_lab_entitlement',
    'propose_repair_order_entitlements',
    'propose_moderate_review_or_feedback',
    'propose_update_storefront_content',
    'propose_send_email',
  ],
  tier4Blocked: ['explain_restricted_action'],
};

export function getAllRegisteredManifestToolNames(): string[] {
  return [
    ...REGISTERED_AGENT_TOOLS.tier1Read,
    ...REGISTERED_AGENT_TOOLS.tier2Draft,
    ...REGISTERED_AGENT_TOOLS.tier3ConfirmGated,
    ...REGISTERED_AGENT_TOOLS.tier4Blocked,
  ];
}

export function buildManifestPromptSection(): string {
  const featureLines = LAST_SYNCED_FEATURES.map(
    (f) => `- **${f.area}**: ${f.summary}`
  ).join('\n');

  return `LIVE PLATFORM CAPABILITY MANIFEST (${SITE_CAPABILITY_VERSION}):
${featureLines}

ACTIVE TOOL INVENTORY BY TIER:
- Tier 1 (Read/Diagnose): ${REGISTERED_AGENT_TOOLS.tier1Read.join(', ')}
- Tier 2 (Safe Drafts): ${REGISTERED_AGENT_TOOLS.tier2Draft.join(', ')}
- Tier 3 (Confirm-Gated): ${REGISTERED_AGENT_TOOLS.tier3ConfirmGated.join(', ')}
- Tier 4 (Blocked): ${REGISTERED_AGENT_TOOLS.tier4Blocked.join(', ')}`;
}
