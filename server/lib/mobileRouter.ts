import crypto from 'node:crypto';
import { Router, Request, Response, NextFunction } from 'express';
import {
  AuthenticatedRequest,
  defaultVerifyToken,
  getAdminAllowlist,
  isUserAdmin,
  TokenVerifier,
  VerifiedUser,
} from './authMiddleware.js';
import { createServerOrder } from './orders.js';
import { rowToDocument } from './storePolicy.js';
import { classifyServerCatalog } from './catalog.js';
import {
  AddressStore,
  createUserAddress,
  deleteUserAddress,
  listUserAddresses,
  setDefaultUserAddress,
  updateUserAddress,
} from './addresses.js';
import {
  requireSupabaseAdmin,
  SupabaseConfigError,
} from './supabaseAdmin.js';
import { formatPaiseInr, getMerchantUpiVpa, isValidUpiVpa, isValidUtr } from '../payments/upiBridge.js';
import { isValidUuid } from '../payments/webhookProcessor.js';
import { attachOrderLabMeta } from './orderLab.js';
import {
  buildUserLearnHubPayload,
  hydrateOrdersWithProjectSlugs,
  isOrderConsideredPaid,
  resolveUserUnlockedKits,
} from './entitlements.js';
import { normalizeNotificationRow, notifyAdmins } from './notifications.js';
import { CANONICAL_SITE_URL, getCanonicalSiteUrl } from './siteUrl.js';
import { listUserCertificatesServer, verifyCertificateServer } from './certificates.js';
import { getStudentLearnPayload, submitBuildPhoto } from './submissions.js';
import { completeVerifiedSignup, createEphemeralAuthClient } from './authHelpers.js';
import { extractClientIp, requestEmailOtp } from './emailOtp.js';
import type { SendEmailOptions, SendEmailResult } from './mailer.js';
import {
  completeUserProfile,
  isUserBlockedInDb,
  SUSPENDED_ACCOUNT_MESSAGE,
  upsertUnifiedUserRecord,
} from './userSync.js';
import { getUserFeedbackAndKits, submitMobileFeedback } from './feedbackApi.js';
import { completeWhatsappOtpAuth, requestWhatsappOtp } from './whatsappOtp.js';

export interface MobileUser extends VerifiedUser {
  id: string;
}

export interface MobileRequest extends AuthenticatedRequest {
  user?: MobileUser;
  appVersionCode?: number;
}

function getConfiguredMobileApiKeys(): string[] {
  return String(process.env.MOBILE_APP_API_KEY || '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
}

function constantTimeKeyMatch(provided: string, allowedKeys: string[]): boolean {
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  let matched = false;
  for (const key of allowedKeys) {
    const keyDigest = crypto.createHash('sha256').update(key, 'utf8').digest();
    if (crypto.timingSafeEqual(providedDigest, keyDigest)) {
      matched = true;
    }
  }
  return matched;
}

function getHeaderString(req: Request, name: string): string {
  const raw = req.headers[name.toLowerCase()];
  if (Array.isArray(raw)) return String(raw[0] || '').trim();
  return String(raw || '').trim();
}

export function requireMobileAppKey(req: MobileRequest, res: Response, next: NextFunction) {
  const allowedKeys = getConfiguredMobileApiKeys();
  const providedKey = getHeaderString(req, 'x-app-key');

  if (allowedKeys.length === 0) {
    return res.status(401).json({
      ok: false,
      error: 'Invalid or missing app API key',
    });
  }

  if (!providedKey || !constantTimeKeyMatch(providedKey, allowedKeys)) {
    return res.status(401).json({
      ok: false,
      error: 'Invalid or missing app API key',
    });
  }

  const versionHeader = getHeaderString(req, 'x-app-version-code');
  if (versionHeader) {
    if (!/^\d+$/.test(versionHeader)) {
      return res.status(400).json({
        ok: false,
        error: 'Invalid X-App-Version-Code header. Expected a positive integer.',
      });
    }
    const parsedVersion = Number.parseInt(versionHeader, 10);
    if (!Number.isSafeInteger(parsedVersion) || parsedVersion < 0) {
      return res.status(400).json({
        ok: false,
        error: 'Invalid X-App-Version-Code header.',
      });
    }
    req.appVersionCode = parsedVersion;
  }

  return next();
}

function createMobileIpRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message: string;
}) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 500) {
      for (const [k, entry] of hits.entries()) {
        if (now > entry.resetAt) hits.delete(k);
      }
    }

    const forwarded = getHeaderString(req, 'x-forwarded-for').split(',')[0]?.trim();
    const key = forwarded || req.ip || req.socket.remoteAddress || 'unknown';
    const current = hits.get(key);

    if (!current || now > current.resetAt) {
      hits.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (current.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ ok: false, error: options.message });
    }

    current.count += 1;
    hits.set(key, current);
    return next();
  };
}

export function createRequireMobileUser(verifier: TokenVerifier = defaultVerifyToken) {
  return async (req: MobileRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (!match || !match[1]) {
      return res.status(401).json({
        ok: false,
        error: 'Authentication required. Missing Bearer token.',
      });
    }
    try {
      const verified = await verifier(match[1].trim());
      if (!verified || !verified.uid) {
        return res.status(401).json({
          ok: false,
          error: 'Invalid authentication token.',
        });
      }
      req.user = { ...verified, id: verified.uid };
      return next();
    } catch {
      return res.status(401).json({
        ok: false,
        error: 'Invalid or expired authentication token.',
      });
    }
  };
}


