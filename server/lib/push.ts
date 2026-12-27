import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseAdmin } from './supabaseAdmin.js';

export type PushChannelId =
  | 'craftolearn_admin_high'
  | 'craftolearn_orders_high'
  | 'craftolearn_shipments'
  | 'craftolearn_offers';

export interface PushPayload {
  title: string;
  body: string;
  type?: string;
  orderId?: string | null;
  actionUrl?: string | null;
  channelId?: PushChannelId;
  isAdmin?: boolean;
  notificationId?: string | null;
}

export interface FcmServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri: string;
}

export interface PushSendResult {
  configured: boolean;
  attempted: number;
  sent: number;
  failed: number;
  prunedTokens: string[];
}

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
const TOKEN_CACHE_MAX_TTL_MS = 50 * 60 * 1000;

const ALLOWED_CHANNELS = new Set<PushChannelId>([
  'craftolearn_admin_high',
  'craftolearn_orders_high',
  'craftolearn_shipments',
  'craftolearn_offers',
]);

let cachedToken: {
  cacheKey: string;
  accessToken: string;
  expiresAtMs: number;
} | null = null;

let warnedUnconfigured = false;

export function clearFcmTokenCache(): void {
  cachedToken = null;
  warnedUnconfigured = false;
}

export function resolvePushChannelId(
  type?: string,
  isAdmin?: boolean,
  explicit?: PushChannelId
): PushChannelId {
  if (explicit && ALLOWED_CHANNELS.has(explicit)) {
    return explicit;
  }
  if (isAdmin) {
    return 'craftolearn_admin_high';
  }
  const normalized = String(type || '').trim().toLowerCase();
  if (normalized === 'shipping') {
    return 'craftolearn_shipments';
  }
  if (normalized === 'promo' || normalized === 'system' || normalized === 'stock') {
    return 'craftolearn_offers';
  }
  return 'craftolearn_orders_high';
}

function tryParseServiceAccountJson(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Parses FCM_SERVICE_ACCOUNT_JSON supporting both raw JSON and base64-encoded JSON.
 * Fails gracefully with a warning if unset or malformed.
 */
export function parseFcmServiceAccount(rawEnv?: string): FcmServiceAccount | null {
  const raw = String(rawEnv ?? process.env.FCM_SERVICE_ACCOUNT_JSON ?? '').trim();
  if (!raw) {
    if (!warnedUnconfigured) {
      warnedUnconfigured = true;
      console.warn('[FCM] FCM_SERVICE_ACCOUNT_JSON is not set; push notifications are disabled.');
    }
    return null;
  }

  let parsed = tryParseServiceAccountJson(raw);
  if (!parsed) {
    try {
      const decoded = Buffer.from(raw, 'base64').toString('utf8').trim();
      if (decoded.startsWith('{')) {
        parsed = tryParseServiceAccountJson(decoded);
      }
    } catch {
      parsed = null;
    }
  }

  if (!parsed) {
    console.warn('[FCM] FCM_SERVICE_ACCOUNT_JSON could not be parsed as valid JSON or base64 JSON.');
    return null;
  }

  const projectId = String(parsed.project_id || '').trim();
  const clientEmail = String(parsed.client_email || '').trim();
  const privateKey = String(parsed.private_key || '').replace(/\\n/g, '\n').trim();
  const rawTokenUri = String(parsed.token_uri || DEFAULT_TOKEN_URI).trim();

  if (!projectId || !clientEmail || !privateKey) {
    console.warn('[FCM] FCM_SERVICE_ACCOUNT_JSON is missing project_id, client_email, or private_key.');
    return null;
  }

  let tokenUri = DEFAULT_TOKEN_URI;
  try {
    const url = new URL(rawTokenUri);
    if (url.protocol === 'https:') {
      tokenUri = url.toString();
    }
  } catch {
    tokenUri = DEFAULT_TOKEN_URI;
  }

  return {
    project_id: projectId,
    client_email: clientEmail,
    private_key: privateKey,
    token_uri: tokenUri,
  };
}

export function createServiceAccountJwt(
  sa: FcmServiceAccount,
  nowSeconds = Math.floor(Date.now() / 1000)
): string {
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' }), 'utf8').toString(
    'base64url'
  );
  const claimsB64 = Buffer.from(
    JSON.stringify({
      iss: sa.client_email,
      scope: FCM_SCOPE,
      aud: sa.token_uri || DEFAULT_TOKEN_URI,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
    'utf8'
  ).toString('base64url');

  const signingInput = `${headerB64}.${claimsB64}`;
  const signatureB64 = crypto
    .createSign('RSA-SHA256')
    .update(signingInput, 'utf8')
    .sign(sa.private_key, 'base64url');

  return `${signingInput}.${signatureB64}`;
}

export async function getFcmAccessToken(sa: FcmServiceAccount): Promise<string | null> {
  const keyFingerprint = crypto
    .createHash('sha256')
    .update(sa.private_key, 'utf8')
    .digest('hex')
    .slice(0, 12);
  const cacheKey = `${sa.project_id}:${sa.client_email}:${keyFingerprint}`;
  const nowMs = Date.now();

  if (cachedToken && cachedToken.cacheKey === cacheKey && nowMs < cachedToken.expiresAtMs) {
    return cachedToken.accessToken;
  }

  const assertion = createServiceAccountJwt(sa, Math.floor(nowMs / 1000));
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  }).toString();

  const res = await fetch(sa.token_uri || DEFAULT_TOKEN_URI, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.warn(`[FCM] OAuth2 token exchange failed (${res.status}):`, errText.slice(0, 300));
    return null;
  }

  const json = (await res.json().catch(() => null)) as Record<string, any> | null;
  const accessToken = String(json?.access_token || '').trim();
  if (!accessToken) {
    console.warn('[FCM] OAuth2 response did not include an access_token.');
    return null;
  }

  const expiresInSec = Number(json?.expires_in || 3600);
  const safeServerTtlMs =
    Number.isFinite(expiresInSec) && expiresInSec > 120
      ? (expiresInSec - 120) * 1000
      : TOKEN_CACHE_MAX_TTL_MS;
  const ttlMs = Math.min(TOKEN_CACHE_MAX_TTL_MS, Math.max(60_000, safeServerTtlMs));

  cachedToken = {
    cacheKey,
    accessToken,
    expiresAtMs: Date.now() + ttlMs,
  };

  return accessToken;
}

