# CraftoLearn Website Update → AI Agent Sync Rules

Every pull request or feature change that modifies CraftoLearn's website, API routes, Supabase schema, Learn flow, checkout/payments, or Admin workflows **MUST** keep the Admin AI Copilot in sync.

## Mandatory 5-Step Sync Checklist

1. **Update `server/lib/agentCapabilityManifest.ts`:**
   - Bump `SITE_CAPABILITY_VERSION` (e.g. `v9.2` → `v9.3`).
   - Add or update the corresponding entry in `LAST_SYNCED_FEATURES` (describe new behavior concisely and list routes).
   - Add any new or retired tool names in `REGISTERED_AGENT_TOOLS` under the exact right permission tier.

2. **Sync `server/lib/adminAgentTools.ts`:**
   - Every tool listed in `REGISTERED_AGENT_TOOLS` **must** exist in `ADMIN_AGENT_TOOL_DEFS`, `TOOL_TIER_MAP`, and `executeAdminAgentTool` (enforced by automated tests in `tests/server.test.ts`).
   - Keep Tier 1 strictly read-only, Tier 2 strictly `status: 'draft'` / `active: false`, Tier 3 confirm-gated via HMAC action tokens, and Tier 4 hard-blocked (UTR approval/rejection, refunds/cancels, permanent deletes, secret/role changes).
   - Preserve strict **Kit-Only Learn gating**: `product_type = 'part'` must never unlock Learn guides or grant entitlements.

3. **Sync `server/lib/adminAgent.ts`:**
   - Ensure system prompts rely on `buildManifestPromptSection()` rather than hardcoding stale feature descriptions (e.g., never reintroduce obsolete `/lab/:slug` circuit simulator or Workbench terminology).
   - Add any new diagnostic or playbook keywords to `detectPlaybookFromMessage()` and `detectDataOrActionIntent()`.

4. **Sync `src/components/admin/AdminAiCopilot.tsx`:**
   - Update slash playbooks when user-facing workflows change (e.g., 5-step Learn guide, Submission Verification Queue, Unlock diagnostics).
   - Keep the footer `"Agent Synced · vX"` badge fed directly from `GET /api/admin/ai-agent/providers` (`manifestVersion`).

5. **Run Verification Gate:**
   - `npx tsc --noEmit`
   - `npm run lint`
   - `npm run test:server` (verifies zero manifest/tool drift + failover + Learn unlock invariants)
   - `npm run build`
