import express, { Request, Response } from 'express';
import {
  getProviderRegistry,
  ProviderId,
  ProviderSelection,
  testProviderConnectivity,
} from './aiProviders.js';
import {
  AgentGroundingError,
  logAdminAiAudit,
  PlaybookId,
  runAdminAgent,
} from './adminAgent.js';
import { executeConfirmedAction } from './adminAgentTools.js';
import {
  getAllRegisteredManifestToolNames,
  LAST_SYNCED_FEATURES,
  SITE_CAPABILITY_VERSION,
} from './agentCapabilityManifest.js';
import { isSupabaseMissingTableError, requireSupabaseAdmin, SupabaseConfigError } from './supabaseAdmin.js';
import type { AuthenticatedRequest } from './authMiddleware.js';

import type { SendEmailOptions, SendEmailResult } from './mailer.js';

export interface AdminAgentRouterDeps {
  supabaseOverride?: any;
  fetchImpl?: typeof fetch;
  actionSecret?: string;
  sendEmailFn?: (opts: SendEmailOptions) => Promise<SendEmailResult>;
  onInvalidateSeoCache?: () => void;
}

const VALID_PROVIDERS = new Set<string>(['auto', 'gemini', 'openai', 'anthropic', 'groq', 'openrouter']);
const VALID_PLAYBOOKS = new Set<string>([
  'morning_ops',
  'catalog_audit',
  'revenue_insights',
  'inspect_db',
  'review_submissions',
  'draft_kit_v9',
]);

function resolveSupabase(override?: any) {
  return override || requireSupabaseAdmin();
}

function getAdminActor(req: Request): { uid: string; email?: string; name?: string } {
  const user = (req as AuthenticatedRequest).user;
  return {
    uid: String(user?.uid || ''),
    email: user?.email ? String(user.email) : undefined,
    name: user?.name ? String(user.name) : undefined,
  };
}

