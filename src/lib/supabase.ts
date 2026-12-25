import { createClient, SupabaseClient } from '@supabase/supabase-js';

const metaEnv = (import.meta as any).env || {};
const supabaseUrl = String(metaEnv.VITE_SUPABASE_URL || '').trim();
/**
 * Prefers Supabase's new Publishable API Key (`VITE_SUPABASE_PUBLISHABLE_KEY`, `sb_publishable_...`),
 * with backward-compatible fallback to the deprecated legacy anon JWT (`VITE_SUPABASE_ANON_KEY`).
 */
const supabasePublicKey = String(
  metaEnv.VITE_SUPABASE_PUBLISHABLE_KEY || metaEnv.VITE_SUPABASE_ANON_KEY || ''
).trim();

const isSecretKeyMisplaced = supabasePublicKey.startsWith('sb_secret_');

if (isSecretKeyMisplaced) {
  console.error(
    'Security safeguard: A Supabase secret key (sb_secret_...) was placed in browser environment variables. Refusing to initialize browser client. Use VITE_SUPABASE_PUBLISHABLE_KEY (sb_publishable_...) instead.'
  );
}

export const isBrowserSupabaseConfigured = Boolean(
  supabaseUrl && supabasePublicKey && !isSecretKeyMisplaced
);

export const supabase: SupabaseClient | null = isBrowserSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublicKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
      db: {
        schema: 'public',
      },
    })
  : null;
