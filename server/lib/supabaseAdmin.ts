import { createClient, SupabaseClient } from '@supabase/supabase-js';

export type SupabaseKeyMode =
  | 'secret'
  | 'legacy_service_role'
  | 'invalid_publishable'
  | 'unconfigured';

export class SupabaseConfigError extends Error {
  status = 503;
  constructor(
    message = 'Supabase database is not configured yet. Add SUPABASE_URL and SUPABASE_SECRET_KEY (sb_secret_...) to your environment secrets.'
  ) {
    super(message);
    this.name = 'SupabaseConfigError';
  }
}

let cachedClient: SupabaseClient | null = null;
let cachedKeyFingerprint = '';

export function getSupabaseUrl(): string {
  return String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
}

/**
 * Resolves the server-side Supabase API key.
 * Prefers the new Secret API Key format (`SUPABASE_SECRET_KEY` starting with `sb_secret_`),
 * with backward-compatible fallback to the deprecated legacy JWT (`SUPABASE_SERVICE_ROLE_KEY`).
 */
export function getSupabaseServerKey(): string {
  return String(
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  ).trim();
}

/** @deprecated Use getSupabaseServerKey() */
export const getSupabaseServiceRoleKey = getSupabaseServerKey;

export function isNewSecretKey(key?: string | null): boolean {
  return String(key || '').trim().startsWith('sb_secret_');
}

export function isPublishableKey(key?: string | null): boolean {
  return String(key || '').trim().startsWith('sb_publishable_');
}

export function isLegacyJwtKey(key?: string | null): boolean {
  const raw = String(key || '').trim();
  return raw.startsWith('eyJ') && raw.split('.').length === 3;
}

export function getSupabaseKeyMode(key: string = getSupabaseServerKey()): SupabaseKeyMode {
  const raw = String(key || '').trim();
  if (!raw || raw.length <= 20) return 'unconfigured';
  if (isPublishableKey(raw)) return 'invalid_publishable';
  if (isNewSecretKey(raw)) return 'secret';
  if (isLegacyJwtKey(raw)) return 'legacy_service_role';
  return 'unconfigured';
}

export function isValidSupabaseUrl(url?: string | null): boolean {
  const raw = String(url || '').trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSupabaseConfigured(): boolean {
  const mode = getSupabaseKeyMode();
  return isValidSupabaseUrl(getSupabaseUrl()) && (mode === 'secret' || mode === 'legacy_service_role');
}

export function getSupabasePublicKey(): string {
  return String(
    process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      ''
  ).trim();
}

export function getSupabaseHealthInfo(): {
  databaseConfigured: boolean;
  keyMode: SupabaseKeyMode;
  hasUrl: boolean;
  hasSecretKey: boolean;
  hasPublishableKey: boolean;
  missingEnvVars: string[];
} {
  const url = getSupabaseUrl();
  const hasUrl = isValidSupabaseUrl(url);
  const serverKey = getSupabaseServerKey();
  const keyMode = getSupabaseKeyMode(serverKey);
  const hasSecretKey = keyMode === 'secret' || keyMode === 'legacy_service_role';
  const hasPublishableKey = Boolean(getSupabasePublicKey());

  const missingEnvVars: string[] = [];
  if (!hasUrl) {
    missingEnvVars.push('SUPABASE_URL');
  }
  if (!hasSecretKey) {
    missingEnvVars.push('SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY)');
  }

  return {
    databaseConfigured: hasUrl && hasSecretKey,
    keyMode,
    hasUrl,
    hasSecretKey,
    hasPublishableKey,
    missingEnvVars,
  };
}

export function getSupabaseAdmin(): SupabaseClient | null {
  try {
    const url = getSupabaseUrl();
    const key = getSupabaseServerKey();
    const mode = getSupabaseKeyMode(key);
    if (!isValidSupabaseUrl(url) || (mode !== 'secret' && mode !== 'legacy_service_role')) {
      return null;
    }

    const fingerprint = `${url}|${mode}|${key.slice(-8)}|${key.length}`;
    if (cachedClient && cachedKeyFingerprint === fingerprint) {
      return cachedClient;
    }

    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      db: {
        schema: 'public',
      },
    });
    cachedKeyFingerprint = fingerprint;
    return cachedClient;
  } catch (err) {
    console.error('[supabaseAdmin] Safe lazy initialization failed:', err);
    return null;
  }
}

export function requireSupabaseAdmin(): SupabaseClient {
  const mode = getSupabaseKeyMode();
  if (mode === 'invalid_publishable') {
    throw new SupabaseConfigError(
      'Invalid server API key: SUPABASE_SECRET_KEY must be a secret key (sb_secret_...), not a publishable key (sb_publishable_...).'
    );
  }
  const client = getSupabaseAdmin();
  if (!client) {
    throw new SupabaseConfigError();
  }
  return client;
}

export function isSupabaseMissingTableError(err: any): boolean {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('Could not find the table')
  );
}

/**
 * Detects PostgreSQL / PostgREST permission errors caused by Supabase's 2026 Data API
 * change requiring explicit GRANT statements on newly created public schema tables.
 */
export function isSupabasePermissionError(err: any): boolean {
  const msg = String(err?.message || '').toLowerCase();
  const code = String(err?.code || '');
  return (
    code === '42501' ||
    code === 'PGRST301' ||
    msg.includes('permission denied') ||
    msg.includes('forbidden use of secret api key')
  );
}