function formatMobileUser(user: any, profile?: Record<string, any> | null) {
  const meta = user?.user_metadata && typeof user.user_metadata === 'object' ? user.user_metadata : {};
  return {
    id: String(user?.id || ''),
    email: String(user?.email || profile?.email || ''),
    name: String(profile?.full_name || profile?.name || meta.full_name || meta.name || ''),
    phone: String(profile?.phone || meta.phone || ''),
    role: String(profile?.role || 'student'),
    created_at: user?.created_at || profile?.created_at || null,
  };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function sendError(res: Response, err: any, fallback: string) {
  const status = err instanceof SupabaseConfigError ? 503 : Number(err?.status) || 500;
  if (status >= 500) {
    console.error(`[Mobile API] ${fallback}:`, err?.message || err);
  }
  return res.status(status).json({
    ok: false,
    error: err?.message || fallback,
  });
}

export interface DeviceTokenStore {
  isUserAdmin(userId: string, email?: string): Promise<boolean | undefined>;
  upsertDeviceToken(record: {
    user_id: string;
    fcm_token: string;
    platform: string;
    app_version: string | null;
    is_admin: boolean;
    updated_at: string;
  }): Promise<void>;
  deleteDeviceToken(userId: string, fcmToken: string): Promise<void>;
}

export type MobileCatalogFetcher = () => Promise<{
  products: any[];
  projects: any[];
  categories: any[];
}>;

export function createMobileRouter(
  verifyToken?: TokenVerifier,
  options: {
    addressStore?: AddressStore;
    catalogFetcher?: MobileCatalogFetcher;
    deviceStore?: DeviceTokenStore;
    submissionsSupabase?: any;
    feedbackSupabase?: any;
    notifyAdminsFn?: (payload: any) => Promise<any>;
    authSupabase?: any;
    sendEmailFn?: (opts: SendEmailOptions) => Promise<SendEmailResult>;
    createAuthClientFn?: () => any;
    otpSecretOverride?: string;
    bootstrapFetcher?: () => Promise<{
      categories?: any[];
      siteContentRows?: Array<{ id: string; data: any }>;
    }>;
  } = {}
): Router {
  const router = Router();
  const requireMobileUser = createRequireMobileUser(verifyToken);

  const authRateLimit = createMobileIpRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 20,
    message: 'Too many authentication attempts. Please wait a minute and try again.',
  });

  const checkoutRateLimit = createMobileIpRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 20,
    message: 'Too many checkout attempts. Please wait a moment and try again.',
  });

  const utrRateLimit = createMobileIpRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 15,
    message: 'Too many UTR submissions. Please wait a moment and try again.',
  });

  // Safe HTTP/HTTPS URL sanitizer for APK links and banner media
  const sanitizeHttpUrl = (raw: unknown): string => {
    const val = String(raw ?? '').trim();
    if (!val) return '';
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
      return '';
    } catch {
      return '';
    }
  };

  const normalizeAbsoluteImageUrl = (baseUrl: string, raw: unknown): string => {
    const val = String(raw ?? '').trim();
    if (!val) return '';
    if (/^https:\/\//i.test(val)) {
      return sanitizeHttpUrl(val);
    }
    if (/^http:\/\//i.test(val)) {
      const safe = sanitizeHttpUrl(val);
      return safe ? safe.replace(/^http:\/\//i, 'https://') : '';
    }
    if (val.startsWith('/') && !val.startsWith('//')) {
      return `${baseUrl.replace(/\/+$/, '')}${val}`;
    }
    return '';
  };

  const parsePositiveInt = (raw: unknown, fallback: number): number => {
    const parsed = Number.parseInt(String(raw ?? '').trim(), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  };

  const sanitizeCtaLink = (raw: unknown): string => {
    const val = String(raw ?? '').trim();
    if (!val) return '';
    if (val.startsWith('/') && !val.startsWith('//')) return val;
    return sanitizeHttpUrl(val);
  };

  // 1. Bootstrap configuration & public storefront metadata
  router.get('/bootstrap', requireMobileAppKey, async (_req: MobileRequest, res: Response) => {
    const activeBaseUrl = getCanonicalSiteUrl();
    const supportEmail = String(
      process.env.SUPPORT_EMAIL || process.env.VITE_SUPPORT_EMAIL || 'craftolearn@gmail.com'
    ).trim();
    const whatsappNumber = String(
      process.env.WHATSAPP_NUMBER || process.env.VITE_WHATSAPP_NUMBER || ''
    ).trim();

    let announcements: any[] = [];
    let rawHeroBanners: any[] = [];
    let categories: any[] = [];
    let appReleaseOverride: Record<string, any> = {};

    try {
      let siteContentRows: Array<{ id: string; data: any }> = [];

      if (typeof options.bootstrapFetcher === 'function') {
        const fetched = await options.bootstrapFetcher();
        if (Array.isArray(fetched?.categories)) {
          categories = fetched.categories;
        }
        if (Array.isArray(fetched?.siteContentRows)) {
          siteContentRows = fetched.siteContentRows;
        }
      } else {
        const supabase = requireSupabaseAdmin();
        const [categoriesRes, contentRes] = await Promise.all([
          supabase.from('categories').select('*').order('created_at', { ascending: true }).limit(100),
          supabase
            .from('site_content')
            .select('id, data')
            .in('id', ['announcements', 'hero_banners', 'mobile_bootstrap', 'mobile_app_release', 'homepage']),
        ]);

        if (!categoriesRes.error && Array.isArray(categoriesRes.data)) {
          categories = categoriesRes.data.map((row: any) => rowToDocument(row));
        }
        if (!contentRes.error && Array.isArray(contentRes.data)) {
          siteContentRows = contentRes.data as Array<{ id: string; data: any }>;
        }
      }

      for (const row of siteContentRows) {
        const data = row?.data && typeof row.data === 'object' ? row.data : {};
        if (row.id === 'announcements' && Array.isArray(data.items)) {
          announcements = data.items;
        } else if (row.id === 'hero_banners' && Array.isArray(data.items)) {
          rawHeroBanners = data.items;
        } else if (row.id === 'homepage') {
          if (Array.isArray(data.banners) && rawHeroBanners.length === 0) {
            rawHeroBanners = data.banners;
          } else if (Array.isArray(data.heroBanners) && rawHeroBanners.length === 0) {
            rawHeroBanners = data.heroBanners;
          }
        } else if (row.id === 'mobile_bootstrap') {
          if (Array.isArray(data.announcements) && announcements.length === 0) {
            announcements = data.announcements;
          }
          if (Array.isArray(data.heroBanners) && rawHeroBanners.length === 0) {
            rawHeroBanners = data.heroBanners;
          } else if (Array.isArray(data.banners) && rawHeroBanners.length === 0) {
            rawHeroBanners = data.banners;
          }
        } else if (row.id === 'mobile_app_release') {
          appReleaseOverride = data;
        }
      }
    } catch {
      // Non-fatal: bootstrap still responds cleanly even before DB content is seeded or configured
    }

    const envMinVersionCode = parsePositiveInt(process.env.MOBILE_MIN_VERSION_CODE, 2);
    const envLatestVersionCode = parsePositiveInt(process.env.MOBILE_LATEST_VERSION_CODE, 8);
    const envLatestVersionName = String(process.env.MOBILE_LATEST_VERSION_NAME || '6.0.0').trim() || '6.0.0';
    const envReleaseNotes = String(
      process.env.MOBILE_RELEASE_NOTES ||
        'New CraftoLearn logo, Workbench Mode with Offline Labs, Free Shipping bar, and smoother animations.'
    ).trim();
    const envApkUrl = sanitizeHttpUrl(process.env.MOBILE_APK_URL || '');

    const minVersionCode = parsePositiveInt(
      appReleaseOverride.minVersionCode ?? appReleaseOverride.min_version_code,
      envMinVersionCode
    );
    const latestVersionCode = parsePositiveInt(
      appReleaseOverride.latestVersionCode ?? appReleaseOverride.latest_version_code,
      envLatestVersionCode
    );
    const latestVersionName =
      String(
        appReleaseOverride.latestVersionName ?? appReleaseOverride.latest_version_name ?? envLatestVersionName
      ).trim() || envLatestVersionName;
    const releaseNotes =
      String(
        appReleaseOverride.releaseNotes ?? appReleaseOverride.release_notes ?? envReleaseNotes
      ).trim() || envReleaseNotes;
    const rawOverrideApk = appReleaseOverride.apkUrl ?? appReleaseOverride.apk_url;
    const apkUrl =
      rawOverrideApk !== undefined ? sanitizeHttpUrl(rawOverrideApk) || envApkUrl : envApkUrl;

    const normalizedBanners = rawHeroBanners
      .map((item: any, idx: number) => {
        if (!item || typeof item !== 'object') return null;
        const isActive =
          item.active !== undefined
            ? Boolean(item.active)
            : item.isActive !== undefined
              ? Boolean(item.isActive)
              : true;
        if (!isActive) return null;
        const imageUrl = normalizeAbsoluteImageUrl(
          CANONICAL_SITE_URL,
          item.imageUrl ?? item.image_url ?? item.image
        );
        if (!imageUrl) return null;
        const mobileImageUrl = normalizeAbsoluteImageUrl(
          CANONICAL_SITE_URL,
          item.mobileImageUrl ?? item.mobile_image_url
        );
        const rawOrder = item.displayOrder ?? item.display_order ?? item.order;
        const displayOrder =
          typeof rawOrder === 'number' && Number.isFinite(rawOrder)
            ? rawOrder
            : Number.isFinite(Number(rawOrder)) && String(rawOrder ?? '').trim() !== ''
              ? Number(rawOrder)
              : idx + 1;

        return {
          id: String(item.id || `banner-${idx + 1}`).trim(),
          title: String(item.title || '').trim(),
          subtitle: String(item.subtitle || '').trim(),
          badge: String(item.badge || '').trim(),
          imageUrl,
          ...(mobileImageUrl ? { mobileImageUrl } : {}),
          ctaText: String(item.ctaText ?? item.cta_text ?? '').trim(),
          ctaLink: sanitizeCtaLink(item.ctaLink ?? item.cta_link ?? item.linkUrl ?? item.link_url),
          displayOrder,
          active: true,
        };
      })
      .filter((b): b is NonNullable<typeof b> => Boolean(b))
      .sort((a, b) => a.displayOrder - b.displayOrder);

    const update = {
      minVersionCode,
      latestVersionCode,
      latestVersionName,
      apkUrl,
      releaseNotes,
    };

    return res.status(200).json({
      ok: true,
      data: {
        activeBaseUrl,
        minVersionCode,
        latestVersionCode,
        latestVersionName,
        releaseNotes,
        apkUrl,
        update,
        freeShippingThresholdInr: 999,
        maintenanceMode: String(process.env.MOBILE_MAINTENANCE_MODE || '').toLowerCase() === 'true',
        supportEmail,
        whatsappNumber,
        announcements,
        banners: normalizedBanners,
        heroBanners: normalizedBanners,
        categories,
      },
    });
  });

  // 2. Auth: Login
  router.post(
    '/auth/login',
    requireMobileAppKey,
    authRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const password = typeof req.body?.password === 'string' ? req.body.password : '';

        if (!email || !isValidEmail(email) || !password) {
          return res.status(400).json({
            ok: false,
            error: 'Valid email and password are required.',
          });
        }

        const authClient = createEphemeralAuthClient();
        const { data, error } = await authClient.auth.signInWithPassword({ email, password });

        if (error || !data?.session || !data?.user) {
          return res.status(401).json({
            ok: false,
            error: error?.message || 'Invalid email or password.',
          });
        }

        let profile: Record<string, any> | null = null;
        try {
          const supabase = requireSupabaseAdmin();
          if (await isUserBlockedInDb(supabase, data.user.id)) {
            return res.status(403).json({
              ok: false,
              error: SUSPENDED_ACCOUNT_MESSAGE,
            });
          }

          const { data: profileRow } = await supabase
            .from('profiles')
            .select('id, email, full_name, phone, role, created_at')
            .eq('id', data.user.id)
            .maybeSingle();
          profile = profileRow || null;

          await upsertUnifiedUserRecord({
            supabaseOverride: supabase,
            id: data.user.id,
            email: data.user.email || email,
            phone: profile?.phone || data.user.phone || data.user.user_metadata?.phone || null,
            name: profile?.full_name || data.user.user_metadata?.full_name || data.user.user_metadata?.name || null,
            authProvider: 'email_password',
            preserveExistingRole: true,
            preserveExistingProvider: true,
            updateLastLogin: true,
          });
        } catch {
          // Non-fatal profile fetch/sync
        }

        return res.status(200).json({
          ok: true,
          data: {
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
            expires_at: data.session.expires_at,
            user: formatMobileUser(data.user, profile),
          },
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to sign in right now.');
      }
    }
  );

  // 3. Auth: Signup
  router.post(
    '/auth/signup',
    requireMobileAppKey,
    authRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const password = typeof req.body?.password === 'string' ? req.body.password : '';

        if (!name || name.length < 2 || name.length > 100) {
          return res.status(400).json({ ok: false, error: 'Please enter a valid full name.' });
        }
        if (!email || !isValidEmail(email)) {
          return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
        }
        if (password.length < 8) {
          return res.status(400).json({
            ok: false,
            error: 'Password must be at least 8 characters long.',
          });
        }

        const authClient = createEphemeralAuthClient();
        const { data, error } = await authClient.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name, name },
          },
        });

        if (error || !data?.user) {
          return res.status(400).json({
            ok: false,
            error: error?.message || 'Unable to create account.',
          });
        }

        // Ensure unified public.users and public.profiles rows exist with normalized customer role
        try {
          const supabase = requireSupabaseAdmin();
          await upsertUnifiedUserRecord({
            supabaseOverride: supabase,
            id: data.user.id,
            email,
            name,
            role: 'customer',
            authProvider: 'email_password',
            preserveExistingRole: true,
            updateLastLogin: Boolean(data.session),
          });
        } catch (dbErr) {
          console.error('[Mobile Signup] Failed to sync user profile row:', dbErr);
        }

        return res.status(201).json({
          ok: true,
          data: {
            access_token: data.session?.access_token ?? null,
            refresh_token: data.session?.refresh_token ?? null,
            expires_at: data.session?.expires_at ?? null,
            emailConfirmationRequired: !data.session,
            user: formatMobileUser(data.user, { full_name: name, role: 'student', email }),
          },
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to create account right now.');
      }
    }
  );

  // 3d. Auth: Send 6-digit WhatsApp OTP
  router.post(
    '/auth/whatsapp-otp/send',
    requireMobileAppKey,
    authRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const result = await requestWhatsappOtp({
          supabaseOverride: options.authSupabase,
          phone: req.body?.phone,
          purpose: 'login',
          clientIp: extractClientIp(req.headers, req.ip || req.socket.remoteAddress),
          source: 'mobile',
          secretOverride: options.otpSecretOverride,
        });

        if (!result.ok) {
          if (result.retryAfterSeconds) {
            res.setHeader('Retry-After', String(result.retryAfterSeconds));
          }
          return res.status(result.status).json({
            ok: false,
            error: result.error,
            ...(result.retryAfterSeconds ? { retryAfterSeconds: result.retryAfterSeconds } : {}),
          });
        }

        return res.status(200).json({
          ok: true,
          data: result.data,
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to send WhatsApp verification code right now.');
      }
    }
  );

  // 3e. Auth: Verify 6-digit WhatsApp OTP & sign in / create account
  router.post(
    '/auth/whatsapp-otp/verify',
    requireMobileAppKey,
    authRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const result = await completeWhatsappOtpAuth({
          supabaseOverride: options.authSupabase,
          phone: req.body?.phone,
          code: req.body?.code,
          purpose: 'login',
          secretOverride: options.otpSecretOverride,
        });

        if (!result.ok) {
          return res.status(result.status).json({
            ok: false,
            error: result.error,
          });
        }

        return res.status(200).json({
          ok: true,
          data: result.data,
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to verify WhatsApp OTP right now.');
      }
    }
  );

  // 3b. Auth: Send 6-digit Email OTP
  router.post(
    '/auth/otp/send',
    requireMobileAppKey,
    authRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const result = await requestEmailOtp({
          supabaseOverride: options.authSupabase,
          email: req.body?.email,
          purpose: req.body?.purpose || 'signup',
          clientIp: extractClientIp(req.headers, req.ip || req.socket.remoteAddress),
          source: 'mobile',
          secretOverride: options.otpSecretOverride,
          sendEmailFn: options.sendEmailFn,
        });

        if (!result.ok) {
          if (result.retryAfterSeconds) {
            res.setHeader('Retry-After', String(result.retryAfterSeconds));
          }
          return res.status(result.status).json({
            ok: false,
            error: result.error,
            ...(result.retryAfterSeconds ? { retryAfterSeconds: result.retryAfterSeconds } : {}),
          });
        }

        return res.status(200).json({
          ok: true,
          data: result.data,
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to send verification code right now.');
      }
    }
  );

  // 3c. Auth: Verify 6-digit Email OTP & create confirmed account
  router.post(
    '/auth/signup-verified',
    requireMobileAppKey,
    authRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const result = await completeVerifiedSignup({
          name: req.body?.name,
          email: req.body?.email,
          password: req.body?.password,
          phone: req.body?.phone,
          code: req.body?.code,
          purpose: 'signup',
          supabaseOverride: options.authSupabase,
          createAuthClientFn: options.createAuthClientFn,
          otpSecretOverride: options.otpSecretOverride,
        });

        if (!result.ok) {
          return res.status(result.status).json({
            ok: false,
            error: result.error,
          });
        }

        return res.status(201).json({
          ok: true,
          data: result.data,
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to verify code and create account right now.');
      }
    }
  );

  // 4. Auth: Refresh token
  router.post(
    '/auth/refresh',
    requireMobileAppKey,
    authRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const refreshToken =
          typeof req.body?.refresh_token === 'string' ? req.body.refresh_token.trim() : '';

        if (!refreshToken) {
          return res.status(400).json({
            ok: false,
            error: 'refresh_token is required.',
          });
        }

        const authClient = createEphemeralAuthClient();
        const { data, error } = await authClient.auth.refreshSession({
          refresh_token: refreshToken,
        });

        if (error || !data?.session) {
          return res.status(401).json({
            ok: false,
            error: error?.message || 'Invalid or expired refresh token.',
          });
        }

        return res.status(200).json({
          ok: true,
          data: {
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
            expires_at: data.session.expires_at,
          },
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to refresh session.');
      }
    }
  );

  // 5. Public Published Catalog (with V4 kits & parts classification alongside legacy keys)
  router.get('/catalog', requireMobileAppKey, async (_req: MobileRequest, res: Response) => {
    try {
      let products: any[] = [];
      let projects: any[] = [];
      let categories: any[] = [];

      if (options.catalogFetcher) {
        const fetched = await options.catalogFetcher();
        products = Array.isArray(fetched.products) ? fetched.products : [];
        projects = Array.isArray(fetched.projects) ? fetched.projects : [];
        categories = Array.isArray(fetched.categories) ? fetched.categories : [];
      } else {
        const supabase = requireSupabaseAdmin();
        const [productsRes, projectsRes, categoriesRes] = await Promise.all([
          supabase
            .from('products')
            .select('*')
            .eq('status', 'published')
            .order('created_at', { ascending: false })
            .limit(200),
          supabase
            .from('projects')
            .select('*')
            .eq('status', 'published')
            .order('created_at', { ascending: false })
            .limit(200),
          supabase
            .from('categories')
            .select('*')
            .order('created_at', { ascending: true })
            .limit(100),
        ]);

        if (productsRes.error) throw productsRes.error;
        if (projectsRes.error) throw projectsRes.error;
        if (categoriesRes.error) throw categoriesRes.error;

        products = (productsRes.data || []).map((row: any) => rowToDocument(row));
        projects = (projectsRes.data || []).map((row: any) => rowToDocument(row));
        categories = (categoriesRes.data || []).map((row: any) => rowToDocument(row));
      }

      const { kits, parts } = classifyServerCatalog(products, projects, categories);

      return res.status(200).json({
        ok: true,
        data: {
          products,
          projects,
          categories,
          kits,
          parts,
        },
      });
    } catch (err: any) {
      return sendError(res, err, 'Unable to load catalog.');
    }
  });

  // 6. Authenticated User Orders + Unlocked Digital Lab Entitlements
  router.get(
    '/orders',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const userId = req.user!.id;
        const supabase = requireSupabaseAdmin();

        const [ordersRes, initialEntRes, unlockedInfo] = await Promise.all([
          supabase
            .from('orders')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(100),
          supabase.from('user_entitlements').select('*').eq('id', userId).maybeSingle(),
          resolveUserUnlockedKits(supabase, userId, { autoHeal: true }).catch(() => null),
        ]);

        if (ordersRes.error) throw ordersRes.error;
        if (initialEntRes.error && !/column/i.test(String(initialEntRes.error.message || ''))) {
          throw initialEntRes.error;
        }

        let entRow = initialEntRes.data;
        if (unlockedInfo && unlockedInfo.pendingOrderIdsToHeal.length > 0) {
          const healedEntRes = await supabase
            .from('user_entitlements')
            .select('*')
            .eq('id', userId)
            .maybeSingle();
          if (!healedEntRes.error && healedEntRes.data) {
            entRow = healedEntRes.data;
          }
        }

        const rawDocs = (ordersRes.data || []).map((row: any) => rowToDocument(row));
        const hydratedDocs = await hydrateOrdersWithProjectSlugs(supabase, rawDocs);

        const unlockedSlugsGlobal = unlockedInfo?.unlockedSlugs || [];
        const orders = hydratedDocs.map((doc: any) => {
          const withMeta = attachOrderLabMeta(doc);
          const paid = isOrderConsideredPaid(doc);
          return {
            ...withMeta,
            hasDigitalLab: paid ? withMeta.hasDigitalLab : false,
            hasLearnGuide: paid ? withMeta.hasLearnGuide : false,
          };
        });
        const entitlements = entRow
          ? rowToDocument(entRow)
          : unlockedSlugsGlobal.length > 0
          ? { userId, projectIds: unlockedSlugsGlobal, unlockedSlugs: unlockedSlugsGlobal }
          : null;

        return res.status(200).json({
          ok: true,
          data: {
            orders,
            entitlements,
            unlockedSlugs: unlockedSlugsGlobal,
            unlockedLabSlugs: unlockedSlugsGlobal,
          },
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to load orders.');
      }
    }
  );

  // 7. Single Round-Trip Checkout + Unique-Paise Locked UPI Session
  router.post(
    '/checkout',
    requireMobileAppKey,
    requireMobileUser,
    checkoutRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const { items, shippingAddress, couponCode, notes } = req.body || {};

        const upiVpa = getMerchantUpiVpa();
        if (!upiVpa || !isValidUpiVpa(upiVpa)) {
          const issue = !upiVpa ? 'missing' : 'invalid_format';
          return res.status(503).json({
            ok: false,
            error:
              issue === 'missing'
                ? 'UPI payments are temporarily unavailable: MERCHANT_UPI_VPA is not configured on the server.'
                : 'UPI payments are temporarily unavailable: MERCHANT_UPI_VPA has an invalid format.',
          });
        }

        const merchantName =
          String(process.env.MERCHANT_NAME || 'CraftoLearn').trim() || 'CraftoLearn';

        const created = await createServerOrder({
          uid: req.user!.id,
          userEmail: req.user!.email,
          items,
          shippingAddress,
          couponCode,
          notes,
        });

        const orderId = String(created.order?.id || created.order?.orderNumber || '');
        if (!orderId) {
          throw new Error('Order creation did not return a valid order ID.');
        }

        const supabase = requireSupabaseAdmin();
        const { data: upiData, error: upiErr } = await supabase.rpc('create_locked_upi_session', {
          p_order_id: orderId,
          p_user_id: req.user!.id,
          p_upi_vpa: upiVpa,
          p_merchant_name: merchantName,
          p_ttl_minutes: 10,
        });

        if (upiErr) {
          const msg = String(upiErr.message || 'Unable to lock UPI payment session.');
          const status = /not found/i.test(msg)
            ? 404
            : /forbidden/i.test(msg)
              ? 403
              : /already been paid|invalid order|busy/i.test(msg)
                ? 400
                : 500;
          return res.status(status).json({ ok: false, error: msg });
        }

        const row = (upiData || {}) as Record<string, any>;
        const baseAmountPaise = Number(row.base_amount_paise || 0);
        const lockedAmountPaise = Number(row.locked_amount_paise || 0);
        const discountPaise = Math.max(0, baseAmountPaise - lockedAmountPaise);

        return res.status(201).json({
          ok: true,
          data: {
            order: created.order,
            upiSession: {
              session_id: row.session_id,
              order_id: row.order_id,
              base_amount_paise: baseAmountPaise,
              paise_offset: Number(row.paise_offset || 0),
              discount_paise: discountPaise,
              locked_amount_paise: lockedAmountPaise,
              formatted_amount: String(row.formatted_amount || formatPaiseInr(lockedAmountPaise)),
              upi_intent: String(row.upi_intent || ''),
              upi_vpa: String(row.upi_vpa || upiVpa),
              merchant_name: String(row.merchant_name || merchantName),
              status: String(row.status || 'pending'),
              expires_at: row.expires_at,
              reused: Boolean(row.reused),
            },
          },
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to complete mobile checkout.');
      }
    }
  );

  // 8. UPI Session Status (strictly owner-verified)
  router.get(
    '/upi/status/:sessionId',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const sessionId = String(req.params.sessionId || '').trim();
        if (!isValidUuid(sessionId)) {
          return res.status(400).json({ ok: false, error: 'Invalid UPI session ID.' });
        }

        const supabase = requireSupabaseAdmin();
        const { data: sessionRow, error } = await supabase
          .from('upi_sessions')
          .select('id, order_id, user_id, status, locked_amount_paise, utr_number, paid_at, expires_at')
          .eq('id', sessionId)
          .maybeSingle();

        if (error) throw error;
        if (!sessionRow) {
          return res.status(404).json({ ok: false, error: 'UPI session not found.' });
        }
        if (sessionRow.user_id !== req.user!.id) {
          return res.status(403).json({ ok: false, error: 'Forbidden.' });
        }

        let currentStatus = String(sessionRow.status);
        if (
          currentStatus === 'pending' &&
          sessionRow.expires_at &&
          new Date(sessionRow.expires_at).getTime() <= Date.now()
        ) {
          currentStatus = 'expired';
          await supabase
            .from('upi_sessions')
            .update({ status: 'expired' })
            .eq('id', sessionId)
            .eq('status', 'pending');
        }

        return res.status(200).json({
          ok: true,
          data: {
            session_id: sessionRow.id,
            order_id: sessionRow.order_id,
            status: currentStatus,
            locked_amount_paise: Number(sessionRow.locked_amount_paise || 0),
            utr_number: sessionRow.utr_number || null,
            paid_at: sessionRow.paid_at || null,
            expires_at: sessionRow.expires_at,
          },
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to fetch UPI session status.');
      }
    }
  );

  // 9. Hybrid 12-Digit UTR Submission
  router.post(
    '/upi/utr',
    requireMobileAppKey,
    requireMobileUser,
    utrRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const cleanSessionId =
          typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
        const cleanUtr =
          typeof req.body?.utrNumber === 'string' ? req.body.utrNumber.trim() : '';

        if (!isValidUuid(cleanSessionId)) {
          return res.status(400).json({ ok: false, error: 'Valid sessionId is required.' });
        }
        if (!isValidUtr(cleanUtr)) {
          return res.status(400).json({
            ok: false,
            error: 'UTR must be a valid 12-digit numeric string.',
          });
        }

        const supabase = requireSupabaseAdmin();
        const { data, error } = await supabase.rpc('submit_manual_utr', {
          p_session_id: cleanSessionId,
          p_user_id: req.user!.id,
          p_utr_number: cleanUtr,
        });

        if (error) {
          const msg = String(error.message || 'Unable to submit UTR reference.');
          const status = /not found/i.test(msg)
            ? 404
            : /forbidden/i.test(msg)
              ? 403
              : /already been submitted|12-digit/i.test(msg)
                ? 400
                : 500;
          return res.status(status).json({ ok: false, error: msg });
        }

        const result = data && typeof data === 'object' ? (data as Record<string, any>) : {};
        if (!result.auto_matched && !result.already_paid && result.order_id) {
          void notifyAdmins({
            type: 'payment',
            title: `Manual UTR Pending Review — #${result.order_id}`,
            body: `Customer submitted 12-digit UTR ${cleanUtr}. Please verify in Orders.`,
            actionUrl: '/admin/orders',
            metadata: {
              orderId: result.order_id,
              sessionId: cleanSessionId,
              utrNumber: cleanUtr,
            },
          });
        }

        return res.status(200).json({
          ok: true,
          data: data && typeof data === 'object' ? data : { result: data },
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to submit UTR reference.');
      }
    }
  );

  // 10. Saved Addresses CRUD (reusing shared address helper)
  router.get(
    '/addresses',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const addresses = await listUserAddresses(req.user!.id, options.addressStore);
        return res.status(200).json({ ok: true, data: addresses });
      } catch (err: any) {
        return sendError(res, err, 'Unable to load saved addresses.');
      }
    }
  );

  router.post(
    '/addresses',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const address = await createUserAddress(req.user!.id, req.body || {}, options.addressStore);
        return res.status(201).json({ ok: true, data: address });
      } catch (err: any) {
        return sendError(res, err, 'Unable to save address.');
      }
    }
  );

  router.patch(
    '/addresses/:id',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const address = await updateUserAddress(
          req.user!.id,
          String(req.params.id || ''),
          req.body || {},
          options.addressStore
        );
        return res.status(200).json({ ok: true, data: address });
      } catch (err: any) {
        return sendError(res, err, 'Unable to update address.');
      }
    }
  );

  router.post(
    '/addresses/:id/default',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const address = await setDefaultUserAddress(
          req.user!.id,
          String(req.params.id || ''),
          options.addressStore
        );
        return res.status(200).json({ ok: true, data: address });
      } catch (err: any) {
        return sendError(res, err, 'Unable to set default address.');
      }
    }
  );

  router.delete(
    '/addresses/:id',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const result = await deleteUserAddress(
          req.user!.id,
          String(req.params.id || ''),
          options.addressStore
        );
        return res.status(200).json({ ok: true, data: result });
      } catch (err: any) {
        return sendError(res, err, 'Unable to delete address.');
      }
    }
  );

  // 11. Mobile Notifications Center (user-scoped)
  router.get(
    '/notifications',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const supabase = requireSupabaseAdmin();
        const { data: rows, error } = await supabase
          .from('user_notifications')
          .select('*')
          .eq('user_id', req.user!.id)
          .order('created_at', { ascending: false })
          .limit(40);
        if (error) throw error;
        const notifications = (rows || []).map((r: any) => normalizeNotificationRow(r));
        const unreadCount = notifications.filter((n) => !n.isRead).length;
        return res.status(200).json({
          ok: true,
          data: { notifications, unreadCount },
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to load notifications.');
      }
    }
  );

  router.post(
    '/notifications/read-all',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const supabase = requireSupabaseAdmin();
        const { error } = await supabase
          .from('user_notifications')
          .update({ is_read: true })
          .eq('user_id', req.user!.id)
          .eq('is_read', false);
        if (error) throw error;
        return res.status(200).json({ ok: true, data: { updated: true } });
      } catch (err: any) {
        return sendError(res, err, 'Unable to mark notifications as read.');
      }
    }
  );

  router.post(
    '/notifications/:id/read',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const id = String(req.params.id || '').trim();
        if (!isValidUuid(id)) {
          return res.status(400).json({ ok: false, error: 'Invalid notification ID.' });
        }
        const supabase = requireSupabaseAdmin();
        const { error } = await supabase
          .from('user_notifications')
          .update({ is_read: true })
          .eq('id', id)
          .eq('user_id', req.user!.id);
        if (error) throw error;
        return res.status(200).json({ ok: true, data: { id, isRead: true } });
      } catch (err: any) {
        return sendError(res, err, 'Unable to mark notification as read.');
      }
    }
  );

  // 12. FCM Device Push Token Registration & Logout Unregistration
  const deviceRateLimit = createMobileIpRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 30,
    message: 'Too many device token requests. Please wait a minute and try again.',
  });

  router.post(
    '/devices/register',
    requireMobileAppKey,
    requireMobileUser,
    deviceRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const fcmToken =
          typeof req.body?.fcmToken === 'string' ? req.body.fcmToken.trim() : '';
        if (!fcmToken || fcmToken.length < 10 || fcmToken.length > 4096 || /\s/.test(fcmToken)) {
          return res.status(400).json({
            ok: false,
            error: 'A valid fcmToken is required.',
          });
        }

        const rawPlatform =
          typeof req.body?.platform === 'string'
            ? req.body.platform.trim().toLowerCase()
            : 'android';
        const platform = rawPlatform || 'android';
        if (!['android', 'ios', 'web'].includes(platform)) {
          return res.status(400).json({
            ok: false,
            error: 'Unsupported platform. Expected android, ios, or web.',
          });
        }

        const rawAppVersion =
          typeof req.body?.appVersion === 'string'
            ? req.body.appVersion.trim().slice(0, 64)
            : req.appVersionCode !== undefined
              ? String(req.appVersionCode)
              : '';
        const appVersion = rawAppVersion || null;

        const userId = req.user!.id;
        const userEmail = String(req.user!.email || '').trim().toLowerCase();
        const allowlisted = Boolean(userEmail && getAdminAllowlist().includes(userEmail));
        let isAdmin = allowlisted || isUserAdmin(req.user);

        if (options.deviceStore) {
          const storeAdmin = await options.deviceStore.isUserAdmin(userId, userEmail);
          if (typeof storeAdmin === 'boolean') {
            isAdmin = storeAdmin || allowlisted;
          }
          await options.deviceStore.upsertDeviceToken({
            user_id: userId,
            fcm_token: fcmToken,
            platform,
            app_version: appVersion,
            is_admin: isAdmin,
            updated_at: new Date().toISOString(),
          });
        } else {
          const supabase = requireSupabaseAdmin();
          try {
            const { data: profileRow } = await supabase
              .from('profiles')
              .select('role')
              .eq('id', userId)
              .maybeSingle();
            if (profileRow && typeof profileRow.role === 'string') {
              isAdmin = profileRow.role === 'admin' || allowlisted;
            }
          } catch {
            // Fall back to allowlist / verified token role if profile query fails
          }

          const { error: upsertErr } = await supabase
            .from('user_device_tokens')
            .upsert(
              {
                user_id: userId,
                fcm_token: fcmToken,
                platform,
                app_version: appVersion,
                is_admin: isAdmin,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'fcm_token' }
            );
          if (upsertErr) throw upsertErr;
        }

        return res.status(200).json({
          ok: true,
          data: {
            registered: true,
            isAdmin,
          },
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to register device token.');
      }
    }
  );

  router.post(
    '/devices/unregister',
    requireMobileAppKey,
    requireMobileUser,
    deviceRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const fcmToken =
          typeof req.body?.fcmToken === 'string' ? req.body.fcmToken.trim() : '';
        if (!fcmToken || fcmToken.length < 10 || fcmToken.length > 4096 || /\s/.test(fcmToken)) {
          return res.status(400).json({
            ok: false,
            error: 'A valid fcmToken is required.',
          });
        }

        if (options.deviceStore) {
          await options.deviceStore.deleteDeviceToken(req.user!.id, fcmToken);
        } else {
          const supabase = requireSupabaseAdmin();
          const { error } = await supabase
            .from('user_device_tokens')
            .delete()
            .eq('fcm_token', fcmToken)
            .eq('user_id', req.user!.id);
          if (error) throw error;
        }

        return res.status(200).json({
          ok: true,
          data: {
            unregistered: true,
          },
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to unregister device token.');
      }
    }
  );

  // 13. Clean 5-Step Learn Guides, 5-Day Expiring Photo Submission & Certificates
  router.get(
    '/learn',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const supabase = options.submissionsSupabase || requireSupabaseAdmin();
        const payload = await buildUserLearnHubPayload(supabase, req.user!.id, {
          isAdmin: isUserAdmin(req.user),
          autoHeal: true,
        });
        return res.status(200).json({ ok: true, data: payload });
      } catch (err: any) {
        return sendError(res, err, 'Unable to load Learn guides.');
      }
    }
  );

  router.get(
    '/learn/:slug',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const slug = String(req.params.slug || '').trim();
        const payload = await getStudentLearnPayload({
          supabase: options.submissionsSupabase,
          userId: req.user!.id,
          projectSlug: slug,
          isAdmin: isUserAdmin(req.user),
        });
        return res.status(200).json({ ok: true, data: payload });
      } catch (err: any) {
        return sendError(res, err, 'Unable to load project guide.');
      }
    }
  );

  router.post(
    '/learn/:slug/submit',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const slug = String(req.params.slug || '').trim();
        const body = req.body || {};
        const submitted = await submitBuildPhoto({
          supabase: options.submissionsSupabase,
          userId: req.user!.id,
          userEmail: String(req.user!.email || ''),
          userName: String(req.user!.name || 'Student Maker'),
          isAdmin: isUserAdmin(req.user),
          projectSlug: slug,
          fileBase64: body.fileBase64 ?? body.photoBase64 ?? body.imageBase64,
          contentType: body.contentType ?? body.mimeType,
          buildNote: body.buildNote ?? body.note ?? '',
          notifyAdminsFn: options.notifyAdminsFn,
        });
        return res.status(201).json({ ok: true, data: submitted });
      } catch (err: any) {
        return sendError(res, err, 'Unable to submit build photo.');
      }
    }
  );

  router.get(
    '/certificates',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const certs = await listUserCertificatesServer(
          req.user!.id,
          options.submissionsSupabase
        );
        return res.status(200).json({ ok: true, data: certs });
      } catch (err: any) {
        return sendError(res, err, 'Unable to load certificates.');
      }
    }
  );

  router.get(
    '/certificates/:certId',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const certId = String(req.params.certId || '').trim().toUpperCase();
        const cert = await verifyCertificateServer(certId, options.submissionsSupabase);
        if (!cert) {
          return res.status(404).json({ ok: false, error: 'Certificate not found.' });
        }
        return res.status(200).json({ ok: true, data: cert });
      } catch (err: any) {
        return sendError(res, err, 'Unable to load certificate.');
      }
    }
  );

  // 14. Complete First-Time WhatsApp Profile Onboarding
  router.post(
    '/auth/complete-profile',
    requireMobileAppKey,
    requireMobileUser,
    authRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const result = await completeUserProfile({
          supabaseOverride: options.authSupabase,
          userId: req.user!.id,
          authEmail: req.user!.email || null,
          authMetadata: null,
          input: req.body || {},
        });

        if (!result.ok) {
          return res.status(result.status).json({
            ok: false,
            error: result.error,
          });
        }

        return res.status(200).json({
          ok: true,
          data: result.data,
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to complete profile right now.');
      }
    }
  );

  // 15. Mobile Feedback & Reviews (1 review per account)
  const feedbackRateLimit = createMobileIpRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 15,
    message: 'Too many feedback requests. Please wait a minute and try again.',
  });

  router.get(
    '/feedback/me',
    requireMobileAppKey,
    requireMobileUser,
    async (req: MobileRequest, res: Response) => {
      try {
        const supabase = options.feedbackSupabase || requireSupabaseAdmin();
        const data = await getUserFeedbackAndKits({
          supabase,
          userId: req.user!.id,
          userEmail: req.user!.email || null,
        });
        return res.status(200).json({ ok: true, data });
      } catch (err: any) {
        return sendError(res, err, 'Unable to load your feedback status.');
      }
    }
  );

  router.post(
    '/feedback',
    requireMobileAppKey,
    requireMobileUser,
    feedbackRateLimit,
    async (req: MobileRequest, res: Response) => {
      try {
        const supabase = options.feedbackSupabase || requireSupabaseAdmin();
        const result = await submitMobileFeedback({
          supabase,
          userId: req.user!.id,
          userEmail: req.user!.email || null,
          userName: req.user!.name || null,
          input: req.body || {},
        });

        if (!result.ok) {
          return res.status(result.status).json({
            ok: false,
            error: result.error,
          });
        }

        return res.status(result.status).json({
          ok: true,
          data: result.data,
        });
      } catch (err: any) {
        return sendError(res, err, 'Unable to submit feedback right now.');
      }
    }
  );

  return router;
}