export function createAdminAgentRouter(deps: AdminAgentRouterDeps = {}) {
  const router = express.Router();

  // GET /api/admin/ai-agent/providers
  router.get('/providers', (_req: Request, res: Response) => {
    const providers = getProviderRegistry();
    return res.status(200).json({
      ok: true,
      data: {
        providers,
        defaultRoute: 'auto',
        anyConfigured: providers.some((p) => p.configured),
        manifestVersion: SITE_CAPABILITY_VERSION,
        syncedFeatures: LAST_SYNCED_FEATURES,
        registeredToolCount: getAllRegisteredManifestToolNames().length,
        capabilities: {
          maxRounds: 6,
          wallClockBudgetSec: 45,
          tiers: [
            { tier: 1, name: 'Read & Analytics', mode: 'auto' },
            { tier: 2, name: 'Safe Draft Creation', mode: 'draft_only' },
            { tier: 3, name: 'Confirm-Gated Mutations', mode: 'confirm_token' },
            { tier: 4, name: 'High-Risk Ops (UTR/Refund/Delete)', mode: 'blocked' },
          ],
        },
      },
    });
  });

  // POST /api/admin/ai-agent/chat
  router.post('/chat', async (req: Request, res: Response) => {
    try {
      const adminUser = getAdminActor(req);
      if (!adminUser.uid) {
        return res.status(401).json({ ok: false, error: 'Authentication required.' });
      }

      const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!rawMessage) {
        return res.status(400).json({ ok: false, error: 'Please enter a message for CraftoLearn Admin Copilot.' });
      }
      if (rawMessage.length > 4000) {
        return res.status(400).json({ ok: false, error: 'Message exceeds 4,000 character limit.' });
      }

      const rawProvider = String(req.body?.provider || 'auto').trim().toLowerCase();
      const provider: ProviderSelection = VALID_PROVIDERS.has(rawProvider)
        ? (rawProvider as ProviderSelection)
        : 'auto';
      const model = typeof req.body?.model === 'string' ? req.body.model.trim() : undefined;
      const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : undefined;
      const rawPlaybook = String(req.body?.playbookId || '').trim().toLowerCase();
      const playbookId: PlaybookId | undefined = VALID_PLAYBOOKS.has(rawPlaybook)
        ? (rawPlaybook as PlaybookId)
        : undefined;
      const context =
        req.body?.context && typeof req.body.context === 'object' ? req.body.context : undefined;
      const lastToolContext =
        req.body?.lastToolContext && typeof req.body.lastToolContext === 'object'
          ? req.body.lastToolContext
          : undefined;
      const history = Array.isArray(req.body?.history) ? req.body.history : undefined;

      const supabase = resolveSupabase(deps.supabaseOverride);
      const result = await runAdminAgent({
        supabase,
        adminUser,
        sessionId,
        message: rawMessage,
        playbookId,
        provider,
        model,
        context,
        lastToolContext,
        history,
        fetchImpl: deps.fetchImpl,
        actionSecret: deps.actionSecret,
        sendEmailFn: deps.sendEmailFn,
        onInvalidateSeoCache: deps.onInvalidateSeoCache,
      });

      return res.status(200).json({ ok: true, data: result });
    } catch (err: any) {
      if (err instanceof AgentGroundingError || err?.code === 'UNGROUNDED_RESPONSE_BLOCKED') {
        return res.status(422).json({
          ok: false,
          code: 'UNGROUNDED_RESPONSE_BLOCKED',
          error: err?.message || 'Could not verify against live database — no DB tool was executed.',
          fallbackTrail: Array.isArray(err?.fallbackTrail) ? err.fallbackTrail : [],
          traceSteps: Array.isArray(err?.traceSteps) ? err.traceSteps : [],
          retryable: true,
        });
      }
      const status =
        err instanceof SupabaseConfigError || err?.status === 503
          ? 503
          : typeof err?.status === 'number' && err.status >= 400 && err.status < 600
          ? err.status
          : 500;
      return res.status(status).json({
        ok: false,
        error: err?.message || 'Admin Copilot encountered an error.',
        fallbackTrail: Array.isArray(err?.fallbackTrail) ? err.fallbackTrail : [],
      });
    }
  });

  // POST /api/admin/ai-agent/test-provider
  router.post('/test-provider', async (req: Request, res: Response) => {
    try {
      const adminUser = getAdminActor(req);
      if (!adminUser.uid) {
        return res.status(401).json({ ok: false, error: 'Authentication required.' });
      }

      const rawProvider = String(req.body?.provider || 'all').trim().toLowerCase();
      const model = typeof req.body?.model === 'string' ? req.body.model.trim() : undefined;

      if (rawProvider !== 'all' && rawProvider !== 'auto' && VALID_PROVIDERS.has(rawProvider)) {
        const report = await testProviderConnectivity({
          provider: rawProvider as ProviderId,
          model,
          fetchImpl: deps.fetchImpl,
        });
        return res.status(200).json({ ok: true, data: { ...report, results: [report] } });
      }

      const registry = getProviderRegistry();
      const configured = registry.filter((p) => p.configured);
      const targets = configured.length > 0 ? configured : registry;
      const results = await Promise.all(
        targets.map((entry) =>
          testProviderConnectivity({
            provider: entry.id,
            model: entry.defaultModel,
            fetchImpl: deps.fetchImpl,
          })
        )
      );

      return res.status(200).json({
        ok: true,
        data: {
          results,
          anyHealthy: results.some((r) => r.ok && r.supportsTools),
        },
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to test provider connectivity.',
      });
    }
  });

  // POST /api/admin/ai-agent/confirm-action
  router.post('/confirm-action', async (req: Request, res: Response) => {
    try {
      const adminUser = getAdminActor(req);
      if (!adminUser.uid) {
        return res.status(401).json({ ok: false, error: 'Authentication required.' });
      }

      const actionToken = typeof req.body?.actionToken === 'string' ? req.body.actionToken.trim() : '';
      if (!actionToken) {
        return res.status(400).json({ ok: false, error: 'actionToken is required.' });
      }

      const supabase = resolveSupabase(deps.supabaseOverride);
      const outcome = await executeConfirmedAction({
        supabase,
        adminUser,
        actionToken,
        actionSecret: deps.actionSecret,
        sendEmailFn: deps.sendEmailFn,
        onInvalidateSeoCache: deps.onInvalidateSeoCache,
      });

      if (outcome.ok === false) {
        const failure = outcome as { ok: false; status: number; error: string };
        void logAdminAiAudit(supabase, {
          sessionId: String(req.body?.sessionId || 'confirm-action'),
          adminUserId: adminUser.uid,
          adminEmail: adminUser.email,
          eventType: 'mutation_rejected',
          tier: 3,
          ok: false,
          summary: failure.error,
        });
        return res.status(failure.status).json({ ok: false, error: failure.error });
      }

      void logAdminAiAudit(supabase, {
        sessionId: String(req.body?.sessionId || 'confirm-action'),
        adminUserId: adminUser.uid,
        adminEmail: adminUser.email,
        eventType: 'mutation_confirmed',
        tier: 3,
        ok: true,
        summary: outcome.summary,
        metadata: outcome.affectedEntity,
      });

      return res.status(200).json({
        ok: true,
        data: {
          executed: true,
          summary: outcome.summary,
          affectedEntity: outcome.affectedEntity,
        },
      });
    } catch (err: any) {
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        ok: false,
        error: err?.message || 'Unable to execute confirmed action.',
      });
    }
  });

  // GET /api/admin/ai-agent/sessions
  router.get('/sessions', async (req: Request, res: Response) => {
    try {
      const adminUser = getAdminActor(req);
      if (!adminUser.uid) {
        return res.status(401).json({ ok: false, error: 'Authentication required.' });
      }

      const supabase = resolveSupabase(deps.supabaseOverride);
      const { data, error } = await supabase
        .from('admin_ai_sessions')
        .select('id, title, provider, model, messages, updated_at')
        .eq('admin_user_id', adminUser.uid)
        .order('updated_at', { ascending: false })
        .limit(30);

      if (error) {
        if (isSupabaseMissingTableError(error)) {
          return res.status(200).json({ ok: true, data: { sessions: [], persistenceReady: false } });
        }
        throw error;
      }

      return res.status(200).json({
        ok: true,
        data: { sessions: Array.isArray(data) ? data : [], persistenceReady: true },
      });
    } catch (err: any) {
      if (err instanceof SupabaseConfigError) {
        return res.status(200).json({ ok: true, data: { sessions: [], persistenceReady: false } });
      }
      return res.status(500).json({ ok: false, error: err?.message || 'Failed to load sessions.' });
    }
  });

  // DELETE /api/admin/ai-agent/sessions/:id
  router.delete('/sessions/:id', async (req: Request, res: Response) => {
    try {
      const adminUser = getAdminActor(req);
      if (!adminUser.uid) {
        return res.status(401).json({ ok: false, error: 'Authentication required.' });
      }

      const sessionId = String(req.params.id || '').trim();
      if (!sessionId) {
        return res.status(400).json({ ok: false, error: 'Session ID is required.' });
      }

      const supabase = resolveSupabase(deps.supabaseOverride);
      const { error } = await supabase
        .from('admin_ai_sessions')
        .delete()
        .eq('id', sessionId)
        .eq('admin_user_id', adminUser.uid);

      if (error && !isSupabaseMissingTableError(error)) {
        throw error;
      }

      return res.status(200).json({ ok: true, data: { deleted: true, id: sessionId } });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Failed to delete session.' });
    }
  });

  // GET /api/admin/ai-agent/audit
  router.get('/audit', async (req: Request, res: Response) => {
    try {
      const adminUser = getAdminActor(req);
      if (!adminUser.uid) {
        return res.status(401).json({ ok: false, error: 'Authentication required.' });
      }

      const supabase = resolveSupabase(deps.supabaseOverride);
      const { data, error } = await supabase
        .from('admin_ai_audit_logs')
        .select('id, session_id, admin_email, event_type, tool_name, tier, provider, model, ok, summary, metadata, created_at')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        if (isSupabaseMissingTableError(error)) {
          return res.status(200).json({ ok: true, data: { logs: [], persistenceReady: false } });
        }
        throw error;
      }

      return res.status(200).json({
        ok: true,
        data: { logs: Array.isArray(data) ? data : [], persistenceReady: true },
      });
    } catch (err: any) {
      if (err instanceof SupabaseConfigError) {
        return res.status(200).json({ ok: true, data: { logs: [], persistenceReady: false } });
      }
      return res.status(500).json({ ok: false, error: err?.message || 'Failed to load audit logs.' });
    }
  });

  return router;
}
