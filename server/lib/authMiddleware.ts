import type { Request, Response, NextFunction } from 'express';
import { getSupabaseAdmin } from './supabaseAdmin.js';

export interface VerifiedUser {
  uid: string;
  email?: string;
  admin?: boolean;
  role?: string;
  name?: string;
}

export interface AuthenticatedRequest extends Request {
  user?: VerifiedUser;
}

export function getAdminAllowlist(): string[] {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isUserAdmin(user?: VerifiedUser | null): boolean {
  if (!user) return false;
  if (user.admin === true || user.role === 'admin') return true;
  if (!user.email) return false;
  const normalized = user.email.trim().toLowerCase();
  return getAdminAllowlist().includes(normalized);
}

export type TokenVerifier = (token: string) => Promise<VerifiedUser>;

/**
 * Verifies a Supabase Auth access token server-side via `auth.getUser(token)`
 * and enriches the caller's role from `public.profiles` (with `public.users` fallback).
 */
export const defaultVerifyToken: TokenVerifier = async (token: string) => {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    throw new Error('Supabase Auth backend is not configured.');
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) {
    throw new Error('Invalid or expired authentication token.');
  }

  const user = data.user;
  let dbRole: string | undefined;
  let fullName: string | undefined =
    typeof user.user_metadata?.full_name === 'string'
      ? user.user_metadata.full_name
      : typeof user.user_metadata?.name === 'string'
        ? user.user_metadata.name
        : undefined;

  try {
    const { data: profileRow } = await supabase
      .from('profiles')
      .select('role, full_name')
      .eq('id', user.id)
      .maybeSingle();

    if (profileRow) {
      dbRole = profileRow.role;
      if (profileRow.full_name) fullName = profileRow.full_name;
    } else {
      const { data: legacyUser } = await supabase
        .from('users')
        .select('role, name')
        .eq('id', user.id)
        .maybeSingle();
      if (legacyUser) {
        dbRole = legacyUser.role;
        if (legacyUser.name) fullName = legacyUser.name;
      }
    }
  } catch {
    // Non-fatal: allowlist check remains authoritative for admin access
  }

  const allowlisted = Boolean(
    user.email && getAdminAllowlist().includes(user.email.trim().toLowerCase())
  );
  const effectiveAdmin = dbRole === 'admin' || allowlisted;

  return {
    uid: user.id,
    email: user.email,
    admin: effectiveAdmin,
    role: effectiveAdmin ? 'admin' : dbRole || 'student',
    name: fullName,
  };
};

export function createRequireAuth(verifier: TokenVerifier = defaultVerifyToken) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (!match || !match[1]) {
      return res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    }
    try {
      const user = await verifier(match[1].trim());
      if (!user || !user.uid) {
        return res.status(401).json({ error: 'Invalid authentication token.' });
      }
      req.user = user;
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
  };
}

export function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!isUserAdmin(req.user)) {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  return next();
}

export const requireAuth = createRequireAuth();

/**
 * Simple in-memory fixed-window rate limiter for AI and public lookup routes.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message?: string;
}) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 500) {
      for (const [k, entry] of hits.entries()) {
        if (now > entry.resetAt) {
          hits.delete(k);
        }
      }
    }
    const key = req.user?.uid || req.ip || req.socket.remoteAddress || 'unknown';
    const current = hits.get(key);

    if (!current || now > current.resetAt) {
      hits.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (current.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: options.message || 'Too many requests. Please try again shortly.',
      });
    }

    current.count += 1;
    hits.set(key, current);
    return next();
  };
}