function isDeadFcmTokenError(status: number, body: any): boolean {
  if (status !== 404 && status !== 400) return false;
  if (status === 404) return true;

  const errorObj = body?.error && typeof body.error === 'object' ? body.error : {};
  const errStatus = String(errorObj.status || '').toUpperCase();
  if (errStatus === 'UNREGISTERED' || errStatus === 'INVALID_ARGUMENT' || errStatus === 'NOT_FOUND') {
    return true;
  }

  const details = Array.isArray(errorObj.details) ? errorObj.details : [];
  for (const detail of details) {
    const code = String(detail?.errorCode || '').toUpperCase();
    if (code === 'UNREGISTERED' || code === 'INVALID_ARGUMENT') {
      return true;
    }
  }

  const msg = String(errorObj.message || '').toUpperCase();
  if (msg.includes('UNREGISTERED') || msg.includes('INVALID_ARGUMENT') || msg.includes('NOT A VALID FCM REGISTRATION TOKEN')) {
    return true;
  }

  return false;
}

export async function sendPushToTokens(
  tokens: string[],
  payload: PushPayload,
  options: { supabase?: SupabaseClient | null } = {}
): Promise<PushSendResult> {
  const uniqueTokens = Array.from(
    new Set(
      (Array.isArray(tokens) ? tokens : [])
        .map((t) => String(t || '').trim())
        .filter(Boolean)
    )
  );

  const sa = parseFcmServiceAccount();
  if (!sa) {
    return {
      configured: false,
      attempted: 0,
      sent: 0,
      failed: 0,
      prunedTokens: [],
    };
  }

  if (uniqueTokens.length === 0) {
    return {
      configured: true,
      attempted: 0,
      sent: 0,
      failed: 0,
      prunedTokens: [],
    };
  }

  let accessToken: string | null = null;
  try {
    accessToken = await getFcmAccessToken(sa);
  } catch (err: any) {
    console.warn('[FCM] Could not acquire access token:', err?.message || err);
    return {
      configured: true,
      attempted: uniqueTokens.length,
      sent: 0,
      failed: uniqueTokens.length,
      prunedTokens: [],
    };
  }

  if (!accessToken) {
    return {
      configured: true,
      attempted: uniqueTokens.length,
      sent: 0,
      failed: uniqueTokens.length,
      prunedTokens: [],
    };
  }

  const channelId = resolvePushChannelId(payload.type, payload.isAdmin, payload.channelId);
  const title = String(payload.title || 'CraftoLearn').trim().slice(0, 180);
  const body = String(payload.body || '').trim().slice(0, 600);
  const dataPayload: Record<string, string> = {
    type: String(payload.type || 'system'),
    orderId: payload.orderId ? String(payload.orderId) : '',
    actionUrl: payload.actionUrl ? String(payload.actionUrl) : '',
    channelId,
    isAdmin: payload.isAdmin ? 'true' : 'false',
    notificationId: payload.notificationId ? String(payload.notificationId) : '',
  };

  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`;
  const deadTokens: string[] = [];
  let sent = 0;
  let failed = 0;

  const CHUNK_SIZE = 15;
  for (let i = 0; i < uniqueTokens.length; i += CHUNK_SIZE) {
    const chunk = uniqueTokens.slice(i, i + CHUNK_SIZE);
    await Promise.all(
      chunk.map(async (token) => {
        try {
          const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                token,
                notification: {
                  title,
                  body,
                },
                data: dataPayload,
                android: {
                  priority: 'HIGH',
                  notification: {
                    channel_id: channelId,
                    sound: 'default',
                  },
                },
              },
            }),
          });

          if (response.ok) {
            sent += 1;
            return;
          }

          failed += 1;
          const errJson = await response.json().catch(() => null);
          if (isDeadFcmTokenError(response.status, errJson)) {
            deadTokens.push(token);
          } else {
            console.warn(
              `[FCM] Send failed (${response.status}):`,
              errJson?.error?.message || errJson?.error?.status || 'Unknown error'
            );
          }
        } catch (err: any) {
          failed += 1;
          console.warn('[FCM] Send request threw:', err?.message || err);
        }
      })
    );
  }

  if (deadTokens.length > 0) {
    try {
      const supabase = options.supabase !== undefined ? options.supabase : getSupabaseAdmin();
      if (supabase) {
        const { error: deleteErr } = await supabase
          .from('user_device_tokens')
          .delete()
          .in('fcm_token', deadTokens);
        if (deleteErr) {
          console.warn('[FCM] Failed to prune dead tokens:', deleteErr.message);
        }
      }
    } catch (pruneErr: any) {
      console.warn('[FCM] Unexpected error pruning dead tokens:', pruneErr?.message || pruneErr);
    }
  }

  return {
    configured: true,
    attempted: uniqueTokens.length,
    sent,
    failed,
    prunedTokens: deadTokens,
  };
}

export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
  options: { supabase?: SupabaseClient | null } = {}
): Promise<PushSendResult> {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) {
    return { configured: Boolean(parseFcmServiceAccount()), attempted: 0, sent: 0, failed: 0, prunedTokens: [] };
  }

  try {
    const supabase = options.supabase !== undefined ? options.supabase : getSupabaseAdmin();
    if (!supabase) {
      return { configured: false, attempted: 0, sent: 0, failed: 0, prunedTokens: [] };
    }

    const { data, error } = await supabase
      .from('user_device_tokens')
      .select('fcm_token')
      .eq('user_id', cleanUserId);

    if (error) {
      console.warn('[FCM] Could not query user_device_tokens for user:', error.message);
      return { configured: true, attempted: 0, sent: 0, failed: 0, prunedTokens: [] };
    }

    const tokens = (data || []).map((row: any) => String(row?.fcm_token || '')).filter(Boolean);
    return await sendPushToTokens(
      tokens,
      {
        ...payload,
        isAdmin: payload.isAdmin ?? false,
      },
      { supabase }
    );
  } catch (err: any) {
    console.warn('[FCM] sendPushToUser failed:', err?.message || err);
    return { configured: false, attempted: 0, sent: 0, failed: 0, prunedTokens: [] };
  }
}

export async function sendPushToAdmins(
  payload: PushPayload,
  options: { supabase?: SupabaseClient | null } = {}
): Promise<PushSendResult> {
  try {
    const supabase = options.supabase !== undefined ? options.supabase : getSupabaseAdmin();
    if (!supabase) {
      return { configured: false, attempted: 0, sent: 0, failed: 0, prunedTokens: [] };
    }

    const { data, error } = await supabase
      .from('user_device_tokens')
      .select('fcm_token')
      .eq('is_admin', true);

    if (error) {
      console.warn('[FCM] Could not query user_device_tokens for admins:', error.message);
      return { configured: true, attempted: 0, sent: 0, failed: 0, prunedTokens: [] };
    }

    const tokens = (data || []).map((row: any) => String(row?.fcm_token || '')).filter(Boolean);
    return await sendPushToTokens(
      tokens,
      {
        ...payload,
        isAdmin: true,
        channelId: payload.channelId || 'craftolearn_admin_high',
      },
      { supabase }
    );
  } catch (err: any) {
    console.warn('[FCM] sendPushToAdmins failed:', err?.message || err);
    return { configured: false, attempted: 0, sent: 0, failed: 0, prunedTokens: [] };
  }
}
