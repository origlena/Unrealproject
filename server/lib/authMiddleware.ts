import type { Request, Response, NextFunction } from 'express';
import { getAdminAuth } from './firebaseAdmin';

export interface VerifiedUser {
  uid: string;
  email?: string;
  admin?: boolean;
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
  if (user.admin === true) return true;
  if (!user.email) return false;
  const normalized = user.email.trim().toLowerCase();
  return getAdminAllowlist().includes(normalized);
}

export type TokenVerifier = (token: string) => Promise<VerifiedUser>;

const defaultVerifyToken: TokenVerifier = async (token: string) => {
  const decoded = await getAdminAuth().verifyIdToken(token);
  return {
    uid: decoded.uid,
    email: decoded.email,
    admin: decoded.admin === true,
    name: decoded.name,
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
