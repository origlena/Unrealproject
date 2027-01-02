import "dotenv/config";
import crypto from "node:crypto";
import express from "express";
import fs from "fs";
import path from "path";
import {
  buildAndroidAssetLinksJson,
  buildComparisonGuideFallbackHtml,
  buildDynamicLlmsTxt,
  buildGoogleMerchantXml,
  buildOpenAiProductsJson,
  buildRobotsTxt,
  buildRootFallbackHtml,
  buildServerCategoryStructuredData,
  buildServerComparisonGuideStructuredData,
  buildServerGuideStructuredData,
  buildServerProductStructuredData,
  buildSitemapXml,
  buildStaticPageStructuredData,
  buildStaticPolicyFallbackSections,
  CANONICAL_SITE_URL,
  FallbackProductCard,
  getAllSeoCategoryLinks,
  injectRouteMetaIntoHtml,
  loadDistIndexHtmlTemplate,
  SeoCatalogProduct,
  SeoCatalogProject,
  SitemapRecord,
  STATIC_PAGE_META_MAP,
} from "./server/lib/seoHtml.js";
import {
  ALL_SEO_CATEGORIES,
  getSeoCategoryBySlug,
  KIT_SEO_CATEGORIES,
  PART_SEO_CATEGORIES,
} from "./src/config/seoCategories.js";
import {
  getComparisonGuideBySlug,
  getRelevantComparisonGuidesForCategory,
  getRelevantComparisonGuidesForProduct,
  matchInStockGuideProducts,
  SEO_COMPARISON_GUIDES,
} from "./src/config/seoComparisonGuides.js";
import {
  doesRowMatchSlug,
  getSlugLookupCandidates,
  isKnownCanonicalOrAliasSlug,
  normalizeSlugValue,
  resolveCanonicalSlug,
} from "./src/config/slugAliases.js";
import {
  getPrimarySeoCategory,
  getProductDepth,
  matchesPrimarySeoCategory,
} from "./src/config/productDepth.js";
import { getIndexNowKey } from "./server/lib/indexNow.js";
import { computeApprovedProductReviewStats } from "./src/utils/v76Guardrails.js";
import {
  getCanonicalSiteUrl,
  isNoIndexPath,
  isNonCanonicalStagingHost,
} from "./server/lib/siteUrl.js";
import {
  AuthenticatedRequest,
  createRateLimiter,
  createRequireAuth,
  isUserAdmin,
  requireAdmin,
  TokenVerifier,
} from "./server/lib/authMiddleware.js";
import {
  createServerOrder,
  formatPublicTrackingResponse,
  verifyTrackingOwnership,
} from "./server/lib/orders.js";
import {
  CouponLookupFn,
  lookupCouponRuleByCode,
  validateCouponForSubtotal,
} from "./server/lib/coupons.js";
import {
  issueCertificateServer,
  revokeCertificateServer,
  verifyCertificateServer,
} from "./server/lib/certificates.js";
import {
  getSupabaseAdmin,
  getSupabaseHealthInfo,
  getSupabaseKeyMode,
  isSupabaseConfigured,
  isSupabaseMissingTableError,
  isSupabasePermissionError,
  requireSupabaseAdmin,
  SupabaseConfigError,
} from "./server/lib/supabaseAdmin.js";
import { createStoreRouter } from "./server/lib/storeRouter.js";
import { createMobileRouter, MobileCatalogFetcher } from "./server/lib/mobileRouter.js";
import { createAdminAgentRouter } from "./server/lib/adminAgentRouter.js";
import {
  AddressStore,
  createUserAddress,
  deleteUserAddress,
  listUserAddresses,
  setDefaultUserAddress,
  updateUserAddress,
} from "./server/lib/addresses.js";
import {
  GeoFetcher,
  parseCoordinates,
  reverseGeocode,
  searchPlaces,
} from "./server/lib/geo.js";
import {
  buildSignedMockWebhook,
  getPaymentAdapter,
  getPaymentProviderName,
  PaymentAdapter,
  PaymentProviderName,
} from "./server/payments/index.js";
import { isValidUuid, processPaymentWebhook } from "./server/payments/webhookProcessor.js";
import {
  formatPaiseInr,
  getMerchantUpiVpa,
  getUpiHealthInfo,
  isValidUpiVpa,
  isValidUtr,
  parseUpiBridgePayload,
  ParsedUpiBridgePayload,
  signUpiBridgeWebhook,
  verifyUpiBridgeWebhook,
} from "./server/payments/upiBridge.js";
import {
  createNotification,
  normalizeNotificationRow,
  notifyAdmins,
  notifyOrderPaymentConfirmed,
  NotificationType,
} from "./server/lib/notifications.js";
import {
  buildUserLearnHubPayload,
  grantKitEntitlementsForOrder,
} from "./server/lib/entitlements.js";
import {
  resolvePushChannelId,
  sendPushToTokens,
  sendPushToUser,
} from "./server/lib/push.js";
import {
  deleteCatalogMediaObject,
  MAX_CATALOG_UPLOAD_BYTES,
  uploadCatalogMediaBuffer,
} from "./server/lib/storage.js";
import {
  isUuidString,
  listAdminCatalogKits,
  syncAllKitsToProjects,
  syncProductKitToProject,
} from "./server/lib/catalogSync.js";
import {
  cleanupExpiredSubmissionPhotos,
  getStudentLearnPayload,
  listAdminSubmissions,
  reviewSubmission,
  submitBuildPhoto,
} from "./server/lib/submissions.js";
import {
  escapeHtml,
  getEmailActivityStatus,
  isValidEmailAddress,
  renderBrandedEmail,
  sendEmail,
  SendEmailOptions,
  SendEmailResult,
} from "./server/lib/mailer.js";
import { extractClientIp, requestEmailOtp } from "./server/lib/emailOtp.js";
import { completeVerifiedSignup } from "./server/lib/authHelpers.js";
import {
  completeUserProfile,
  extractExtendedProfile,
  isAuthProviderType,
  isMissingColumnError,
  isProfileComplete,
  isUserBlockedInDb,
  isValidUnifiedRole,
  normalizeStoredPhone,
  normalizeUserRole,
  SUSPENDED_ACCOUNT_MESSAGE,
  upsertUnifiedUserRecord,
} from "./server/lib/userSync.js";
import {
  completeWhatsappOtpAuth,
  requestLinkPhoneOtp,
  requestWhatsappOtp,
  verifyAndLinkPhoneOtp,
  WorkerSendFn,
} from "./server/lib/whatsappOtp.js";

function logDbRouteError(context: string, err: any) {
  if (err instanceof SupabaseConfigError || err?.status === 503) {
    console.error(`[${context}] ${err.message}`);
    return;
  }
  if (isSupabaseMissingTableError(err)) {
    console.error(
      `[${context}] Supabase table missing. Run supabase/schema.sql in your Supabase SQL Editor.`
    );
    return;
  }
  if (isSupabasePermissionError(err)) {
    console.error(
      `[${context}] Supabase permission denied (42501). Run the latest supabase/schema.sql (with explicit GRANT statements) and verify SUPABASE_SECRET_KEY (sb_secret_...).`
    );
    return;
  }
  console.error(`${context}:`, err);
}


export interface AppDependencies {
  verifyToken?: TokenVerifier;
  paymentAdapter?: PaymentAdapter;
  onUnifiedFinalizePaidOrder?: (params: {
    orderId: string;
    sessionId?: string;
    provider: PaymentProviderName;
    gatewayPaymentId: string;
    utrNumber?: string;
    eventId: string;
  }) => Promise<Record<string, unknown>>;
  onUnifiedMarkPaymentFailed?: (params: {
    orderId: string;
    sessionId?: string;
    provider: PaymentProviderName;
    reason?: string;
    eventId: string;
  }) => Promise<Record<string, unknown>>;
  upiBridgeSecret?: string;
  onVerifyUpiWebhook?: (payload: ParsedUpiBridgePayload) => Promise<Record<string, unknown>>;
  lookupCouponByCode?: CouponLookupFn;
  addressStore?: AddressStore;
  geoFetcher?: GeoFetcher;
  mobileCatalogFetcher?: MobileCatalogFetcher;
  seoCatalogFetcher?: () => Promise<{
    products: SeoCatalogProduct[];
    projects: SeoCatalogProject[];
  }>;
  seoSupabaseOverride?: any;
  adminCatalogSupabase?: any;
  storeSupabase?: any;
  storageRemoveFn?: (paths: string[]) => Promise<any>;
  adminAgentSupabase?: any;
  submissionsSupabase?: any;
  notifyAdminsFn?: (payload: any) => Promise<any>;
  notifyStudentFn?: (userId: string, payload: any) => Promise<any>;
  aiFetchImpl?: typeof fetch;
  adminAgentActionSecret?: string;
  emailSupabase?: any;
  sendEmailFn?: (opts: SendEmailOptions) => Promise<SendEmailResult>;
  sendWhatsappWorkerFn?: WorkerSendFn;
  createAuthClientFn?: () => any;
  otpSecretOverride?: string;
  enableHtmlMetaRoutes?: boolean;
  htmlTemplate?: string;
}

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  app.set("trust proxy", 1);

  // Prevent duplicate indexing of *.vercel.app / non-production staging hosts & private routes
  app.use((req, res, next) => {
    const forwardedOrHost = req.headers["x-forwarded-host"] || req.headers.host;
    if (isNonCanonicalStagingHost(forwardedOrHost) || isNoIndexPath(req.path)) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
    }
    next();
  });

  // 301 strip trailing slashes (except root "/" and "/api/*")
  app.use((req, res, next) => {
    if (
      (req.method === "GET" || req.method === "HEAD") &&
      req.path.length > 1 &&
      req.path.endsWith("/") &&
      !req.path.startsWith("/api/")
    ) {
      const stripped = req.path.replace(/\/+$/, "") || "/";
      const queryIdx = req.originalUrl.indexOf("?");
      const qs = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : "";
      return res.redirect(301, `${stripped}${qs}`);
    }
    next();
  });

  // 301 canonical redirects for legacy/singular storefront URLs
  const SEO_REDIRECT_MAP: Record<string, string> = {
    "/product": "/shop",
    "/products": "/shop",
    "/kit": "/kits",
    "/part": "/parts",
    "/components": "/parts",
    "/guide": "/guides",
    "/track": "/track-order",
  };
  Object.entries(SEO_REDIRECT_MAP).forEach(([fromPath, toPath]) => {
    app.get(fromPath, (req, res) => {
      const queryIdx = req.originalUrl.indexOf("?");
      const qs = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : "";
      res.redirect(301, `${toPath}${qs}`);
    });
  });

  app.get(["/lab/:slug", "/learn/:slug/lab"], (req, res) => {
    const slug = String(req.params.slug || "").trim();
    const queryIdx = req.originalUrl.indexOf("?");
    const qs = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : "";
    if (!slug) return res.redirect(301, `/learn${qs}`);
    return res.redirect(301, `/learn/${encodeURIComponent(slug)}${qs}`);
  });

  app.get("/products/:slug", (req, res) => {
    const slug = String(req.params.slug || "").trim();
    const queryIdx = req.originalUrl.indexOf("?");
    const qs = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : "";
    if (!slug) return res.redirect(301, `/shop${qs}`);
    return res.redirect(301, `/product/${encodeURIComponent(slug)}${qs}`);
  });

  const requireAuth = createRequireAuth(deps.verifyToken);
  const aiRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 20,
    message: "AI generation rate limit reached. Please wait a minute before trying again.",
  });
  const agentRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 30,
    message: "Too many AI Copilot requests. Please wait a minute before trying again.",
  });
  const trackRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 30,
    message: "Too many tracking requests. Please wait a moment and try again.",
  });
  const couponRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 25,
    message: "Too many coupon checks. Please wait a moment and try again.",
  });
  const geoRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 40,
    message: "Too many location lookups. Please wait a moment and try again.",
  });
  const seenUnifiedWebhookEvents = new Set<string>();

  // IMPORTANT: Unified pluggable payment webhook MUST receive raw body BEFORE express.json().
  app.post(
    "/api/webhooks/payment",
    express.raw({ type: "application/json" }),
    async (req, res) => {
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}));

        const result = await processPaymentWebhook(rawBody, req.headers, {
          seenEventIds: seenUnifiedWebhookEvents,
          adapter: deps.paymentAdapter,
          onFinalizePaidOrder: deps.onUnifiedFinalizePaidOrder,
          onMarkPaymentFailed: deps.onUnifiedMarkPaymentFailed,
        });
        return res.status(result.status).json(result.body);
      } catch (err: any) {
        logDbRouteError("Unified payment webhook error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ ok: false, error: err?.message || "Webhook processing failed." });
      }
    }
  );

  // Helper shared by raw webhook endpoint and Admin sandbox simulator
  const executeVerifiedUpiBridgeWebhook = async (
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): Promise<{ status: number; body: Record<string, unknown> }> => {
    const secret = String(deps.upiBridgeSecret ?? process.env.UPI_BRIDGE_SECRET ?? "").trim();
    if (!secret) {
      return {
        status: 503,
        body: { ok: false, error: "UPI_BRIDGE_SECRET is not configured on the server." },
      };
    }

    const sigCheck = verifyUpiBridgeWebhook(rawBody, headers, secret);
    if (!sigCheck.valid) {
      return {
        status: 401,
        body: { ok: false, error: sigCheck.reason || "Invalid bridge webhook signature." },
      };
    }

    const parsed = parseUpiBridgePayload(rawBody);
    if (parsed.ok === false) {
      return {
        status: 400,
        body: { ok: false, error: parsed.error },
      };
    }

    if (deps.onVerifyUpiWebhook) {
      const rpcResult = await deps.onVerifyUpiWebhook(parsed.data);
      return { status: 200, body: { ok: true, ...rpcResult } };
    }

    const supabase = requireSupabaseAdmin();
    const { data, error } = await supabase.rpc("verify_upi_webhook_payment", {
      p_amount_paise: parsed.data.amountPaise,
      p_utr_number: parsed.data.utrNumber,
      p_sender_name: parsed.data.senderName,
      p_sender_vpa: parsed.data.senderVpa,
      p_source_app: parsed.data.sourceApp,
      p_raw_payload: parsed.data.rawPayload,
    });

    if (error) throw error;
    const resultObj = data && typeof data === "object" ? (data as Record<string, any>) : null;
    if (resultObj?.matched && !resultObj?.already_processed && resultObj?.order_id) {
      const confirmedOrderId = String(resultObj.order_id);
      void grantKitEntitlementsForOrder(supabase, confirmedOrderId).catch((err) => {
        console.warn("[UPI Bridge] kit entitlement grant failed:", confirmedOrderId, err?.message || err);
      });
      void notifyOrderPaymentConfirmed(confirmedOrderId);
    }
    return { status: 200, body: { ok: true, ...(resultObj ? resultObj : { result: data }) } };
  };

  // IMPORTANT: Android Notification Bridge webhook MUST receive raw body BEFORE express.json().
  app.post(
    "/api/webhooks/upi-bridge",
    express.raw({ type: "application/json" }),
    async (req, res) => {
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}));

        const result = await executeVerifiedUpiBridgeWebhook(rawBody, req.headers);
        return res.status(result.status).json(result.body);
      } catch (err: any) {
        logDbRouteError("UPI Bridge webhook error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({
          ok: false,
          error: err?.message || "UPI bridge webhook processing failed.",
        });
      }
    }
  );

  app.use(express.json({ limit: "10mb" }));

  // --- Supabase PostgreSQL Data Store Gateway (strict per-collection auth & RLS-aligned) ---
  app.use(
    "/api/store",
    createStoreRouter(deps.verifyToken, {
      supabaseOverride: deps.storeSupabase,
      storageRemoveFn: deps.storageRemoveFn,
      onInvalidateSeoCache: () => {
        seoCatalogCache = null;
      },
    })
  );

  // --- Dedicated Native Android Mobile App API Layer (/api/mobile/*) ---
  app.use(
    "/api/mobile",
    createMobileRouter(deps.verifyToken, {
      addressStore: deps.addressStore,
      catalogFetcher: deps.mobileCatalogFetcher,
      submissionsSupabase: deps.submissionsSupabase,
      notifyAdminsFn: deps.notifyAdminsFn,
      authSupabase: deps.emailSupabase,
      sendEmailFn: deps.sendEmailFn,
      createAuthClientFn: deps.createAuthClientFn,
      otpSecretOverride: deps.otpSecretOverride,
    })
  );

  // --- Public Web 6-Digit Email OTP Signup Routes ---
  const otpRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 20,
    message: "Too many verification requests. Please wait a minute and try again.",
  });

  app.post("/api/auth/otp/send", otpRateLimit, async (req, res) => {
    try {
      const result = await requestEmailOtp({
        supabaseOverride: deps.emailSupabase,
        email: req.body?.email,
        purpose: req.body?.purpose || "signup",
        clientIp: extractClientIp(req.headers, req.ip || req.socket.remoteAddress),
        source: "web",
        secretOverride: deps.otpSecretOverride,
        sendEmailFn: deps.sendEmailFn,
      });

      if (!result.ok) {
        if (result.retryAfterSeconds) {
          res.setHeader("Retry-After", String(result.retryAfterSeconds));
        }
        return res.status(result.status).json({
          ok: false,
          error: result.error,
          ...(result.retryAfterSeconds ? { retryAfterSeconds: result.retryAfterSeconds } : {}),
        });
      }

      return res.status(200).json({
        ok: true,
        ...result.data,
      });
    } catch (err: any) {
      logDbRouteError("POST /api/auth/otp/send error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        ok: false,
        error: err?.message || "Unable to send verification code right now.",
      });
    }
  });

  app.post("/api/auth/otp/verify-signup", otpRateLimit, async (req, res) => {
    try {
      const result = await completeVerifiedSignup({
        name: req.body?.name,
        email: req.body?.email,
        password: req.body?.password,
        phone: req.body?.phone,
        code: req.body?.code,
        purpose: "signup",
        supabaseOverride: deps.emailSupabase,
        createAuthClientFn: deps.createAuthClientFn,
        otpSecretOverride: deps.otpSecretOverride,
      });

      if (!result.ok) {
        return res.status(result.status).json({
          ok: false,
          error: result.error,
        });
      }

      return res.status(201).json({
        ok: true,
        ...result.data,
      });
    } catch (err: any) {
      logDbRouteError("POST /api/auth/otp/verify-signup error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        ok: false,
        error: err?.message || "Unable to verify code and create account right now.",
      });
    }
  });

  // --- Self-Hosted WhatsApp OTP Auth (Web) ---
  app.post("/api/auth/whatsapp-otp/send", otpRateLimit, async (req, res) => {
    try {
      const result = await requestWhatsappOtp({
        supabaseOverride: deps.emailSupabase,
        phone: req.body?.phone,
        purpose: "login",
        clientIp: extractClientIp(req.headers, req.ip || req.socket.remoteAddress),
        source: "web",
        secretOverride: deps.otpSecretOverride,
        sendWorkerFn: deps.sendWhatsappWorkerFn,
      });

      if (!result.ok) {
        if (result.retryAfterSeconds) {
          res.setHeader("Retry-After", String(result.retryAfterSeconds));
        }
        return res.status(result.status).json({
          ok: false,
          error: result.error,
          ...(result.retryAfterSeconds ? { retryAfterSeconds: result.retryAfterSeconds } : {}),
        });
      }

      return res.status(200).json({
        ok: true,
        ...result.data,
        data: result.data,
      });
    } catch (err: any) {
      logDbRouteError("POST /api/auth/whatsapp-otp/send error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        ok: false,
        error: err?.message || "Unable to send WhatsApp verification code right now.",
      });
    }
  });

  app.post("/api/auth/whatsapp-otp/verify", otpRateLimit, async (req, res) => {
    try {
      const result = await completeWhatsappOtpAuth({
        supabaseOverride: deps.emailSupabase,
        phone: req.body?.phone,
        code: req.body?.code,
        purpose: "login",
        createAuthClientFn: deps.createAuthClientFn,
        secretOverride: deps.otpSecretOverride,
      });

      if (!result.ok) {
        return res.status(result.status).json({
          ok: false,
          error: result.error,
        });
      }

      return res.status(200).json({
        ok: true,
        ...result.data,
        data: result.data,
      });
    } catch (err: any) {
      logDbRouteError("POST /api/auth/whatsapp-otp/verify error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        ok: false,
        error: err?.message || "Unable to verify WhatsApp OTP right now.",
      });
    }
  });

  // --- Authenticated Account Settings: Verify & Link WhatsApp Login Number ---
  app.post(
    "/api/account/phone/send-otp",
    requireAuth,
    otpRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const userId = req.user!.uid;
        const result = await requestLinkPhoneOtp({
          userId,
          phone: req.body?.phone,
          clientIp: extractClientIp(req.headers, req.ip || req.socket.remoteAddress),
          source: "web",
          supabaseOverride: deps.emailSupabase || deps.storeSupabase,
          secretOverride: deps.otpSecretOverride,
          sendWorkerFn: deps.sendWhatsappWorkerFn,
        });

        if (!result.ok) {
          if (result.retryAfterSeconds) {
            res.setHeader("Retry-After", String(result.retryAfterSeconds));
          }
          return res.status(result.status).json({
            ok: false,
            error: result.error,
            ...(result.retryAfterSeconds ? { retryAfterSeconds: result.retryAfterSeconds } : {}),
          });
        }

        return res.status(200).json({
          ok: true,
          ...result.data,
          data: result.data,
        });
      } catch (err: any) {
        logDbRouteError("POST /api/account/phone/send-otp error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({
          ok: false,
          error: err?.message || "Unable to send WhatsApp verification code right now.",
        });
      }
    }
  );

  app.post(
    "/api/account/phone/verify-otp",
    requireAuth,
    otpRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const userId = req.user!.uid;
        const result = await verifyAndLinkPhoneOtp({
          userId,
          phone: req.body?.phone,
          code: req.body?.code,
          supabaseOverride: deps.emailSupabase || deps.storeSupabase,
          secretOverride: deps.otpSecretOverride,
        });

        if (!result.ok) {
          return res.status(result.status).json({
            ok: false,
            error: result.error,
          });
        }

        return res.status(200).json({
          ok: true,
          ...result.data,
          data: result.data,
        });
      } catch (err: any) {
        logDbRouteError("POST /api/account/phone/verify-otp error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({
          ok: false,
          error: err?.message || "Unable to verify WhatsApp number right now.",
        });
      }
    }
  );

  // --- Server-Side Unified Account & Admin Role Sync ---
  app.post("/api/auth/sync-role", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const allowedAdmin = isUserAdmin(user);
      const requestedProviderRaw =
        typeof req.body?.authProvider === "string"
          ? req.body.authProvider
          : typeof req.body?.provider === "string"
          ? req.body.provider
          : "";
      const inferredProvider = isAuthProviderType(requestedProviderRaw)
        ? requestedProviderRaw
        : "email_password";

      let syncedRole = allowedAdmin ? "admin" : normalizeUserRole(user.role);
      let profileUpdated = false;

      try {
        const supabase = deps.emailSupabase || deps.storeSupabase || getSupabaseAdmin();
        if (supabase) {
          if (await isUserBlockedInDb(supabase, user.uid)) {
            return res.status(403).json({
              error: SUSPENDED_ACCOUNT_MESSAGE,
              isBlocked: true,
            });
          }

          const synced = await upsertUnifiedUserRecord({
            supabaseOverride: supabase,
            id: user.uid,
            email: user.email || null,
            name: user.name || user.email?.split("@")[0] || null,
            phone: (user as any).phone || null,
            authProvider: inferredProvider,
            role: allowedAdmin ? "admin" : undefined,
            preserveExistingRole: !allowedAdmin,
            preserveExistingProvider: !isAuthProviderType(requestedProviderRaw),
            updateLastLogin: true,
          });
          if (synced.ok) {
            syncedRole = synced.role;
            profileUpdated = true;
          }
        }
      } catch (dbErr: any) {
        logDbRouteError("Unified user role sync", dbErr);
      }

      let needsProfileCompletion = false;
      let profileMeta: {
        fullName?: string;
        authProvider?: string;
        educationLevel?: string;
        institution?: string;
        stemFocus?: string[];
        city?: string;
        state?: string;
        contactEmail?: string;
        phone?: string;
        phoneVerified?: boolean;
      } = {};

      try {
        const supabase = deps.emailSupabase || deps.storeSupabase || getSupabaseAdmin();
        if (supabase) {
          const { data: userRow } = await supabase
            .from("users")
            .select("*")
            .eq("id", user.uid)
            .maybeSingle();
          if (userRow) {
            const snap = extractExtendedProfile(userRow, {
              id: user.uid,
              email: user.email,
              user_metadata: {},
            });
            needsProfileCompletion = !isProfileComplete(userRow, {
              id: user.uid,
              email: user.email,
              user_metadata: {},
            });
            profileMeta = {
              fullName: snap.fullName,
              authProvider: snap.authProvider,
              educationLevel: snap.educationLevel,
              institution: snap.institution,
              stemFocus: snap.stemFocus,
              city: snap.city,
              state: snap.state,
              contactEmail: snap.contactEmail,
              phone: snap.phone,
              phoneVerified: snap.phoneVerified,
            };
          }
        }
      } catch {
        // Non-fatal fallback
      }

      const isAdminEffective = allowedAdmin || syncedRole === "admin";
      return res.json({
        isAdmin: isAdminEffective,
        role: isAdminEffective ? "admin" : syncedRole,
        claimsUpdated: profileUpdated,
        profileCompleted: !needsProfileCompletion,
        needsProfileCompletion,
        profile: profileMeta,
      });
    } catch (err: any) {
      logDbRouteError("Auth sync-role error", err);
      return res.status(500).json({ error: "Unable to synchronize account role." });
    }
  });

  // --- First-Time WhatsApp Onboarding: Complete Profile ---
  app.post("/api/auth/complete-profile", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const supabase = deps.emailSupabase || deps.storeSupabase || getSupabaseAdmin();
      const result = await completeUserProfile({
        supabaseOverride: supabase,
        userId: user.uid,
        authEmail: user.email || null,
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
        ...result.data,
        data: result.data,
      });
    } catch (err: any) {
      logDbRouteError("POST /api/auth/complete-profile error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        ok: false,
        error: err?.message || "Unable to complete your profile right now.",
      });
    }
  });

  // --- Public Shared Coupon Validator (works for both guests in /cart and logged-in users in /checkout) ---
  app.post("/api/coupons/validate", couponRateLimit, async (req, res) => {
    try {
      const { code, subtotal, items } = req.body || {};

      let effectiveSubtotal: unknown = subtotal;
      if (
        (effectiveSubtotal === undefined || effectiveSubtotal === null || effectiveSubtotal === "") &&
        Array.isArray(items) &&
        items.length > 0 &&
        items.length <= 100
      ) {
        const supabase = requireSupabaseAdmin();
        let computed = 0;
        for (const raw of items) {
          if (!raw || typeof raw !== "object") continue;
          const qty = Math.floor(Number(raw.quantity));
          if (!Number.isFinite(qty) || qty <= 0 || qty > 100) continue;
          const productId = typeof raw.productId === "string" ? raw.productId.trim() : "";
          const projectSlug = typeof raw.projectSlug === "string" ? raw.projectSlug.trim() : "";
          if (productId) {
            const { data: prod } = await supabase
              .from("products")
              .select("price, data")
              .eq("id", productId)
              .maybeSingle();
            const unitPrice = Number(prod?.data?.price ?? prod?.price ?? 0);
            if (Number.isFinite(unitPrice) && unitPrice > 0) computed += unitPrice * qty;
          } else if (projectSlug) {
            const { data: proj } = await supabase
              .from("projects")
              .select("price, data")
              .eq("slug", projectSlug)
              .maybeSingle();
            const unitPrice = Number(proj?.data?.kitPrice ?? proj?.data?.price ?? proj?.price ?? 0);
            if (Number.isFinite(unitPrice) && unitPrice > 0) computed += unitPrice * qty;
          }
        }
        effectiveSubtotal = computed;
      }

      const lookupCoupon: CouponLookupFn = deps.lookupCouponByCode
        ? deps.lookupCouponByCode
        : async (cleanCode) => {
            const supabase = requireSupabaseAdmin();
            return lookupCouponRuleByCode(supabase, cleanCode);
          };

      const result = await validateCouponForSubtotal({
        code,
        subtotal: effectiveSubtotal,
        lookupCoupon,
      });

      if (result.ok === false) {
        return res.status(result.status).json({
          ok: false,
          error: result.error,
          ...(result.code ? { code: result.code } : {}),
          ...(result.minOrderAmount !== undefined ? { minOrderAmount: result.minOrderAmount } : {}),
        });
      }

      return res.json({
        ok: true,
        data: result.data,
      });
    } catch (err: any) {
      logDbRouteError("Validate coupon error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        ok: false,
        error: status === 503 ? err.message : "Unable to validate coupon right now. Please try again.",
      });
    }
  });

  // --- Saved User Addresses CRUD (authenticated, strictly scoped to req.user.uid) ---
  app.get("/api/addresses", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const addresses = await listUserAddresses(req.user!.uid, deps.addressStore);
      return res.json({ addresses });
    } catch (err: any) {
      logDbRouteError("List addresses error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : Number(err?.status) || 500;
      return res.status(status).json({ error: status >= 500 ? "Unable to load saved addresses." : err.message });
    }
  });

  app.post("/api/addresses", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const address = await createUserAddress(req.user!.uid, req.body || {}, deps.addressStore);
      return res.status(201).json({ address });
    } catch (err: any) {
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("Create address error", err);
      return res.status(status).json({ error: status >= 500 ? "Unable to save address." : err.message });
    }
  });

  app.patch("/api/addresses/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const address = await updateUserAddress(
        req.user!.uid,
        String(req.params.id || ""),
        req.body || {},
        deps.addressStore
      );
      return res.json({ address });
    } catch (err: any) {
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("Update address error", err);
      return res.status(status).json({ error: status >= 500 ? "Unable to update address." : err.message });
    }
  });

  app.post("/api/addresses/:id/default", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const address = await setDefaultUserAddress(
        req.user!.uid,
        String(req.params.id || ""),
        deps.addressStore
      );
      return res.json({ address });
    } catch (err: any) {
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("Set default address error", err);
      return res.status(status).json({ error: status >= 500 ? "Unable to set default address." : err.message });
    }
  });

  app.delete("/api/addresses/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const result = await deleteUserAddress(
        req.user!.uid,
        String(req.params.id || ""),
        deps.addressStore
      );
      return res.json(result);
    } catch (err: any) {
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("Delete address error", err);
      return res.status(status).json({ error: status >= 500 ? "Unable to delete address." : err.message });
    }
  });

  // --- Free Geocoding Proxy (Nominatim + India Post enrichment, rate-limited, SSRF-safe) ---
  app.get("/api/geo/reverse", geoRateLimit, async (req, res) => {
    try {
      const coords = parseCoordinates(req.query.lat, req.query.lng);
      if (coords.ok === false) {
        return res.status(400).json({ error: coords.error });
      }
      const data = await reverseGeocode(coords.lat, coords.lng, {
        fetcher: deps.geoFetcher,
        skipCache: Boolean(deps.geoFetcher),
      });
      return res.json({ data });
    } catch (err: any) {
      const status = Number(err?.status) || 502;
      if (status >= 500) console.error("Reverse geocode error:", err?.message || err);
      return res.status(status).json({ error: err?.message || "Unable to fetch address for this location." });
    }
  });

  app.get("/api/geo/search", geoRateLimit, async (req, res) => {
    try {
      const q = typeof req.query.q === "string" ? req.query.q : "";
      const results = await searchPlaces(q, { fetcher: deps.geoFetcher });
      return res.json({ results });
    } catch (err: any) {
      const status = Number(err?.status) || 502;
      if (status >= 500) console.error("Place search error:", err?.message || err);
      return res.status(status).json({ error: err?.message || "Unable to search locations right now." });
    }
  });

  // --- Server-Authoritative Orders ---
  app.post("/api/orders/create", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { items, shippingAddress, couponCode, notes } = req.body || {};
      const result = await createServerOrder({
        uid: req.user!.uid,
        userEmail: req.user!.email,
        items,
        shippingAddress,
        couponCode,
        notes,
      });
      return res.status(201).json(result);
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      if (status >= 500) console.error("Create order error:", err);
      return res.status(status).json({ error: err.message || "Unable to create order." });
    }
  });

  // --- Pluggable Payment Gateway Layer Endpoints ---
  app.post("/api/payments/initiate", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const { orderId } = req.body || {};
      const cleanOrderId = typeof orderId === "string" ? orderId.trim() : "";
      if (!cleanOrderId) {
        return res.status(400).json({ error: "orderId is required." });
      }

      const supabase = requireSupabaseAdmin();
      const { data: orderRow, error: orderErr } = await supabase
        .from("orders")
        .select("*")
        .eq("id", cleanOrderId)
        .maybeSingle();
      if (orderErr) throw orderErr;
      if (!orderRow) {
        return res.status(404).json({ error: "Order not found." });
      }
      if (orderRow.user_id !== req.user!.uid && !isUserAdmin(req.user)) {
        return res.status(403).json({ error: "You do not have permission to pay for this order." });
      }
      if (orderRow.payment_status === "paid" || orderRow.payment_status === "verified") {
        return res.status(400).json({ error: "This order has already been paid." });
      }

      const provider = getPaymentProviderName();
      const amountInr = Number(orderRow.total_amount ?? orderRow.data?.totalAmount ?? 0);
      if (!Number.isFinite(amountInr) || amountInr <= 0) {
        return res.status(400).json({ error: "Invalid order payable amount." });
      }

      const nowIso = new Date().toISOString();
      const { data: existingSession } = await supabase
        .from("payment_sessions")
        .select("*")
        .eq("order_id", cleanOrderId)
        .eq("provider", provider)
        .in("status", ["created", "pending"])
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const orderItems =
        Array.isArray(orderRow.items) && orderRow.items.length > 0
          ? orderRow.items
          : Array.isArray(orderRow.data?.items)
          ? orderRow.data.items
          : [];

      if (existingSession && (existingSession.checkout_url || existingSession.upi_intent)) {
        return res.status(200).json({
          sessionId: existingSession.id,
          orderId: cleanOrderId,
          provider: existingSession.provider,
          amountInr: Number(existingSession.amount_inr),
          status: existingSession.status,
          gatewayOrderId: existingSession.gateway_order_id,
          checkoutUrl: existingSession.checkout_url,
          upiIntent: existingSession.upi_intent,
          clientPayload: existingSession.client_payload || {},
          expiresAt: existingSession.expires_at,
          items: orderItems,
        });
      }

      const baseAppUrl = String(
        process.env.APP_URL ||
          process.env.SITE_URL ||
          `${req.protocol}://${req.get("host")}`
      ).replace(/\/+$/, "");

      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      const { data: newSession, error: insertErr } = await supabase
        .from("payment_sessions")
        .insert({
          order_id: cleanOrderId,
          user_id: orderRow.user_id,
          provider,
          amount_inr: amountInr,
          status: "created",
          expires_at: expiresAt,
        })
        .select("*")
        .single();

      if (insertErr || !newSession) throw insertErr || new Error("Failed to create payment session.");

      const returnUrl = `${baseAppUrl}/pay/${newSession.id}?returned=1`;
      const webhookUrl = `${baseAppUrl}/api/webhooks/payment`;
      const adapter = deps.paymentAdapter || getPaymentAdapter(provider);

      const initiated = await adapter.initiate({
        sessionId: newSession.id,
        orderId: cleanOrderId,
        amountInr,
        customer: {
          name: orderRow.data?.customerName || orderRow.data?.shippingAddress?.fullName,
          email: orderRow.customer_email || orderRow.data?.customerEmail,
          phone: orderRow.customer_phone || orderRow.data?.customerPhone,
        },
        returnUrl,
        webhookUrl,
      });

      const { data: updatedSession, error: updErr } = await supabase
        .from("payment_sessions")
        .update({
          status: "pending",
          gateway_order_id: initiated.gatewayOrderId,
          checkout_url: initiated.checkoutUrl || `/pay/${newSession.id}`,
          upi_intent: initiated.upiIntent || null,
          return_url: returnUrl,
          webhook_url: webhookUrl,
          client_payload: initiated.clientPayload || {},
        })
        .eq("id", newSession.id)
        .select("*")
        .single();

      if (updErr || !updatedSession) throw updErr || new Error("Failed to update payment session.");

      return res.status(200).json({
        sessionId: updatedSession.id,
        orderId: cleanOrderId,
        provider: updatedSession.provider,
        amountInr: Number(updatedSession.amount_inr),
        status: updatedSession.status,
        gatewayOrderId: updatedSession.gateway_order_id,
        checkoutUrl: updatedSession.checkout_url,
        upiIntent: updatedSession.upi_intent,
        clientPayload: updatedSession.client_payload || {},
        expiresAt: updatedSession.expires_at,
        items: orderItems,
      });
    } catch (err: any) {
      logDbRouteError("Payment initiate error", err);
      const status = Number(err?.status) || 500;
      return res.status(status).json({ error: err?.message || "Unable to initiate payment session." });
    }
  });

  app.get("/api/payments/status/:sessionId", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const sessionId = String(req.params.sessionId || "").trim();
      if (!isValidUuid(sessionId)) {
        return res.status(400).json({ error: "Invalid payment session ID." });
      }

      const supabase = requireSupabaseAdmin();
      const { data: sessionRow, error: sessErr } = await supabase
        .from("payment_sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle();

      if (sessErr) throw sessErr;
      if (!sessionRow) {
        return res.status(404).json({ error: "Payment session not found." });
      }
      if (sessionRow.user_id !== req.user!.uid && !isUserAdmin(req.user)) {
        return res.status(403).json({ error: "Forbidden." });
      }

      const { data: orderRow } = await supabase
        .from("orders")
        .select("id, payment_status, total_amount, items, data")
        .eq("id", sessionRow.order_id)
        .maybeSingle();

      let currentStatus = String(sessionRow.status);
      const paymentStatus = String(orderRow?.payment_status || "pending");
      if (paymentStatus === "paid" && currentStatus !== "succeeded") {
        currentStatus = "succeeded";
      } else if (
        (currentStatus === "created" || currentStatus === "pending") &&
        new Date(sessionRow.expires_at).getTime() <= Date.now()
      ) {
        currentStatus = "expired";
        await supabase
          .from("payment_sessions")
          .update({ status: "expired" })
          .eq("id", sessionId)
          .in("status", ["created", "pending"]);
      }

      const orderItems =
        orderRow && Array.isArray(orderRow.items) && orderRow.items.length > 0
          ? orderRow.items
          : orderRow && Array.isArray(orderRow.data?.items)
          ? orderRow.data.items
          : [];

      return res.status(200).json({
        sessionId: sessionRow.id,
        orderId: sessionRow.order_id,
        provider: sessionRow.provider,
        amountInr: Number(sessionRow.amount_inr ?? orderRow?.total_amount ?? 0),
        status: currentStatus,
        paymentStatus,
        gatewayOrderId: sessionRow.gateway_order_id,
        checkoutUrl: sessionRow.checkout_url,
        upiIntent: sessionRow.upi_intent,
        clientPayload: sessionRow.client_payload || {},
        items: orderItems,
        redirectUrl: currentStatus === "succeeded" ? `/order-confirmation/${sessionRow.order_id}` : null,
        expiresAt: sessionRow.expires_at,
        failureReason: sessionRow.failure_reason || null,
      });
    } catch (err: any) {
      logDbRouteError("Payment status error", err);
      const status = Number(err?.status) || 500;
      return res.status(status).json({ error: err?.message || "Unable to fetch payment status." });
    }
  });

  app.post("/api/payments/mock-webhook", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      // Strictly gated — never callable outside mock sandbox mode
      if (getPaymentProviderName() !== "mock") {
        return res.status(403).json({
          error: "Mock webhook simulator is disabled unless PAYMENT_PROVIDER=mock.",
        });
      }

      const { sessionId, outcome } = req.body || {};
      const cleanSessionId = typeof sessionId === "string" ? sessionId.trim() : "";
      if (!isValidUuid(cleanSessionId)) {
        return res.status(400).json({ error: "Valid sessionId is required." });
      }
      if (outcome !== "succeeded" && outcome !== "failed") {
        return res.status(400).json({ error: "outcome must be 'succeeded' or 'failed'." });
      }

      const supabase = requireSupabaseAdmin();
      const { data: sessionRow, error: sessErr } = await supabase
        .from("payment_sessions")
        .select("*")
        .eq("id", cleanSessionId)
        .maybeSingle();

      if (sessErr) throw sessErr;
      if (!sessionRow) {
        return res.status(404).json({ error: "Payment session not found." });
      }
      if (sessionRow.user_id !== req.user!.uid && !isUserAdmin(req.user)) {
        return res.status(403).json({ error: "Forbidden." });
      }
      if (sessionRow.provider !== "mock") {
        return res.status(403).json({ error: "Session does not belong to the mock gateway." });
      }

      const signed = buildSignedMockWebhook({
        orderId: sessionRow.order_id,
        sessionId: sessionRow.id,
        outcome,
      });

      // Runs through the exact same HMAC-verified, replay-protected, idempotent webhook pipeline
      const result = await processPaymentWebhook(signed.rawBody, signed.headers, {
        seenEventIds: seenUnifiedWebhookEvents,
        adapter: deps.paymentAdapter || getPaymentAdapter("mock"),
        onFinalizePaidOrder: deps.onUnifiedFinalizePaidOrder,
        onMarkPaymentFailed: deps.onUnifiedMarkPaymentFailed,
      });

      return res.status(result.status).json(result.body);
    } catch (err: any) {
      logDbRouteError("Mock webhook simulator error", err);
      const status = Number(err?.status) || 500;
      return res.status(status).json({ error: err?.message || "Mock webhook dispatch failed." });
    }
  });

  // --- Unique-Paise Lock UPI Gateway, Realtime & Hybrid UTR Fallback Endpoints ---
  app.post("/api/payments/upi/initiate", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const cleanOrderId = typeof req.body?.orderId === "string" ? req.body.orderId.trim() : "";
      if (!cleanOrderId) {
        return res.status(400).json({ error: "orderId is required." });
      }

      const upiVpa = getMerchantUpiVpa();
      if (!upiVpa || !isValidUpiVpa(upiVpa)) {
        const issue = !upiVpa ? "missing" : "invalid_format";
        console.error(
          `[UPI initiate] MERCHANT_UPI_VPA is ${issue === "missing" ? "not set" : "not a valid UPI ID format (expected name@handle)"}.`
        );
        return res.status(503).json({
          code: "UPI_NOT_CONFIGURED",
          issue,
          error:
            issue === "missing"
              ? "UPI payments are temporarily unavailable: MERCHANT_UPI_VPA is not configured on the server. Add it in your environment secrets (e.g. yourname@okicici) and restart."
              : "UPI payments are temporarily unavailable: MERCHANT_UPI_VPA has an invalid format. Use a valid UPI ID like yourname@okicici without spaces.",
        });
      }

      const merchantName = String(process.env.MERCHANT_NAME || "CraftoLearn").trim() || "CraftoLearn";
      const supabase = requireSupabaseAdmin();

      const { data, error } = await supabase.rpc("create_locked_upi_session", {
        p_order_id: cleanOrderId,
        p_user_id: req.user!.uid,
        p_upi_vpa: upiVpa,
        p_merchant_name: merchantName,
        p_ttl_minutes: 10,
      });

      if (error) {
        const msg = String(error.message || "Unable to create locked UPI session.");
        const status = /not found/i.test(msg)
          ? 404
          : /forbidden/i.test(msg)
          ? 403
          : /already been paid|invalid order|busy/i.test(msg)
          ? 400
          : 500;
        if (status >= 500) logDbRouteError("UPI initiate RPC error", error);
        return res.status(status).json({ error: msg });
      }

      const row = (data || {}) as Record<string, any>;
      const lockedPaise = Number(row.locked_amount_paise || 0);
      return res.status(200).json({
        sessionId: row.session_id,
        orderId: row.order_id,
        baseAmountPaise: Number(row.base_amount_paise || 0),
        paiseOffset: Number(row.paise_offset || 0),
        lockedAmountPaise: lockedPaise,
        formattedAmount: String(row.formatted_amount || formatPaiseInr(lockedPaise)),
        upiVpa: String(row.upi_vpa || upiVpa),
        merchantName: String(row.merchant_name || merchantName),
        upiIntent: String(row.upi_intent || ""),
        status: String(row.status || "pending"),
        expiresAt: row.expires_at,
        reused: Boolean(row.reused),
      });
    } catch (err: any) {
      logDbRouteError("UPI initiate error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to initiate UPI payment." });
    }
  });

  app.get("/api/payments/upi/status/:sessionId", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const sessionId = String(req.params.sessionId || "").trim();
      if (!isValidUuid(sessionId)) {
        return res.status(400).json({ error: "Invalid UPI session ID." });
      }

      const supabase = requireSupabaseAdmin();
      const { data: sessionRow, error: sessErr } = await supabase
        .from("upi_sessions")
        .select("*")
        .eq("id", sessionId)
        .maybeSingle();

      if (sessErr) throw sessErr;
      if (!sessionRow) {
        return res.status(404).json({ error: "UPI session not found." });
      }
      if (sessionRow.user_id !== req.user!.uid && !isUserAdmin(req.user)) {
        return res.status(403).json({ error: "Forbidden." });
      }

      let currentStatus = String(sessionRow.status);
      if (
        currentStatus === "pending" &&
        new Date(sessionRow.expires_at).getTime() <= Date.now()
      ) {
        currentStatus = "expired";
        await supabase
          .from("upi_sessions")
          .update({ status: "expired" })
          .eq("id", sessionId)
          .eq("status", "pending");
      }

      const { data: orderRow } = await supabase
        .from("orders")
        .select("id, payment_status, total_amount, items, data")
        .eq("id", sessionRow.order_id)
        .maybeSingle();

      if (orderRow?.payment_status === "paid" && currentStatus !== "paid") {
        currentStatus = "paid";
      }

      const orderItems =
        orderRow && Array.isArray(orderRow.items) && orderRow.items.length > 0
          ? orderRow.items
          : orderRow && Array.isArray(orderRow.data?.items)
          ? orderRow.data.items
          : [];

      const lockedPaise = Number(sessionRow.locked_amount_paise || 0);
      const simulatorEnabled =
        isUserAdmin(req.user) && String(process.env.ALLOW_UPI_SIMULATOR || "").trim() === "true";

      return res.status(200).json({
        sessionId: sessionRow.id,
        orderId: sessionRow.order_id,
        baseAmountPaise: Number(sessionRow.base_amount_paise || 0),
        paiseOffset: Number(sessionRow.paise_offset || 0),
        lockedAmountPaise: lockedPaise,
        formattedAmount: formatPaiseInr(lockedPaise),
        upiVpa: sessionRow.upi_vpa,
        merchantName: sessionRow.merchant_name || "CraftoLearn",
        upiIntent: sessionRow.upi_intent,
        status: currentStatus,
        paymentStatus: String(orderRow?.payment_status || "pending"),
        utrNumber: sessionRow.utr_number || null,
        matchedVia: sessionRow.matched_via || null,
        adminNote: sessionRow.admin_note || null,
        expiresAt: sessionRow.expires_at,
        paidAt: sessionRow.paid_at || null,
        items: orderItems,
        redirectUrl: currentStatus === "paid" ? `/order-confirmation/${sessionRow.order_id}` : null,
        simulatorEnabled,
      });
    } catch (err: any) {
      logDbRouteError("UPI status error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to fetch UPI session status." });
    }
  });

  app.post("/api/payments/upi/submit-utr", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const cleanSessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";
      const cleanUtr = typeof req.body?.utrNumber === "string" ? req.body.utrNumber.trim() : "";

      if (!isValidUuid(cleanSessionId)) {
        return res.status(400).json({ error: "Valid sessionId is required." });
      }
      if (!isValidUtr(cleanUtr)) {
        return res.status(400).json({ error: "UTR must be exactly 12 numeric digits." });
      }

      const supabase = requireSupabaseAdmin();
      const { data, error } = await supabase.rpc("submit_manual_utr", {
        p_session_id: cleanSessionId,
        p_user_id: req.user!.uid,
        p_utr_number: cleanUtr,
      });

      if (error) {
        const msg = String(error.message || "Unable to submit UTR reference.");
        const status = /not found/i.test(msg)
          ? 404
          : /forbidden/i.test(msg)
          ? 403
          : /already been submitted|12-digit/i.test(msg)
          ? 400
          : 500;
        if (status >= 500) logDbRouteError("Submit manual UTR RPC error", error);
        return res.status(status).json({ error: msg });
      }

      const result = (data || {}) as Record<string, any>;
      if (result.auto_matched && !result.already_paid && result.order_id) {
        const confirmedOrderId = String(result.order_id);
        void grantKitEntitlementsForOrder(supabase, confirmedOrderId).catch((err) => {
          console.warn("[UTR Auto-Match] kit entitlement grant failed:", confirmedOrderId, err?.message || err);
        });
        void notifyOrderPaymentConfirmed(confirmedOrderId);
      } else if (!result.auto_matched && !result.already_paid) {
        void notifyAdmins({
          type: "payment",
          title: `Manual UTR Submitted for Order #${result.order_id || ""}`,
          body: `UTR ${result.utr_number || cleanUtr} needs review in your Admin Orders queue.`,
          actionUrl: "/admin/orders",
          metadata: {
            sessionId: result.session_id || cleanSessionId,
            orderId: result.order_id || null,
            utrNumber: result.utr_number || cleanUtr,
          },
        });
      }
      return res.status(200).json({
        ok: true,
        status: result.status,
        autoMatched: Boolean(result.auto_matched),
        alreadyPaid: Boolean(result.already_paid),
        sessionId: result.session_id,
        orderId: result.order_id,
        utrNumber: result.utr_number,
        redirectUrl: result.status === "paid" ? `/order-confirmation/${result.order_id}` : null,
      });
    } catch (err: any) {
      logDbRouteError("Submit manual UTR error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to submit UTR reference." });
    }
  });

  app.get(
    "/api/admin/upi/review-queue",
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const supabase = requireSupabaseAdmin();
        const [sessionsRes, creditsRes] = await Promise.all([
          supabase
            .from("upi_sessions")
            .select("*")
            .eq("status", "manual_review")
            .order("updated_at", { ascending: false })
            .limit(100),
          supabase
            .from("unmatched_upi_credits")
            .select("*")
            .eq("reconciled", false)
            .order("received_at", { ascending: false })
            .limit(100),
        ]);

        if (sessionsRes.error) throw sessionsRes.error;
        if (creditsRes.error) throw creditsRes.error;

        const sessions = sessionsRes.data || [];
        const credits = creditsRes.data || [];
        const orderIds = Array.from(new Set(sessions.map((s: any) => s.order_id).filter(Boolean)));

        let ordersMap = new Map<string, any>();
        if (orderIds.length > 0) {
          const { data: orderRows, error: ordErr } = await supabase
            .from("orders")
            .select("id, customer_email, customer_phone, total_amount, payment_status, data")
            .in("id", orderIds);
          if (ordErr) throw ordErr;
          for (const row of orderRows || []) {
            ordersMap.set(row.id, row);
          }
        }

        const queue = sessions.map((s: any) => {
          const ord = ordersMap.get(s.order_id);
          const lockedPaise = Number(s.locked_amount_paise || 0);
          const hints = credits.filter(
            (c: any) =>
              Number(c.amount_paise) === lockedPaise ||
              (s.utr_number && c.utr_number && c.utr_number === s.utr_number)
          );

          return {
            sessionId: s.id,
            orderId: s.order_id,
            userId: s.user_id,
            customerName:
              ord?.data?.shippingAddress?.fullName ||
              ord?.data?.customerName ||
              ord?.customer_email ||
              "Customer",
            customerEmail: ord?.customer_email || ord?.data?.customerEmail || "",
            customerPhone: ord?.customer_phone || ord?.data?.customerPhone || "",
            lockedAmountPaise: lockedPaise,
            formattedAmount: formatPaiseInr(lockedPaise),
            utrNumber: s.utr_number || "",
            status: s.status,
            submittedAt: s.updated_at,
            expiresAt: s.expires_at,
            matchingCreditHints: hints.map((h: any) => ({
              id: h.id,
              amountPaise: Number(h.amount_paise),
              formattedAmount: formatPaiseInr(Number(h.amount_paise)),
              utrNumber: h.utr_number || null,
              senderName: h.sender_name || null,
              senderVpa: h.sender_vpa || null,
              sourceApp: h.source_app || null,
              receivedAt: h.received_at,
              exactAmountMatch: Number(h.amount_paise) === lockedPaise,
              exactUtrMatch: Boolean(s.utr_number && h.utr_number === s.utr_number),
            })),
          };
        });

        const unmatchedCredits = credits.map((c: any) => ({
          id: c.id,
          amountPaise: Number(c.amount_paise),
          formattedAmount: formatPaiseInr(Number(c.amount_paise)),
          utrNumber: c.utr_number || null,
          senderName: c.sender_name || null,
          senderVpa: c.sender_vpa || null,
          sourceApp: c.source_app || null,
          receivedAt: c.received_at,
        }));

        return res.status(200).json({ queue, unmatchedCredits });
      } catch (err: any) {
        logDbRouteError("Admin UPI review queue error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to load UTR review queue." });
      }
    }
  );

  app.post(
    "/api/admin/upi/resolve",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const cleanSessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";
        const action = typeof req.body?.action === "string" ? req.body.action.trim().toLowerCase() : "";
        const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 300) : null;

        if (!isValidUuid(cleanSessionId)) {
          return res.status(400).json({ error: "Valid sessionId is required." });
        }
        if (action !== "approve" && action !== "reject") {
          return res.status(400).json({ error: "action must be 'approve' or 'reject'." });
        }

        const supabase = requireSupabaseAdmin();
        const { data, error } = await supabase.rpc("admin_resolve_manual_utr", {
          p_session_id: cleanSessionId,
          p_action: action,
          p_admin_note: note,
        });

        if (error) {
          const msg = String(error.message || "Unable to resolve manual UTR review.");
          const status = /not found/i.test(msg)
            ? 404
            : /cannot reject|action must/i.test(msg)
            ? 400
            : 500;
          if (status >= 500) logDbRouteError("Admin resolve UTR RPC error", error);
          return res.status(status).json({ error: msg });
        }

        const result = (data || {}) as Record<string, any>;
        if (!result.already_processed && result.order_id) {
          if (action === "approve") {
            const confirmedOrderId = String(result.order_id);
            void grantKitEntitlementsForOrder(supabase, confirmedOrderId).catch((err) => {
              console.warn("[Admin UTR Approve] kit entitlement grant failed:", confirmedOrderId, err?.message || err);
            });
            void notifyOrderPaymentConfirmed(confirmedOrderId);
          } else if (action === "reject") {
            void (async () => {
              const { data: sessionRow } = await supabase
                .from("upi_sessions")
                .select("user_id")
                .eq("id", cleanSessionId)
                .maybeSingle();
              if (sessionRow?.user_id) {
                await createNotification({
                  userId: String(sessionRow.user_id),
                  type: "payment",
                  title: `Payment Review Update for Order #${result.order_id}`,
                  body: note
                    ? `Your submitted UTR could not be verified: ${note}`
                    : "Your submitted UTR could not be verified. Please re-check your 12-digit UTR or contact support.",
                  actionUrl: `/pay/${cleanSessionId}`,
                  metadata: { sessionId: cleanSessionId, orderId: result.order_id, action: "reject" },
                });
              }
            })();
          }
        }
        return res.status(200).json({
          ok: true,
          status: result.status,
          alreadyProcessed: Boolean(result.already_processed),
          sessionId: result.session_id,
          orderId: result.order_id,
          utrNumber: result.utr_number || null,
        });
      } catch (err: any) {
        logDbRouteError("Admin resolve UTR error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to resolve UTR review." });
      }
    }
  );

  // Admin-only Sandbox Bridge Simulator (strictly gated by ALLOW_UPI_SIMULATOR === 'true')
  app.post(
    "/api/payments/upi/simulate-bridge",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        if (String(process.env.ALLOW_UPI_SIMULATOR || "").trim() !== "true") {
          return res.status(403).json({
            error: "UPI bridge simulator is disabled. Set ALLOW_UPI_SIMULATOR=true for sandbox testing.",
          });
        }

        const secret = String(deps.upiBridgeSecret ?? process.env.UPI_BRIDGE_SECRET ?? "").trim();
        if (!secret) {
          return res.status(503).json({
            error: "UPI_BRIDGE_SECRET is not configured on the server.",
          });
        }

        const cleanSessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";
        let amountPaise: number | null =
          Number.isInteger(req.body?.amountPaise) && req.body.amountPaise > 0
            ? req.body.amountPaise
            : null;
        let utrNumber =
          typeof req.body?.utrNumber === "string" && isValidUtr(req.body.utrNumber)
            ? req.body.utrNumber.trim()
            : `${Math.floor(100000000000 + Math.random() * 899999999999)}`;

        if (cleanSessionId) {
          if (!isValidUuid(cleanSessionId)) {
            return res.status(400).json({ error: "Invalid sessionId." });
          }
          const supabase = requireSupabaseAdmin();
          const { data: sessionRow, error: sessErr } = await supabase
            .from("upi_sessions")
            .select("id, locked_amount_paise, status")
            .eq("id", cleanSessionId)
            .maybeSingle();
          if (sessErr) throw sessErr;
          if (!sessionRow) {
            return res.status(404).json({ error: "UPI session not found." });
          }
          amountPaise = Number(sessionRow.locked_amount_paise);
        }

        if (!amountPaise || amountPaise <= 0) {
          return res.status(400).json({ error: "Provide a valid sessionId or positive integer amountPaise." });
        }

        const rawPayload = JSON.stringify({
          amount_paise: amountPaise,
          utr_number: utrNumber,
          sender_name: "Sandbox Bridge Tester",
          sender_vpa: "sandbox@upi",
          source_app: "craftolearn_simulator",
          simulated_by: req.user!.email || req.user!.uid,
        });

        const signed = signUpiBridgeWebhook({ rawBody: rawPayload, secret });
        const result = await executeVerifiedUpiBridgeWebhook(signed.rawBody, signed.headers);
        return res.status(result.status).json(result.body);
      } catch (err: any) {
        logDbRouteError("UPI simulate-bridge error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Bridge simulation failed." });
      }
    }
  );

  // Safe Public Order Tracking (requires orderId + matching email OR phone; returns zero PII)
  app.post("/api/orders/track", trackRateLimit, async (req, res) => {
    try {
      const { orderId, email, phone } = req.body || {};
      const cleanOrderId = String(orderId || "").trim().toUpperCase();
      if (!cleanOrderId) {
        return res.status(400).json({ error: "Order ID is required." });
      }
      if (!email && !phone) {
        return res
          .status(400)
          .json({ error: "Please provide the email address or phone number used for the order." });
      }

      const supabase = requireSupabaseAdmin();
      let { data: orderRow, error: orderErr } = await supabase
        .from("orders")
        .select("*")
        .eq("id", cleanOrderId)
        .maybeSingle();
      if (orderErr) throw orderErr;
      if (!orderRow) {
        const alt = await supabase
          .from("orders")
          .select("*")
          .eq("order_number", cleanOrderId)
          .maybeSingle();
        if (alt.error) throw alt.error;
        orderRow = alt.data;
      }

      if (!orderRow) {
        return res.status(404).json({ error: "No matching order found with those details." });
      }

      const data = orderRow.data && typeof orderRow.data === "object" ? orderRow.data : {};
      if (!verifyTrackingOwnership(data, email, phone)) {
        return res.status(404).json({ error: "No matching order found with those details." });
      }

      return res.json({ tracking: formatPublicTrackingResponse(orderRow.id, data) });
    } catch (err: any) {
      logDbRouteError("Track order error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        error:
          status === 503
            ? "Order tracking database is not configured yet."
            : "Unable to look up order status right now.",
      });
    }
  });

  // --- Server-Side Certificate Issuance, Revocation & Public Verification ---
  app.post(
    "/api/admin/certificates/issue",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const certificate = await issueCertificateServer({
          issuedByUid: req.user!.uid,
          studentId: req.body?.studentId,
          studentName: req.body?.studentName,
          studentEmail: req.body?.studentEmail,
          projectId: req.body?.projectId,
          projectTitle: req.body?.projectTitle,
          category: req.body?.category,
          instructorName: req.body?.instructorName,
          organizationName: req.body?.organizationName,
          submissionId: req.body?.submissionId,
        });
        return res.status(201).json({ certificate });
      } catch (err: any) {
        const status = Number(err?.status) || 500;
        if (status >= 500) console.error("Issue certificate error:", err);
        return res.status(status).json({ error: err.message || "Unable to issue certificate." });
      }
    }
  );

  app.post(
    "/api/admin/certificates/revoke",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const certificate = await revokeCertificateServer({
          certificateId: req.body?.certificateId,
          revokedByUid: req.user!.uid,
          reason: req.body?.reason,
        });
        return res.json({ certificate });
      } catch (err: any) {
        const status = Number(err?.status) || 500;
        if (status >= 500) console.error("Revoke certificate error:", err);
        return res.status(status).json({ error: err.message || "Unable to revoke certificate." });
      }
    }
  );

  app.get("/api/certificates/verify/:certId", trackRateLimit, async (req, res) => {
    try {
      const cert = await verifyCertificateServer(
        String(req.params.certId || ""),
        deps.submissionsSupabase
      );
      if (!cert) {
        return res.status(404).json({ error: "Certificate not found." });
      }
      return res.json({ certificate: cert });
    } catch (err: any) {
      logDbRouteError("Verify certificate error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        error:
          status === 503
            ? "Credential registry database is not configured yet."
            : "Unable to verify certificate right now.",
      });
    }
  });

  // --- CraftoLearn V9: 5-Day Expiring Photo Submission Review & Daily Cleanup Cron ---
  app.get("/api/cron/cleanup-submissions", async (req, res) => {
    try {
      const configuredSecret = String(process.env.CRON_SECRET || "").trim();
      if (!configuredSecret) {
        return res.status(503).json({
          ok: false,
          error: "CRON_SECRET is not configured on the server.",
        });
      }
      const authHeader = String(req.headers.authorization || "").trim();
      const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
        ? authHeader.slice(7).trim()
        : "";
      const expectedDigest = crypto.createHash("sha256").update(configuredSecret, "utf8").digest();
      const providedDigest = crypto.createHash("sha256").update(bearerToken || "__missing__", "utf8").digest();
      if (!bearerToken || !crypto.timingSafeEqual(expectedDigest, providedDigest)) {
        return res.status(401).json({ ok: false, error: "Unauthorized cron invocation." });
      }

      const summary = await cleanupExpiredSubmissionPhotos(deps.submissionsSupabase);
      return res.json({ ok: true, data: summary });
    } catch (err: any) {
      logDbRouteError("GET /api/cron/cleanup-submissions error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({
        ok: false,
        error: err?.message || "Failed to clean up expired submission photos.",
      });
    }
  });

  app.get(
    "/api/admin/submissions",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const statusFilter = typeof req.query.status === "string" ? req.query.status : "all";
        const submissions = await listAdminSubmissions({
          supabase: deps.submissionsSupabase,
          status: statusFilter,
        });
        return res.json({ ok: true, data: submissions });
      } catch (err: any) {
        logDbRouteError("GET /api/admin/submissions error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({
          ok: false,
          error: err?.message || "Unable to load build submissions.",
        });
      }
    }
  );

  app.post(
    "/api/admin/submissions/:id/review",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const submissionId = String(req.params.id || "").trim();
        const action = String(req.body?.action || "").trim().toLowerCase();
        const note = typeof req.body?.note === "string" ? req.body.note : "";
        const result = await reviewSubmission({
          supabase: deps.submissionsSupabase,
          submissionId,
          action: action === "approve" ? "approve" : action === "reject" ? "reject" : (action as any),
          note,
          adminUserId: req.user!.uid,
          adminName: req.user!.name || req.user!.email || "CraftoLearn Review Board",
          notifyStudentFn: deps.notifyStudentFn,
        });
        return res.json({ ok: true, data: result });
      } catch (err: any) {
        const status = Number(err?.status) || 500;
        if (status >= 500) logDbRouteError("POST /api/admin/submissions/:id/review error", err);
        return res.status(status).json({
          ok: false,
          error: err?.message || "Unable to review submission.",
        });
      }
    }
  );

  app.get("/api/learn", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const supabase = deps.submissionsSupabase || requireSupabaseAdmin();
      const payload = await buildUserLearnHubPayload(supabase, req.user!.uid, {
        isAdmin: isUserAdmin(req.user),
        autoHeal: true,
      });
      return res.json({ ok: true, data: payload });
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("GET /api/learn error", err);
      return res.status(status).json({
        ok: false,
        error: err?.message || "Unable to load Learn guides.",
      });
    }
  });

  app.get("/api/learn/:slug", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const slug = String(req.params.slug || "").trim();
      const payload = await getStudentLearnPayload({
        supabase: deps.submissionsSupabase,
        userId: req.user!.uid,
        projectSlug: slug,
        isAdmin: isUserAdmin(req.user),
      });
      return res.json({ ok: true, data: payload });
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("GET /api/learn/:slug error", err);
      return res.status(status).json({
        ok: false,
        error: err?.message || "Unable to load Digital Lab.",
      });
    }
  });

  app.post("/api/learn/:slug/submit", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const slug = String(req.params.slug || "").trim();
      const body = req.body || {};
      const submitted = await submitBuildPhoto({
        supabase: deps.submissionsSupabase,
        userId: req.user!.uid,
        userEmail: String(req.user!.email || ""),
        userName: String(req.user!.name || "Student Maker"),
        isAdmin: isUserAdmin(req.user),
        projectSlug: slug,
        fileBase64: body.fileBase64 ?? body.photoBase64 ?? body.imageBase64,
        contentType: body.contentType ?? body.mimeType,
        buildNote: body.buildNote ?? body.note ?? "",
        notifyAdminsFn: deps.notifyAdminsFn,
      });
      return res.status(201).json({ ok: true, data: submitted });
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      if (status >= 500) logDbRouteError("POST /api/learn/:slug/submit error", err);
      return res.status(status).json({
        ok: false,
        error: err?.message || "Unable to submit build photo.",
      });
    }
  });

  // --- Real-Time User Notifications REST API (Web) ---
  app.get("/api/notifications", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const supabase = requireSupabaseAdmin();
      const userId = req.user!.uid;
      const limitParam = Math.min(Math.max(Number(req.query.limit) || 40, 1), 100);

      const { data: rows, error } = await supabase
        .from("user_notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limitParam);

      if (error) throw error;
      const notifications = (rows || []).map(normalizeNotificationRow);
      const unreadCount = notifications.reduce((acc, n) => acc + (n.isRead ? 0 : 1), 0);

      return res.json({ notifications, unreadCount });
    } catch (err: any) {
      logDbRouteError("GET /api/notifications error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to load notifications." });
    }
  });

  app.post("/api/notifications/read-all", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const supabase = requireSupabaseAdmin();
      const { error } = await supabase
        .from("user_notifications")
        .update({ is_read: true })
        .eq("user_id", req.user!.uid)
        .eq("is_read", false);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err: any) {
      logDbRouteError("POST /api/notifications/read-all error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to update notifications." });
    }
  });

  app.post("/api/notifications/:id/read", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const notifId = String(req.params.id || "").trim();
      if (!isValidUuid(notifId)) {
        return res.status(400).json({ error: "Invalid notification ID." });
      }
      const supabase = requireSupabaseAdmin();
      const { error } = await supabase
        .from("user_notifications")
        .update({ is_read: true })
        .eq("id", notifId)
        .eq("user_id", req.user!.uid);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err: any) {
      logDbRouteError("POST /api/notifications/:id/read error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to mark notification as read." });
    }
  });

  app.delete("/api/notifications/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const notifId = String(req.params.id || "").trim();
      if (!isValidUuid(notifId)) {
        return res.status(400).json({ error: "Invalid notification ID." });
      }
      const supabase = requireSupabaseAdmin();
      const { error } = await supabase
        .from("user_notifications")
        .delete()
        .eq("id", notifId)
        .eq("user_id", req.user!.uid);
      if (error) throw error;
      return res.json({ ok: true });
    } catch (err: any) {
      logDbRouteError("DELETE /api/notifications/:id error", err);
      const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
      return res.status(status).json({ error: err?.message || "Unable to delete notification." });
    }
  });

  // --- Admin Storage Pipeline (catalog-media, public images only, max 5 MB) ---
  app.post(
    "/api/admin/upload",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const { fileBase64, fileName, contentType, folder } = req.body || {};
        if (typeof fileBase64 !== "string" || !fileBase64.trim()) {
          return res.status(400).json({ error: "fileBase64 is required." });
        }

        const cleanedBase64 = fileBase64.includes(",")
          ? fileBase64.slice(fileBase64.indexOf(",") + 1)
          : fileBase64.trim();

        const estimatedBytes = Math.floor((cleanedBase64.length * 3) / 4);
        if (estimatedBytes > MAX_CATALOG_UPLOAD_BYTES + 1024) {
          return res.status(400).json({ error: "Image file exceeds the 5 MB upload limit." });
        }

        const buffer = Buffer.from(cleanedBase64, "base64");
        const uploaded = await uploadCatalogMediaBuffer({
          buffer,
          fileName: typeof fileName === "string" ? fileName : "upload.webp",
          contentType: typeof contentType === "string" ? contentType : "",
          folder: typeof folder === "string" ? folder : "products",
        });

        return res.status(201).json({
          ok: true,
          url: uploaded.url,
          path: uploaded.path,
          bucket: uploaded.bucket,
        });
      } catch (err: any) {
        const status = Number(err?.status) || 500;
        if (status >= 500) logDbRouteError("POST /api/admin/upload error", err);
        return res.status(status).json({ error: err?.message || "Image upload failed." });
      }
    }
  );

  app.delete(
    "/api/admin/upload",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const target = String(req.body?.url || req.body?.path || "").trim();
        if (!target) {
          return res.status(400).json({ error: "url or path is required." });
        }
        const result = await deleteCatalogMediaObject(target);
        return res.json({ ok: true, ...result });
      } catch (err: any) {
        const status = Number(err?.status) || 500;
        if (status >= 500) logDbRouteError("DELETE /api/admin/upload error", err);
        return res.status(status).json({ error: err?.message || "Unable to delete image." });
      }
    }
  );

  // --- Admin Notification Broadcast & History ---
  app.get(
    "/api/admin/notifications/recent",
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const supabase = requireSupabaseAdmin();
        const { data: rows, error } = await supabase
          .from("user_notifications")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50);
        if (error) throw error;
        return res.json({
          notifications: (rows || []).map(normalizeNotificationRow),
        });
      } catch (err: any) {
        logDbRouteError("GET /api/admin/notifications/recent error", err);
        return res.status(500).json({ error: err?.message || "Unable to load notification log." });
      }
    }
  );

  app.post(
    "/api/admin/notifications/broadcast",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const target = String(req.body?.target || "all").trim().toLowerCase();
        const title = String(req.body?.title || "").trim().slice(0, 180);
        const body = String(req.body?.body || "").trim().slice(0, 600);
        const actionUrl = typeof req.body?.actionUrl === "string" ? req.body.actionUrl.trim() : "";
        const allowedTypes = new Set<NotificationType>([
          "order",
          "payment",
          "shipping",
          "lab",
          "stock",
          "promo",
          "system",
        ]);
        const rawType = String(req.body?.type || "promo").trim().toLowerCase() as NotificationType;
        const type: NotificationType = allowedTypes.has(rawType) ? rawType : "system";

        if (!title || !body) {
          return res.status(400).json({ error: "Both title and body are required." });
        }

        const supabase = requireSupabaseAdmin();
        let targetUserIds: string[] = [];

        if (target === "user") {
          const explicitUid = String(req.body?.userId || "").trim();
          const email = String(req.body?.email || "").trim().toLowerCase();
          if (explicitUid) {
            targetUserIds = [explicitUid];
          } else if (email) {
            const { data: prof } = await supabase
              .from("profiles")
              .select("id")
              .eq("email", email)
              .maybeSingle();
            if (prof?.id) {
              targetUserIds = [String(prof.id)];
            } else {
              const { data: usr } = await supabase
                .from("users")
                .select("id")
                .ilike("email", email)
                .maybeSingle();
              if (usr?.id) targetUserIds = [String(usr.id)];
            }
          }
          if (targetUserIds.length === 0) {
            return res.status(404).json({ error: "Target user not found." });
          }
        } else {
          const [profRes, usrRes] = await Promise.all([
            supabase.from("profiles").select("id"),
            supabase.from("users").select("id"),
          ]);
          const unique = new Set<string>();
          for (const r of profRes.data || []) if (r?.id) unique.add(String(r.id));
          for (const r of usrRes.data || []) if (r?.id) unique.add(String(r.id));
          targetUserIds = Array.from(unique);
        }

        if (targetUserIds.length === 0) {
          return res.json({ ok: true, sentCount: 0 });
        }

        const safeAction =
          actionUrl && actionUrl.startsWith("/") && !actionUrl.startsWith("//")
            ? actionUrl.slice(0, 300)
            : /^https?:\/\//i.test(actionUrl)
            ? actionUrl.slice(0, 500)
            : null;

        const batchRows = targetUserIds.map((uid) => ({
          user_id: uid,
          type,
          title,
          body,
          action_url: safeAction,
          metadata: {
            broadcast: target !== "user",
            sentBy: req.user!.email || req.user!.uid,
          },
        }));

        const { error } = await supabase.from("user_notifications").insert(batchRows);
        if (error) throw error;

        void (async () => {
          try {
            const channelId = resolvePushChannelId(type, false);
            if (target === "user") {
              await sendPushToUser(targetUserIds[0], {
                type,
                title,
                body,
                actionUrl: safeAction,
                channelId,
                isAdmin: false,
              });
            } else {
              const { data: tokenRows } = await supabase
                .from("user_device_tokens")
                .select("fcm_token")
                .limit(2000);
              const tokens = (tokenRows || [])
                .map((r: any) => String(r?.fcm_token || ""))
                .filter(Boolean);
              if (tokens.length > 0) {
                await sendPushToTokens(tokens, {
                  type,
                  title,
                  body,
                  actionUrl: safeAction,
                  channelId,
                  isAdmin: false,
                });
              }
            }
          } catch (pushErr: any) {
            console.warn("[FCM] Broadcast push dispatch failed:", pushErr?.message || pushErr);
          }
        })();

        return res.status(201).json({ ok: true, sentCount: batchRows.length });
      } catch (err: any) {
        logDbRouteError("POST /api/admin/notifications/broadcast error", err);
        return res.status(500).json({ error: err?.message || "Unable to broadcast notification." });
      }
    }
  );

  // --- Admin Email & SMTP Health Status + Test Dispatch ---
  app.get(
    "/api/admin/email/status",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const limit = Number(req.query.limit || 20);
        const status = await getEmailActivityStatus(deps.emailSupabase, limit);
        return res.status(200).json({ ok: true, ...status });
      } catch (err: any) {
        logDbRouteError("GET /api/admin/email/status error", err);
        return res.status(500).json({
          ok: false,
          error: err?.message || "Unable to load SMTP email status.",
        });
      }
    }
  );

  app.post(
    "/api/admin/email/test",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const requestedTo = String(req.body?.toEmail || req.user?.email || "").trim().toLowerCase();
        if (!isValidEmailAddress(requestedTo)) {
          return res.status(400).json({
            ok: false,
            error: "Please provide a valid recipient email address for the test email.",
          });
        }

        const nowLabel = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
        const adminLabel = escapeHtml(req.user?.email || req.user?.uid || "Admin");
        const html = renderBrandedEmail({
          title: "CraftoLearn SMTP Test Email",
          preheader: "Your Gmail SMTP email connection is working.",
          bodyHtml: `
            <p style="margin:0 0 12px 0;">Hello,</p>
            <p style="margin:0 0 12px 0;">
              This is a live test message triggered from the CraftoLearn Admin Email &amp; SMTP Health panel by <strong>${adminLabel}</strong>.
            </p>
            <p style="margin:0;color:#5B6B60;font-size:13px;">
              Timestamp (IST): <strong>${escapeHtml(nowLabel)}</strong>
            </p>
          `,
          footerNote: "If you received this test email, SMTP delivery is configured and operational.",
        });
        const text = `CraftoLearn SMTP Test Email\n\nTriggered by: ${req.user?.email || req.user?.uid || "Admin"}\nTimestamp (IST): ${nowLabel}\n\nCraftoLearn · by Origlena · craftolearn@gmail.com`;

        const mailer = deps.sendEmailFn || sendEmail;
        const result = await mailer({
          to: requestedTo,
          subject: "CraftoLearn SMTP Test Email",
          html,
          text,
          category: "test",
          source: "admin_manual",
          triggeredBy: req.user!.uid,
          metadata: { triggeredByEmail: req.user!.email || null },
          supabaseOverride: deps.emailSupabase,
        });

        if (!result.ok) {
          return res.status(result.configured ? 502 : 503).json({
            ok: false,
            configured: result.configured,
            fromEmail: result.fromEmail,
            toEmail: result.toEmail,
            error: result.error || "SMTP test delivery failed.",
          });
        }

        return res.status(200).json({
          ok: true,
          configured: true,
          fromEmail: result.fromEmail,
          toEmail: result.toEmail,
          messageId: result.messageId,
        });
      } catch (err: any) {
        logDbRouteError("POST /api/admin/email/test error", err);
        return res.status(500).json({
          ok: false,
          error: err?.message || "Unable to send SMTP test email.",
        });
      }
    }
  );

  // --- Unified Admin Catalog Single-Source-of-Truth API (products kit <-> projects lab) ---
  app.get(
    "/api/admin/catalog/kits",
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const supabase = deps.adminCatalogSupabase || requireSupabaseAdmin();
        const kits = await listAdminCatalogKits(supabase);
        return res.status(200).json({
          ok: true,
          count: kits.length,
          kits,
        });
      } catch (err: any) {
        logDbRouteError("GET /api/admin/catalog/kits error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to load admin kits." });
      }
    }
  );

  app.post(
    "/api/admin/catalog/sync-kits",
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res) => {
      try {
        const supabase = deps.adminCatalogSupabase || requireSupabaseAdmin();
        const result = await syncAllKitsToProjects(supabase);
        seoCatalogCache = null;
        return res.status(200).json({
          ok: true,
          ...result,
        });
      } catch (err: any) {
        logDbRouteError("POST /api/admin/catalog/sync-kits error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to sync project kits." });
      }
    }
  );

  app.post(
    "/api/admin/catalog/kits/:productId/ensure-project",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const productId = String(req.params.productId || "").trim();
        if (!productId) {
          return res.status(400).json({ error: "productId is required." });
        }
        const supabase = deps.adminCatalogSupabase || requireSupabaseAdmin();
        const { data: productRow, error } = await supabase
          .from("products")
          .select("*")
          .eq("id", productId)
          .maybeSingle();
        if (error) throw error;
        if (!productRow) {
          return res.status(404).json({ error: "Product kit not found." });
        }
        const syncResult = await syncProductKitToProject(supabase, productRow);
        if (!syncResult) {
          return res.status(400).json({
            error: "Only product_type='kit' items can have a Digital Lab project.",
          });
        }
        seoCatalogCache = null;
        return res.status(200).json({ ok: true, ...syncResult });
      } catch (err: any) {
        logDbRouteError("POST /api/admin/catalog/kits/:productId/ensure-project error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to ensure Digital Lab project." });
      }
    }
  );

  // --- Admin User Management API (360° profile, role, block/unblock, manual lab access, safe delete) ---
  const formatAdminUserRecord = (row: Record<string, any>) => {
    const d = row?.data && typeof row.data === "object" ? row.data : {};
    const authProviderRaw = String(row.auth_provider || d.authProvider || "email_password")
      .trim()
      .toLowerCase();
    const authProvider = isAuthProviderType(authProviderRaw) ? authProviderRaw : "email_password";
    const email = String(row.email || d.email || "").trim().toLowerCase() || null;
    const phone = normalizeStoredPhone(row.phone || d.phone);
    const name =
      String(row.name || d.name || "").trim() ||
      (email && !/^wa_\d+@phone\.craftolearn\.local$/i.test(email) ? email.split("@")[0] : "") ||
      (phone ? `Learner ${phone.slice(-4)}` : "Learner");
    return {
      id: String(row.id),
      email,
      phone,
      name,
      authProvider,
      role: normalizeUserRole(row.role || d.role),
      isBlocked: row.is_blocked === true || d.isBlocked === true,
      lastLoginAt: row.last_login_at || d.lastLoginAt || null,
      createdAt: row.created_at || d.createdAt || null,
      updatedAt: row.updated_at || d.updatedAt || null,
    };
  };

  const countActiveLabEntitlements = (entRows: any[]): Map<string, number> => {
    const perUserSets = new Map<string, Set<string>>();
    const addSlug = (uid: string, slug: string) => {
      if (!uid || !slug) return;
      if (!perUserSets.has(uid)) perUserSets.set(uid, new Set());
      perUserSets.get(uid)!.add(slug.toLowerCase());
    };

    for (const row of entRows) {
      const uid = String(row?.user_id || row?.data?.userId || row?.id || "").trim();
      if (!uid) continue;
      const d = row?.data && typeof row.data === "object" ? row.data : {};
      // User-doc style (`data.projects` map)
      if (d.projects && typeof d.projects === "object") {
        for (const [key, entry] of Object.entries<any>(d.projects)) {
          if (entry && typeof entry === "object" && entry.granted !== false && entry.revoked !== true) {
            addSlug(uid, String(entry.projectSlug || key));
          }
        }
      }
      // Row-level style
      const status = String(row?.status || "active").toLowerCase();
      if (status !== "revoked" && d.revoked !== true && d.granted !== false) {
        const slugOrId = String(d.projectSlug || d.linkedProjectSlug || row?.project_id || d.projectId || "").trim();
        if (slugOrId) addSlug(uid, slugOrId);
      }
    }

    const counts = new Map<string, number>();
    for (const [uid, set] of perUserSets.entries()) {
      counts.set(uid, set.size);
    }
    return counts;
  };

  app.get(
    "/api/admin/users",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const supabase = deps.adminCatalogSupabase || requireSupabaseAdmin();
        const search = String(req.query.search || "").trim().toLowerCase();
        const providerFilter = String(req.query.provider || "").trim().toLowerCase();
        const roleFilter = String(req.query.role || "").trim().toLowerCase();
        const statusFilter = String(req.query.status || "").trim().toLowerCase();
        const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
        const offset = Math.max(0, Number(req.query.offset) || 0);

        const [usersRes, ordersRes, entsRes] = await Promise.all([
          supabase.from("users").select("*").order("created_at", { ascending: false }).limit(2000),
          supabase.from("orders").select("user_id").limit(5000),
          supabase.from("user_entitlements").select("*").limit(5000),
        ]);

        if (usersRes.error) throw usersRes.error;

        const ordersCountMap = new Map<string, number>();
        if (!ordersRes.error && Array.isArray(ordersRes.data)) {
          for (const ord of ordersRes.data) {
            const uid = String(ord?.user_id || "").trim();
            if (!uid) continue;
            ordersCountMap.set(uid, (ordersCountMap.get(uid) || 0) + 1);
          }
        }

        const labsCountMap =
          !entsRes.error && Array.isArray(entsRes.data)
            ? countActiveLabEntitlements(entsRes.data)
            : new Map<string, number>();

        const allUsers = (Array.isArray(usersRes.data) ? usersRes.data : []).map((row) => {
          const base = formatAdminUserRecord(row);
          return {
            ...base,
            ordersCount: ordersCountMap.get(base.id) || 0,
            labsCount: labsCountMap.get(base.id) || 0,
          };
        });

        const summary = {
          totalUsers: allUsers.length,
          emailOtpCount: allUsers.filter((u) => u.authProvider === "email_otp").length,
          linkOrPasswordCount: allUsers.filter(
            (u) => u.authProvider === "email_link" || u.authProvider === "email_password"
          ).length,
          whatsappOtpCount: allUsers.filter((u) => u.authProvider === "whatsapp_otp").length,
          blockedCount: allUsers.filter((u) => u.isBlocked).length,
        };

        const filtered = allUsers.filter((u) => {
          if (search) {
            const haystack = `${u.name} ${u.email || ""} ${u.phone || ""} ${u.id}`.toLowerCase();
            if (!haystack.includes(search)) return false;
          }
          if (providerFilter && providerFilter !== "all") {
            if (providerFilter === "link" || providerFilter === "link_password") {
              if (u.authProvider !== "email_link" && u.authProvider !== "email_password") return false;
            } else if (u.authProvider !== providerFilter) {
              return false;
            }
          }
          if (roleFilter && roleFilter !== "all") {
            if (u.role !== roleFilter) return false;
          }
          if (statusFilter && statusFilter !== "all") {
            if (statusFilter === "blocked" && !u.isBlocked) return false;
            if (statusFilter === "active" && u.isBlocked) return false;
          }
          return true;
        });

        filtered.sort((a, b) => {
          const tA = new Date(a.lastLoginAt || a.createdAt || 0).getTime();
          const tB = new Date(b.lastLoginAt || b.createdAt || 0).getTime();
          return tB - tA;
        });

        const paginated = filtered.slice(offset, offset + limit);

        return res.status(200).json({
          ok: true,
          summary,
          total: filtered.length,
          limit,
          offset,
          users: paginated,
        });
      } catch (err: any) {
        logDbRouteError("GET /api/admin/users error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to load users." });
      }
    }
  );

  app.get(
    "/api/admin/users/:userId",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const userId = String(req.params.userId || "").trim();
        if (!userId) {
          return res.status(400).json({ error: "userId is required." });
        }
        const supabase = deps.adminCatalogSupabase || requireSupabaseAdmin();

        const { data: userRow, error: userErr } = await supabase
          .from("users")
          .select("*")
          .eq("id", userId)
          .maybeSingle();

        if (userErr) throw userErr;
        if (!userRow) {
          return res.status(404).json({ error: "User account not found." });
        }

        const [addrRes, ordersRes, entByUserRes, entByIdRes, subsRes, certsRes] = await Promise.all([
          supabase.from("user_addresses").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(20),
          supabase.from("orders").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(25),
          supabase.from("user_entitlements").select("*").eq("user_id", userId),
          supabase.from("user_entitlements").select("*").eq("id", userId).maybeSingle(),
          supabase.from("submissions").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(25),
          supabase.from("certificates").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(25),
        ]);

        const addresses = !addrRes.error && Array.isArray(addrRes.data) ? addrRes.data : [];
        const orders = !ordersRes.error && Array.isArray(ordersRes.data) ? ordersRes.data : [];
        const submissions = !subsRes.error && Array.isArray(subsRes.data) ? subsRes.data : [];
        const certificates = !certsRes.error && Array.isArray(certsRes.data) ? certsRes.data : [];

        // Merge doc-level and row-level entitlements into clean unique list
        const labMap = new Map<string, any>();
        const allEntRows = [
          ...(!entByUserRes.error && Array.isArray(entByUserRes.data) ? entByUserRes.data : []),
          ...(!entByIdRes.error && entByIdRes.data ? [entByIdRes.data] : []),
        ];
        for (const row of allEntRows) {
          const d = row?.data && typeof row.data === "object" ? row.data : {};
          if (d.projects && typeof d.projects === "object") {
            for (const [key, entry] of Object.entries<any>(d.projects)) {
              if (!entry || typeof entry !== "object") continue;
              const slug = String(entry.projectSlug || key).trim();
              if (!slug) continue;
              const isGranted = entry.granted !== false && entry.revoked !== true;
              const dedupeKey = slug.toLowerCase();
              const prev = labMap.get(dedupeKey);
              if (!prev || isGranted) {
                labMap.set(dedupeKey, {
                  projectId: String(entry.projectId || slug),
                  projectSlug: slug,
                  projectTitle: String(entry.projectTitle || slug),
                  granted: isGranted,
                  grantedAt: entry.grantedAt || null,
                  source: entry.source || (entry.sourceOrderId ? `order:${entry.sourceOrderId}` : "manual"),
                  sourceOrderId: entry.sourceOrderId || null,
                });
              }
            }
          }
          const rowStatus = String(row?.status || "active").toLowerCase();
          const rowSlug = String(d.projectSlug || d.linkedProjectSlug || "").trim();
          const rowProjId = String(row?.project_id || d.projectId || rowSlug).trim();
          if (rowSlug || row?.project_id) {
            const key = (rowSlug || rowProjId).toLowerCase();
            const isGranted = rowStatus !== "revoked" && d.revoked !== true && d.granted !== false;
            const prev = labMap.get(key);
            if (!prev || isGranted) {
              labMap.set(key, {
                projectId: rowProjId,
                projectSlug: rowSlug || rowProjId,
                projectTitle: String(d.projectTitle || rowSlug || rowProjId),
                granted: isGranted,
                grantedAt: d.grantedAt || row.updated_at || null,
                source: d.source || (d.sourceOrderId ? `order:${d.sourceOrderId}` : "manual"),
                sourceOrderId: d.sourceOrderId || null,
              });
            }
          }
        }

        const entitlements = Array.from(labMap.values()).filter((e) => e.granted);

        return res.status(200).json({
          ok: true,
          user: formatAdminUserRecord(userRow),
          addresses,
          orders: orders.map((o: any) => ({
            id: o.id,
            orderNumber: o.order_number || o.data?.orderNumber || o.id,
            totalAmount: Number(o.total_amount ?? o.data?.totalAmount ?? 0),
            paymentStatus: o.payment_status || o.data?.paymentStatus || "pending",
            orderStatus: o.order_status || o.data?.orderStatus || "pending",
            createdAt: o.created_at || o.data?.createdAt || null,
            itemCount: Array.isArray(o.data?.items) ? o.data.items.length : 0,
          })),
          entitlements,
          submissions: submissions.map((s: any) => ({
            id: s.id,
            projectSlug: s.project_slug || s.data?.projectSlug || null,
            projectTitle: s.data?.projectTitle || s.project_slug || "Project",
            status: s.status || s.data?.status || "pending",
            createdAt: s.created_at || null,
          })),
          certificates: certificates.map((c: any) => ({
            id: c.id,
            projectTitle: c.data?.projectTitle || c.project_title || "Certificate",
            projectSlug: c.data?.projectSlug || c.project_slug || null,
            issuedAt: c.issued_at || c.data?.issuedAt || c.created_at || null,
            status: c.status || c.data?.status || "issued",
          })),
        });
      } catch (err: any) {
        logDbRouteError("GET /api/admin/users/:userId error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to load user details." });
      }
    }
  );

  app.patch(
    "/api/admin/users/:userId",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const userId = String(req.params.userId || "").trim();
        const actorId = String(req.user?.uid || "").trim();
        if (!userId) {
          return res.status(400).json({ error: "userId is required." });
        }

        const supabase = deps.adminCatalogSupabase || requireSupabaseAdmin();
        const { data: existing, error: fetchErr } = await supabase
          .from("users")
          .select("*")
          .eq("id", userId)
          .maybeSingle();
        if (fetchErr) throw fetchErr;
        if (!existing) {
          return res.status(404).json({ error: "User account not found." });
        }

        const existingData = existing.data && typeof existing.data === "object" ? { ...existing.data } : {};
        const currentRole = normalizeUserRole(existing.role || existingData.role);
        const currentBlocked = existing.is_blocked === true || existingData.isBlocked === true;

        let nextRole = currentRole;
        if (req.body?.role !== undefined) {
          if (!isValidUnifiedRole(req.body.role)) {
            return res.status(400).json({
              error: "Role must be one of: customer, educator, admin.",
            });
          }
          nextRole = req.body.role.trim().toLowerCase() as "customer" | "educator" | "admin";
        }

        const nextBlocked =
          typeof req.body?.isBlocked === "boolean"
            ? req.body.isBlocked
            : typeof req.body?.is_blocked === "boolean"
            ? req.body.is_blocked
            : currentBlocked;

        // Guardrails: never let admin lock out or demote themselves
        if (userId === actorId && nextBlocked) {
          return res.status(400).json({ error: "You cannot block your own admin account." });
        }
        if (userId === actorId && nextRole !== "admin") {
          return res.status(400).json({ error: "You cannot remove admin privileges from your own account." });
        }

        // Guardrail: never demote or block the last remaining active admin
        if (currentRole === "admin" && (nextRole !== "admin" || nextBlocked)) {
          const { data: adminRows } = await supabase
            .from("users")
            .select("id, role, is_blocked, data")
            .eq("role", "admin");
          const activeAdmins = (Array.isArray(adminRows) ? adminRows : []).filter(
            (r: any) => r.is_blocked !== true && r?.data?.isBlocked !== true
          );
          if (activeAdmins.length <= 1 && activeAdmins.some((r: any) => String(r.id) === userId)) {
            return res.status(400).json({
              error: "Cannot demote or block the last remaining active administrator.",
            });
          }
        }

        const nextName =
          req.body?.name !== undefined
            ? String(req.body.name || "").trim().slice(0, 120) || existing.name || "Learner"
            : existing.name || existingData.name || "Learner";

        const nextPhone =
          req.body?.phone !== undefined
            ? normalizeStoredPhone(req.body.phone)
            : normalizeStoredPhone(existing.phone || existingData.phone);

        const nowIso = new Date().toISOString();
        const nextData = {
          ...existingData,
          uid: userId,
          name: nextName,
          ...(nextPhone ? { phone: nextPhone } : { phone: null }),
          role: nextRole,
          isBlocked: nextBlocked,
          updatedAt: nowIso,
        };

        const fullUpdate: Record<string, any> = {
          name: nextName,
          phone: nextPhone,
          role: nextRole,
          is_blocked: nextBlocked,
          data: nextData,
          updated_at: nowIso,
        };

        const updateRes = await supabase.from("users").update(fullUpdate).eq("id", userId);
        if (updateRes.error) {
          if (isMissingColumnError(updateRes.error)) {
            const coreRetry = await supabase
              .from("users")
              .update({
                name: nextName,
                role: nextRole,
                data: nextData,
                updated_at: nowIso,
              })
              .eq("id", userId);
            if (coreRetry.error) throw coreRetry.error;
          } else {
            throw updateRes.error;
          }
        }

        // Mirror safe fields to public.profiles
        const profileRole = nextRole === "customer" ? "student" : nextRole;
        const profUpdate = await supabase
          .from("profiles")
          .update({
            full_name: nextName,
            ...(nextPhone ? { phone: nextPhone } : {}),
            role: profileRole,
            updated_at: nowIso,
          })
          .eq("id", userId);
        if (profUpdate.error && isMissingColumnError(profUpdate.error)) {
          await supabase
            .from("profiles")
            .update({ full_name: nextName, role: profileRole, updated_at: nowIso })
            .eq("id", userId);
        }

        // Sync Supabase Auth ban state (non-fatal)
        if (nextBlocked !== currentBlocked) {
          try {
            await supabase.auth.admin.updateUserById(userId, {
              ban_duration: nextBlocked ? "876000h" : "none",
            });
          } catch {
            // Non-fatal if auth user missing or mock client
          }
        }

        return res.status(200).json({
          ok: true,
          user: formatAdminUserRecord({
            ...existing,
            ...fullUpdate,
          }),
        });
      } catch (err: any) {
        logDbRouteError("PATCH /api/admin/users/:userId error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to update user account." });
      }
    }
  );

  app.delete(
    "/api/admin/users/:userId",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const userId = String(req.params.userId || "").trim();
        const actorId = String(req.user?.uid || "").trim();
        if (!userId) {
          return res.status(400).json({ error: "userId is required." });
        }
        if (userId === actorId) {
          return res.status(400).json({ error: "You cannot delete your own admin account." });
        }

        const supabase = deps.adminCatalogSupabase || requireSupabaseAdmin();
        const { data: existing, error: fetchErr } = await supabase
          .from("users")
          .select("id, role, is_blocked, data")
          .eq("id", userId)
          .maybeSingle();
        if (fetchErr) throw fetchErr;
        if (!existing) {
          return res.status(404).json({ error: "User account not found." });
        }

        const existingRole = normalizeUserRole(existing.role || existing?.data?.role);
        if (existingRole === "admin") {
          const { data: adminRows } = await supabase
            .from("users")
            .select("id, role, is_blocked, data")
            .eq("role", "admin");
          const activeAdmins = (Array.isArray(adminRows) ? adminRows : []).filter(
            (r: any) => r.is_blocked !== true && r?.data?.isBlocked !== true
          );
          if (activeAdmins.length <= 1 && activeAdmins.some((r: any) => String(r.id) === userId)) {
            return res.status(400).json({
              error: "Cannot delete the last remaining active administrator.",
            });
          }
        }

        const { error: delUserErr } = await supabase.from("users").delete().eq("id", userId);
        if (delUserErr) {
          const errCode = String((delUserErr as any)?.code || "");
          const errMsg = String(delUserErr.message || "");
          if (errCode === "23503" || /foreign key|violates.*constraint/i.test(errMsg)) {
            return res.status(409).json({
              error:
                "This user has linked historical records (orders or certificates) and cannot be permanently deleted. Please use Block User instead.",
            });
          }
          throw delUserErr;
        }

        // Remove profile & Supabase Auth user safely
        try {
          await supabase.from("profiles").delete().eq("id", userId);
        } catch {
          // Non-fatal
        }

        try {
          const { error: authDelErr } = await supabase.auth.admin.deleteUser(userId);
          if (authDelErr && !/not found/i.test(String(authDelErr.message || ""))) {
            console.warn("[Admin Delete User] Auth delete warning:", authDelErr.message);
          }
        } catch (authErr: any) {
          console.warn("[Admin Delete User] Auth delete exception:", authErr?.message || authErr);
        }

        return res.status(200).json({
          ok: true,
          deletedUserId: userId,
        });
      } catch (err: any) {
        logDbRouteError("DELETE /api/admin/users/:userId error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to delete user account." });
      }
    }
  );

  app.post(
    "/api/admin/users/:userId/entitlements",
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const userId = String(req.params.userId || "").trim();
        const actorId = String(req.user?.uid || "").trim();
        const action = String(req.body?.action || "").trim().toLowerCase();
        const rawProjectId = String(req.body?.projectId || "").trim();
        const rawProjectSlug = String(req.body?.projectSlug || "").trim();

        if (!userId) {
          return res.status(400).json({ error: "userId is required." });
        }
        if (action !== "grant" && action !== "revoke") {
          return res.status(400).json({ error: "Action must be either 'grant' or 'revoke'." });
        }
        if (!rawProjectId && !rawProjectSlug) {
          return res.status(400).json({ error: "projectId or projectSlug is required." });
        }

        const supabase = deps.adminCatalogSupabase || requireSupabaseAdmin();
        const { data: userRow } = await supabase
          .from("users")
          .select("id")
          .eq("id", userId)
          .maybeSingle();
        if (!userRow) {
          return res.status(404).json({ error: "User account not found." });
        }

        let matchedProject: any = null;
        if (rawProjectId) {
          const { data } = await supabase.from("projects").select("*").eq("id", rawProjectId).maybeSingle();
          if (data) matchedProject = data;
        }
        if (!matchedProject && rawProjectSlug) {
          const { data } = await supabase.from("projects").select("*").eq("slug", rawProjectSlug).maybeSingle();
          if (data) matchedProject = data;
        }

        const projectId = String(matchedProject?.id || rawProjectId || rawProjectSlug).trim();
        const projectSlug = String(matchedProject?.slug || rawProjectSlug || rawProjectId).trim();
        const projectTitle = String(
          matchedProject?.title || req.body?.title || projectSlug || projectId
        ).trim();
        const nowIso = new Date().toISOString();

        // Update user-doc schema (`id = userId`)
        const { data: existingDoc } = await supabase
          .from("user_entitlements")
          .select("*")
          .eq("id", userId)
          .maybeSingle();

        const existingData =
          existingDoc?.data && typeof existingDoc.data === "object" ? { ...existingDoc.data } : {};
        const nextIds = new Set<string>(
          Array.isArray(existingData.projectIds) ? existingData.projectIds.map((v: any) => String(v)) : []
        );
        const nextProjects: Record<string, any> =
          existingData.projects && typeof existingData.projects === "object"
            ? { ...existingData.projects }
            : {};

        if (action === "grant") {
          nextIds.add(projectId);
          nextIds.add(projectSlug);
          const grantEntry = {
            granted: true,
            revoked: false,
            grantedAt: nowIso,
            grantedBy: actorId,
            source: "admin_manual",
            projectId,
            projectSlug,
            projectTitle,
            product_type: "kit",
          };
          nextProjects[projectId] = grantEntry;
          nextProjects[projectSlug] = grantEntry;
        } else {
          nextIds.delete(projectId);
          nextIds.delete(projectSlug);
          const prevEntry = nextProjects[projectSlug] || nextProjects[projectId] || {};
          const revokeEntry = {
            ...prevEntry,
            granted: false,
            revoked: true,
            revokedAt: nowIso,
            revokedBy: actorId,
            projectId,
            projectSlug,
            projectTitle,
          };
          nextProjects[projectId] = revokeEntry;
          nextProjects[projectSlug] = revokeEntry;
        }

        const docPayloadData = {
          ...existingData,
          userId,
          projectIds: Array.from(nextIds),
          projects: nextProjects,
          updatedAt: nowIso,
        };

        const fullDoc = { id: userId, user_id: userId, data: docPayloadData, updated_at: nowIso };
        const docUpsert = await supabase.from("user_entitlements").upsert(fullDoc);
        if (docUpsert.error && isMissingColumnError(docUpsert.error)) {
          await supabase.from("user_entitlements").upsert({
            id: userId,
            data: docPayloadData,
            updated_at: nowIso,
          });
        }

        // Also update row-level entitlement schema (`ent_${userId}_${projectSlug}`)
        const safeRowId = `ent_${userId}_${projectSlug}`.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 120);
        try {
          if (action === "grant") {
            await supabase.from("user_entitlements").upsert({
              id: safeRowId,
              user_id: userId,
              project_id: projectId,
              status: "active",
              data: {
                userId,
                projectId,
                projectSlug,
                linkedProjectSlug: projectSlug,
                projectTitle,
                product_type: "kit",
                source: "admin_manual",
                granted: true,
                revoked: false,
                grantedAt: nowIso,
                grantedBy: actorId,
              },
              updated_at: nowIso,
            });
          } else {
            const revokedPayload = {
              status: "revoked",
              data: {
                userId,
                projectId,
                projectSlug,
                projectTitle,
                granted: false,
                revoked: true,
                revokedAt: nowIso,
                revokedBy: actorId,
              },
              updated_at: nowIso,
            };
            await Promise.all([
              supabase
                .from("user_entitlements")
                .update(revokedPayload)
                .eq("user_id", userId)
                .in("project_id", Array.from(new Set([projectId, projectSlug]))),
              supabase
                .from("user_entitlements")
                .update(revokedPayload)
                .eq("user_id", userId)
                .eq("id", safeRowId),
            ]);
          }
        } catch {
          // Non-fatal on user-doc-only schemas
        }

        return res.status(200).json({
          ok: true,
          action,
          projectId,
          projectSlug,
          projectTitle,
        });
      } catch (err: any) {
        logDbRouteError("POST /api/admin/users/:userId/entitlements error", err);
        const status = err instanceof SupabaseConfigError || err?.status === 503 ? 503 : 500;
        return res.status(status).json({ error: err?.message || "Unable to update lab entitlement." });
      }
    }
  );

  // Multi-Provider Autonomous AI Ops Agent ("CraftoLearn Admin Copilot")
  app.use(
    "/api/admin/ai-agent",
    requireAuth,
    requireAdmin,
    agentRateLimit,
    createAdminAgentRouter({
      supabaseOverride: deps.adminAgentSupabase || deps.adminCatalogSupabase,
      fetchImpl: deps.aiFetchImpl,
      actionSecret: deps.adminAgentActionSecret,
      sendEmailFn: deps.sendEmailFn,
      onInvalidateSeoCache: () => {
        seoCatalogCache = null;
      },
    })
  );

  // Protect ALL /api/admin/* routes with requireAuth + requireAdmin + rate limiting
  app.use("/api/admin", requireAuth, requireAdmin, aiRateLimit);


  let seoCatalogCache: {
    expiresAt: number;
    data: { products: SeoCatalogProduct[]; projects: SeoCatalogProject[] };
  } | null = null;

  const isMissingColumnError = (err: any): boolean => {
    const code = String(err?.code || "");
    const msg = String(err?.message || "");
    return code === "42703" || code === "PGRST204" || /column .* does not exist|Could not find the .* column/i.test(msg);
  };

  const finiteNumberOrUndefined = (val: unknown): number | undefined => {
    if (typeof val === "number") return Number.isFinite(val) ? val : undefined;
    if (typeof val === "string" && val.trim() !== "") {
      const n = Number(val);
      return Number.isFinite(n) ? n : undefined;
    }
    return undefined;
  };

  const resolveCatalogPrice = (colVal: unknown, dataVal: unknown): number | undefined => {
    const col = finiteNumberOrUndefined(colVal);
    if (col !== undefined && col > 0) return col;
    const d = finiteNumberOrUndefined(dataVal);
    if (d !== undefined && d > 0) return d;
    return undefined;
  };

  const resolveCatalogStock = (colVal: unknown, dataVal: unknown): number => {
    const col = finiteNumberOrUndefined(colVal);
    if (col !== undefined) return col;
    const d = finiteNumberOrUndefined(dataVal);
    if (d !== undefined) return d;
    return 1;
  };

  const safeDecodeParam = (raw: string): string => {
    try {
      return decodeURIComponent(raw).trim();
    } catch {
      return "";
    }
  };

  const hasSqlWildcard = (val: string): boolean => /[%_\\]/.test(val);

  const getSeoSupabaseClient = () =>
    deps.seoSupabaseOverride ?? (isSupabaseConfigured() ? getSupabaseAdmin() : null);

  const isSeoSupabaseAvailable = () =>
    Boolean(deps.seoSupabaseOverride || isSupabaseConfigured());

  const fetchPublishedSeoCatalog = async (): Promise<{
    products: SeoCatalogProduct[];
    projects: SeoCatalogProject[];
  }> => {
    if (typeof deps.seoCatalogFetcher === "function") {
      return deps.seoCatalogFetcher();
    }
    if (seoCatalogCache && Date.now() < seoCatalogCache.expiresAt) {
      return seoCatalogCache.data;
    }

    const products: SeoCatalogProduct[] = [];
    const projects: SeoCatalogProject[] = [];
    const seenProductSlugs = new Set<string>();
    const seenProjectSlugs = new Set<string>();

    if (isSeoSupabaseAvailable()) {
      try {
        const supabase = getSeoSupabaseClient();
        if (!supabase) throw new Error("Supabase client unavailable");
        const runProductsQuery = async () => {
          const full = await supabase
            .from("products")
            .select("id, slug, updated_at, name, status, price, stock, data")
            .eq("status", "published")
            .limit(1000);
          if (full.error && isMissingColumnError(full.error)) {
            return supabase
              .from("products")
              .select("id, slug, updated_at, name, data")
              .eq("status", "published")
              .limit(1000);
          }
          return full;
        };
        const runProjectsQuery = async () => {
          const full = await supabase
            .from("projects")
            .select("id, slug, updated_at, title, category, difficulty, status, price, stock, data")
            .eq("status", "published")
            .limit(1000);
          if (full.error && isMissingColumnError(full.error)) {
            return supabase
              .from("projects")
              .select("id, slug, updated_at, title, data")
              .eq("status", "published")
              .limit(1000);
          }
          return full;
        };
        const [prodRes, projRes, feedbackRes] = await Promise.all([
          runProductsQuery(),
          runProjectsQuery(),
          supabase
            .from("feedback")
            .select("id, is_approved, rating, data")
            .eq("is_approved", true)
            .limit(1000),
        ]);
        const approvedFeedbackRows =
          !feedbackRes.error && Array.isArray(feedbackRes.data) ? feedbackRes.data : [];

        if (!prodRes.error && Array.isArray(prodRes.data)) {
          for (const row of prodRes.data) {
            const d = (row as any)?.data || {};
            const rawSlug = normalizeSlugValue((row as any)?.slug || d.slug);
            if (!rawSlug) continue;
            const slug = resolveCanonicalSlug("product", rawSlug);
            const slugKey = slug.toLowerCase();
            if (seenProductSlugs.has(slugKey)) continue;
            seenProductSlugs.add(slugKey);
            const image =
              d.thumbnail ||
              (Array.isArray(d.images) && d.images[0]) ||
              null;
            const rawPrice = resolveCatalogPrice((row as any)?.price, d.price);
            const rawCompare =
              typeof d.compareAtPrice === "number" ? d.compareAtPrice : Number(d.compareAtPrice);
            const rawStock = resolveCatalogStock((row as any)?.stock, d.stock);
            const resolvedType = String((row as any)?.product_type || d.productType || d.product_type || "").trim().toLowerCase();
            const isPart = resolvedType === "part";
            // Strictly compute review stats from real approved public.feedback rows — ignore stale product JSONB ratings
            const realReviewStats = computeApprovedProductReviewStats(approvedFeedbackRows, {
              id: String((row as any)?.id || ""),
              slug: String((row as any)?.slug || ""),
              name: String((row as any)?.name || d.name || ""),
              projectId: d.projectId || null,
            });
            const reviewCount = realReviewStats?.reviewCount;
            const averageRating = realReviewStats?.averageRating;
            const faqs = Array.isArray(d.faqs)
              ? d.faqs
                  .filter((f: any) => f?.question && f?.answer)
                  .map((f: any) => ({ question: String(f.question), answer: String(f.answer) }))
              : undefined;
            const rawBox = Array.isArray(d.boxContents)
              ? d.boxContents
              : Array.isArray(d.whatsInTheBox)
                ? d.whatsInTheBox
                : Array.isArray(d.kitContents)
                  ? d.kitContents
                  : [];
            const boxContents = rawBox
              .map((entry: any) =>
                typeof entry === "string"
                  ? entry.trim()
                  : entry?.name
                    ? `${entry.name}${entry.quantity ? ` (${entry.quantity})` : ""}`.trim()
                    : ""
              )
              .filter(Boolean);
            const rawSpecs = Array.isArray(d.specs)
              ? d.specs
              : Array.isArray(d.specifications)
                ? d.specifications
                : d.specifications && typeof d.specifications === "object"
                  ? Object.entries(d.specifications).map(([label, value]) => ({ label, value }))
                  : [];
            const specs = rawSpecs
              .map((s: any) => {
                if (!s) return null;
                const label = String(s.label ?? s.key ?? s.name ?? "").trim();
                const value = String(s.value ?? "").trim();
                return label && value ? { label, value } : null;
              })
              .filter(Boolean) as Array<{ label: string; value: string }>;
            const idealFor = String(d.idealFor || d.targetAudience || "").trim() || undefined;
            const videoUrl =
              String(d.demoVideoUrl || d.videoUrl || d.youtubeUrl || "").trim() || undefined;
            const videoUploadDate =
              String(d.videoUploadDate || (row as any)?.updated_at || "").trim() || undefined;
            const gtin = String(d.gtin || "").trim() || undefined;
            const mpn = String(d.mpn || "").trim() || undefined;

            products.push({
              id: String((row as any)?.id || slug),
              slug,
              name: String((row as any)?.name || d.name || slug),
              description: String(d.description || ""),
              shortDescription: String(d.shortDescription || ""),
              category: String(d.categoryName || d.category || ""),
              productType: isPart ? "part" : "kit",
              price: rawPrice,
              compareAtPrice: Number.isFinite(rawCompare) ? rawCompare : undefined,
              stock: rawStock,
              image,
              sku: String(d.sku || (row as any)?.id || slug),
              updatedAt: (row as any)?.updated_at || null,
              projectId: d.projectId || null,
              reviewCount,
              averageRating,
              faqs,
              boxContents: boxContents.length > 0 ? boxContents : undefined,
              specs: specs.length > 0 ? specs : undefined,
              idealFor,
              videoUrl,
              videoUploadDate,
              gtin,
              mpn,
            });
          }
        }

        if (!projRes.error && Array.isArray(projRes.data)) {
          for (const row of projRes.data) {
            const d = (row as any)?.data || {};
            const rawSlug = normalizeSlugValue((row as any)?.slug || d.slug || d.linkedProjectSlug);
            if (!rawSlug) continue;
            const slug = resolveCanonicalSlug("project", rawSlug);
            const slugKey = slug.toLowerCase();
            if (seenProjectSlugs.has(slugKey)) continue;
            seenProjectSlugs.add(slugKey);
            const image = d.coverImage || d.thumbnail || null;
            const rawPrice = resolveCatalogPrice((row as any)?.price, d.price);
            const rawStock = resolveCatalogStock((row as any)?.stock, d.stock);
            const rawComponents = Array.isArray(d.components)
              ? d.components
              : Array.isArray(d.bom)
                ? d.bom
                : Array.isArray(d.kitContents)
                  ? d.kitContents
                  : [];
            const components = rawComponents
              .map((c: any) =>
                typeof c === "string"
                  ? { name: c }
                  : c?.name
                    ? { name: String(c.name), quantity: c.quantity ?? c.qty }
                    : null
              )
              .filter(Boolean) as Array<{ name: string; quantity?: string | number }>;
            const faqs = Array.isArray(d.faqs)
              ? d.faqs
                  .filter((f: any) => f?.question && f?.answer)
                  .map((f: any) => ({ question: String(f.question), answer: String(f.answer) }))
              : undefined;

            projects.push({
              id: String((row as any)?.id || slug),
              slug,
              title: String((row as any)?.title || d.title || slug),
              description: String(d.description || ""),
              shortDescription: String(d.shortDescription || ""),
              category: String((row as any)?.category || d.category || ""),
              difficulty: (row as any)?.difficulty
                ? String((row as any).difficulty)
                : d.difficulty
                  ? String(d.difficulty)
                  : undefined,
              estimatedTime: d.estimatedTime ? String(d.estimatedTime) : undefined,
              image,
              price: rawPrice,
              stock: rawStock,
              updatedAt: (row as any)?.updated_at || null,
              components,
              faqs,
              learningObjectives: Array.isArray(d.learningObjectives)
                ? d.learningObjectives.map((x: any) => String(x)).filter(Boolean)
                : undefined,
            });
          }
        }
      } catch (err) {
        console.warn("SEO catalog Supabase lookup skipped:", (err as Error)?.message || err);
      }
    }

    const result = { products, projects };
    if (products.length > 0 || projects.length > 0) {
      seoCatalogCache = { expiresAt: Date.now() + 5 * 60 * 1000, data: result };
    }
    return result;
  };

  const computeActiveSeoCategoryPaths = (products: SeoCatalogProduct[]): Set<string> => {
    const active = new Set<string>();
    for (const cat of ALL_SEO_CATEGORIES) {
      const hasMatch = products.some((p) => {
        const pType = p.productType === "part" ? "part" : "kit";
        if (pType !== cat.type) return false;
        return matchesPrimarySeoCategory(
          {
            slug: p.slug,
            id: p.id,
            name: p.name,
            category: p.category,
            productType: pType,
          },
          cat,
          pType
        );
      });
      if (hasMatch) active.add(cat.path);
    }
    return active;
  };

  app.get("/api/feeds/google-merchant.xml", async (_req, res) => {
    const { products } = await fetchPublishedSeoCatalog();
    const xml = buildGoogleMerchantXml(products);
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).send(xml);
  });

  app.get("/api/feeds/openai-products.json", async (_req, res) => {
    const { products } = await fetchPublishedSeoCatalog();
    const items = buildOpenAiProductsJson(products);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).json(items);
  });

  app.get("/.well-known/assetlinks.json", (_req, res) => {
    const assetLinks = buildAndroidAssetLinksJson();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    if (!assetLinks) {
      res.setHeader("Cache-Control", "no-store");
      res.status(404).json({ error: "ANDROID_CERT_SHA256 is not configured." });
      return;
    }
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).json(assetLinks);
  });

  app.get("/sitemap.xml", async (_req, res) => {
    const baseUrl = getCanonicalSiteUrl();
    const { products: rawProducts, projects: rawProjects } = await fetchPublishedSeoCatalog();
    const activeCategoryPaths = computeActiveSeoCategoryPaths(rawProducts);
    const products: SitemapRecord[] = rawProducts.map((p) => ({
      slug: resolveCanonicalSlug("product", p.slug),
      updatedAt: p.updatedAt,
      title: p.name,
      image: p.image,
    }));
    const projects: SitemapRecord[] = rawProjects.map((p) => ({
      slug: resolveCanonicalSlug("project", p.slug),
      updatedAt: p.updatedAt,
      title: p.title,
      image: p.image,
    }));

    const xml = buildSitemapXml({
      baseUrl,
      products,
      projects,
      guides: projects,
      activeCategoryPaths,
      hasGuides: true,
    });
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).send(xml);
  });

  app.get("/robots.txt", (_req, res) => {
    const robots = buildRobotsTxt(getCanonicalSiteUrl());
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).send(robots);
  });

  app.get("/llms.txt", async (_req, res) => {
    const { products, projects } = await fetchPublishedSeoCatalog();
    const activeCategoryPaths = computeActiveSeoCategoryPaths(products);
    const content = buildDynamicLlmsTxt({ products, projects, activeCategoryPaths });
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).send(content);
  });

  // Optional IndexNow ownership verification file when INDEXNOW_KEY is configured
  app.get("/:indexNowFile([a-zA-Z0-9-]{8,128}\\.txt)", (req, res, next) => {
    const configuredKey = getIndexNowKey();
    if (!configuredKey) return next();
    const requested = String(req.params.indexNowFile || "");
    if (requested !== `${configuredKey}.txt`) return next();
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=86400");
    return res.status(200).send(configuredKey);
  });

  app.get("/api/health", (_req, res) => {
    const supabaseHealth = getSupabaseHealthInfo();
    const upiHealth = getUpiHealthInfo();
    res.status(200).json({
      status: "ok",
      database: "supabase",
      databaseConfigured: supabaseHealth.databaseConfigured,
      keyMode: supabaseHealth.keyMode,
      hasUrl: supabaseHealth.hasUrl,
      hasSecretKey: supabaseHealth.hasSecretKey,
      hasPublishableKey: supabaseHealth.hasPublishableKey,
      missingEnvVars: supabaseHealth.missingEnvVars,
      upiConfigured: upiHealth.upiConfigured,
      upiConfigIssue: upiHealth.upiConfigIssue,
      vercel: Boolean(process.env.VERCEL),
    });
  });

  const handleCrawlerHtmlRequest = async (req: express.Request, res: express.Response) => {
    const rawHtml = loadDistIndexHtmlTemplate(deps.htmlTemplate);
    try {
      const cleanPath = (req.path || "/").replace(/\/+$/, "") || "/";
      const baseUrl = CANONICAL_SITE_URL;

      if (isNoIndexPath(cleanPath)) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "private, no-store");
        res.status(200).send(
          injectRouteMetaIntoHtml(rawHtml, {
            title: "CraftoLearn",
            description: "CraftoLearn account, cart, and order management.",
            canonicalUrl: `${baseUrl}${cleanPath}`,
            noindex: true,
          })
        );
        return;
      }

      const seoCatMatch = cleanPath.match(/^\/(kits|parts)\/([^/]+)$/);
      if (seoCatMatch) {
        const type = seoCatMatch[1] === "kits" ? "kit" : "part";
        const category = getSeoCategoryBySlug(type, decodeURIComponent(seoCatMatch[2]));
        if (!category) {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.status(404).send(
            injectRouteMetaIntoHtml(rawHtml, {
              title: "Category Not Found | CraftoLearn",
              description: "The requested hardware category does not exist.",
              canonicalUrl: `${baseUrl}${cleanPath}`,
              noindex: true,
              robotsContent: "noindex, nofollow",
            })
          );
          return;
        }
        const { products } = await fetchPublishedSeoCatalog();
        const activeCats = computeActiveSeoCategoryPaths(products);
        const matching = products
          .filter((p) => (p.productType === "part" ? "part" : "kit") === type)
          .filter((p) =>
            matchesPrimarySeoCategory(
              {
                slug: p.slug,
                id: p.id,
                name: p.name,
                category: p.category,
                productType: type,
              },
              category,
              type
            )
          );
        const isEmptyCategory = matching.length === 0;
        const catGuides = getRelevantComparisonGuidesForCategory(category.path);
        const siblingLinks = [
          { label: type === "kit" ? "All Project Kits" : "All Spare Parts", href: type === "kit" ? "/kits" : "/parts" },
          ...(type === "kit" ? KIT_SEO_CATEGORIES : PART_SEO_CATEGORIES)
            .filter((c) => activeCats.has(c.path))
            .map((c) => ({ label: c.label, href: c.path })),
          ...catGuides.slice(0, 2).map((g) => ({ label: g.h1, href: g.path })),
        ];

        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
        res.status(200).send(
          injectRouteMetaIntoHtml(rawHtml, {
            title: category.title,
            description: category.metaDescription,
            keywords: category.keywords,
            canonicalUrl: `${baseUrl}${category.path}`,
            robotsContent: isEmptyCategory ? "noindex, follow" : undefined,
            structuredData: buildServerCategoryStructuredData(category, matching),
            rootFallbackHtml: buildRootFallbackHtml({
              h1: category.h1,
              summary: isEmptyCategory
                ? `${category.metaDescription} New hardware in this category is being stocked — browse all available ${type === "kit" ? "project kits" : "spare parts"} in the meantime.`
                : `${category.metaDescription} ${category.bottomGuideParagraphs[0]}`,
              links: siblingLinks,
              itemsHeading: type === "kit" ? "Available Project Kits" : "Available Spare Parts",
              items: matching.slice(0, 60).map((item) => ({
                title: item.name,
                href: `/product/${encodeURIComponent(item.slug)}`,
                subtitle: item.price ? `₹${item.price}` : undefined,
              })),
              faqs: category.faqs,
            }),
          })
        );
        return;
      }

      const guideDetailMatch = cleanPath.match(/^\/guides\/([^/]+)$/);
      if (guideDetailMatch) {
        const slug = decodeURIComponent(guideDetailMatch[1]);
        const canonicalUrl = `${baseUrl}/guides/${encodeURIComponent(slug)}`;
        const comparisonGuide = getComparisonGuideBySlug(slug);
        if (comparisonGuide) {
          const { products } = await fetchPublishedSeoCatalog();
          const activeCats = computeActiveSeoCategoryPaths(products);
          const liveMatches = matchInStockGuideProducts(products, comparisonGuide, 8);
          const activeCategoryLinks = comparisonGuide.relatedCategoryPaths
            .filter((p) => activeCats.has(p))
            .map((p) => ALL_SEO_CATEGORIES.find((c) => c.path === p))
            .filter((c): c is NonNullable<typeof c> => Boolean(c))
            .map((c) => ({ label: c.label, href: c.path }));
          if (activeCategoryLinks.length === 0) {
            activeCategoryLinks.push(
              { label: "Complete Project Kits", href: "/kits" },
              { label: "Spare Parts & Sensors", href: "/parts" }
            );
          }

          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
          res.status(200).send(
            injectRouteMetaIntoHtml(rawHtml, {
              title: comparisonGuide.title,
              description: comparisonGuide.metaDescription,
              keywords: comparisonGuide.keywords,
              canonicalUrl: `${baseUrl}${comparisonGuide.path}`,
              ogType: "article",
              structuredData: buildServerComparisonGuideStructuredData(comparisonGuide),
              rootFallbackHtml: buildComparisonGuideFallbackHtml(
                comparisonGuide,
                liveMatches,
                activeCategoryLinks
              ),
            })
          );
          return;
        }
        const { projects } = await fetchPublishedSeoCatalog();
        const found = projects.find(
          (p) => p.slug === slug || doesRowMatchSlug("project", p as any, slug)
        );
        if (!found) {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.status(404).send(
            injectRouteMetaIntoHtml(rawHtml, {
              title: "Guide Not Found | CraftoLearn",
              description: "The requested DIY electronics build guide was not found.",
              canonicalUrl,
              noindex: true,
              robotsContent: "noindex, nofollow",
            })
          );
          return;
        }
        const canonicalGuideSlug = resolveCanonicalSlug("project", found.slug || slug);
        if (canonicalGuideSlug && canonicalGuideSlug !== slug) {
          res.redirect(301, `/guides/${encodeURIComponent(canonicalGuideSlug)}`);
          return;
        }
        const canonicalGuideUrl = `${baseUrl}/guides/${encodeURIComponent(canonicalGuideSlug || slug)}`;
        const rawDesc = String(found.shortDescription || found.description || found.title)
          .replace(/\s+/g, " ")
          .trim();
        const desc = rawDesc.slice(0, 160);
        const fullImg = found.image
          ? /^https?:\/\//i.test(found.image)
            ? found.image
            : `${baseUrl}${found.image.startsWith("/") ? found.image : `/${found.image}`}`
          : undefined;
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
        res.status(200).send(
          injectRouteMetaIntoHtml(rawHtml, {
            title: `${found.title} — Wiring & Build Guide | CraftoLearn`,
            description: desc,
            keywords: `CraftoLearn, ${found.title}, Arduino project guide India, DIY electronics wiring, BOM`,
            canonicalUrl: canonicalGuideUrl,
            ogImage: fullImg,
            ogType: "article",
            structuredData: buildServerGuideStructuredData(found),
            rootFallbackHtml: buildRootFallbackHtml({
              h1: `${found.title} — Build Guide & BOM`,
              summary: rawDesc,
              links: [
                { label: "All Build Guides", href: "/guides" },
                { label: "Browse Complete Project Kits", href: "/kits" },
                { label: "Buy Individual Spare Parts", href: "/parts" },
              ],
              itemsHeading: "Bill of Materials",
              items: (found.components || []).slice(0, 20).map((c) => ({
                title: c.name,
                href: `/parts?q=${encodeURIComponent(c.name)}`,
                subtitle: c.quantity ? `Qty: ${c.quantity}` : undefined,
              })),
              faqs: found.faqs,
            }),
          })
        );
        return;
      }

      const staticPreset = STATIC_PAGE_META_MAP[cleanPath];
      if (staticPreset) {
        const canonicalUrl = cleanPath === "/" ? `${baseUrl}/` : `${baseUrl}${cleanPath}`;
        let itemList: Array<{ name: string; slug: string; price?: number; image?: string | null }> | undefined;
        let pageFaqs: Array<{ question: string; answer: string }> | undefined;
        let fallbackLinks: Array<{ label: string; href: string }> = [];
        let robotsContent: string | undefined;
        let itemsHeading: string | undefined;
        let productCards: FallbackProductCard[] | undefined;
        let productCardsHeading: string | undefined;
        const sortKitsFirst = (list: SeoCatalogProduct[]) =>
          [...list].sort((a, b) => {
            const aKit = a.productType === "part" ? 1 : 0;
            const bKit = b.productType === "part" ? 1 : 0;
            return aKit - bKit;
          });

        if (cleanPath === "/") {
          const { products } = await fetchPublishedSeoCatalog();
          const activeCats = computeActiveSeoCategoryPaths(products);
          const orderedProducts = sortKitsFirst(products);
          if (orderedProducts.length > 0) {
            itemList = orderedProducts.slice(0, 60).map((p) => ({
              name: p.name,
              slug: p.slug,
              price: p.price,
              image: p.image,
            }));
            productCardsHeading = "Featured Project Kits & Spare Parts";
            productCards = orderedProducts.slice(0, 24).map((p) => {
              const isPart = p.productType === "part";
              return {
                name: p.name,
                href: `/product/${encodeURIComponent(p.slug)}`,
                price: p.price,
                categoryLabel: isPart ? "Spare Part" : "Project Kit",
                inStock: typeof p.stock === "number" ? p.stock > 0 : undefined,
                ctaLabel: isPart ? "View Part" : "View Kit",
                image: p.image,
              };
            });
          }
          fallbackLinks = [
            { label: "Complete Project Kits", href: "/kits" },
            { label: "Spare Parts & Sensors", href: "/parts" },
            { label: "All Hardware Catalog", href: "/shop" },
            { label: "Buying & Build Guides", href: "/guides" },
            ...SEO_COMPARISON_GUIDES.map((g) => ({ label: g.h1, href: g.path })),
            ...ALL_SEO_CATEGORIES.filter((c) => activeCats.has(c.path)).map((c) => ({
              label: c.label,
              href: c.path,
            })),
          ];
        } else if (cleanPath === "/faq") {
          fallbackLinks = [
            { label: "Complete Project Kits", href: "/kits" },
            { label: "Spare Parts & Sensors", href: "/parts" },
            { label: "Shipping Policy", href: "/shipping" },
            { label: "Returns Policy", href: "/returns" },
          ];
          if (isSupabaseConfigured()) {
            try {
              const { data: faqRows } = await getSupabaseAdmin()
                .from("faqs")
                .select("data")
                .limit(25);
              if (Array.isArray(faqRows) && faqRows.length > 0) {
                pageFaqs = faqRows
                  .map((r: any) => ({
                    question: String(r?.data?.question || "").trim(),
                    answer: String(r?.data?.answer || "").trim(),
                  }))
                  .filter((f) => f.question && f.answer);
              }
            } catch {
              // Fall back to curated server FAQs
            }
          }
          if (!pageFaqs || pageFaqs.length === 0) {
            const { DEFAULT_SERVER_FAQS } = await import("./server/lib/seoHtml.js");
            pageFaqs = [...DEFAULT_SERVER_FAQS];
          }
        } else if (cleanPath === "/feedback") {
          robotsContent = "noindex, follow";
          fallbackLinks = [
            { label: "Complete Project Kits", href: "/kits" },
            { label: "Spare Parts & Boards", href: "/parts" },
            { label: "Frequently Asked Questions", href: "/faq" },
          ];
        } else if (cleanPath === "/kits" || cleanPath === "/parts" || cleanPath === "/shop" || cleanPath === "/guides") {
          if (cleanPath !== "/guides") {
            const hasSearchOrFilter = ["q", "category", "price", "inStock", "saved", "sort"].some(
              (k) => String(req.query?.[k] ?? "").trim().length > 0
            );
            if (hasSearchOrFilter) {
              robotsContent = "noindex, follow";
            }
          }
          const { products, projects } = await fetchPublishedSeoCatalog();
          const activeCats = computeActiveSeoCategoryPaths(products);
          if (cleanPath === "/guides") {
            // Always indexable because the 4 original comparison & buying guides always exist
            itemList = [
              ...SEO_COMPARISON_GUIDES.map((g) => ({
                name: g.h1,
                slug: g.slug,
              })),
              ...projects.slice(0, 60).map((g) => ({
                name: g.title,
                slug: g.slug,
                image: g.image,
              })),
            ];
            itemsHeading = "Buying, Comparison & Build Guides";
            fallbackLinks = [
              { label: "Complete Project Kits", href: "/kits" },
              { label: "Spare Parts & Sensors", href: "/parts" },
              ...SEO_COMPARISON_GUIDES.map((g) => ({ label: g.h1, href: g.path })),
            ];
          } else {
            const filtered =
              cleanPath === "/shop"
                ? sortKitsFirst(products)
                : products.filter((p) => (p.productType === "part" ? "/parts" : "/kits") === cleanPath);
            itemList = (cleanPath === "/shop" ? filtered : filtered.slice(0, 60)).map((p) => ({
              name: p.name,
              slug: p.slug,
              price: p.price,
              image: p.image,
            }));
            itemsHeading =
              cleanPath === "/kits"
                ? "Complete Project Kits"
                : cleanPath === "/parts"
                  ? "Spare Parts & Components"
                  : "All Project Kits & Spare Parts";
            const relevantCats =
              cleanPath === "/kits"
                ? KIT_SEO_CATEGORIES
                : cleanPath === "/parts"
                  ? PART_SEO_CATEGORIES
                  : ALL_SEO_CATEGORIES;
            fallbackLinks = [
              { label: "Complete Project Kits", href: "/kits" },
              { label: "Spare Parts & Sensors", href: "/parts" },
              ...relevantCats
                .filter((c) => activeCats.has(c.path))
                .map((c) => ({ label: c.label, href: c.path })),
            ];
          }
        } else {
          const { products } = await fetchPublishedSeoCatalog();
          const activeCats = computeActiveSeoCategoryPaths(products);
          fallbackLinks = [
            { label: "Complete Project Kits", href: "/kits" },
            { label: "Spare Parts & Sensors", href: "/parts" },
            ...ALL_SEO_CATEGORIES.filter((c) => activeCats.has(c.path)).map((c) => ({
              label: c.label,
              href: c.path,
            })),
          ];
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
        res.status(200).send(
          injectRouteMetaIntoHtml(rawHtml, {
            title: staticPreset.title,
            description: staticPreset.description,
            keywords: staticPreset.keywords,
            canonicalUrl,
            robotsContent,
            structuredData: buildStaticPageStructuredData(cleanPath, itemList, pageFaqs),
            rootFallbackHtml: buildRootFallbackHtml({
              h1: staticPreset.h1 || staticPreset.title,
              summary: staticPreset.description,
              links: fallbackLinks,
              sections: buildStaticPolicyFallbackSections(cleanPath),
              productCards,
              productCardsHeading,
              itemsHeading,
              items: productCards
                ? undefined
                : itemList?.map((it) => ({
                    title: it.name,
                    href: `${cleanPath === "/guides" ? "/guides" : "/product"}/${encodeURIComponent(it.slug)}`,
                    subtitle: it.price ? `₹${it.price}` : undefined,
                  })),
              faqs: pageFaqs,
            }),
          })
        );
        return;
      }

      const prodMatch = cleanPath.match(/^\/(?:product|products)\/([^/]+)$/);
      if (prodMatch) {
        const slug = safeDecodeParam(prodMatch[1]);
        const canonicalRequestedSlug = resolveCanonicalSlug("product", slug);
        const fallbackCanonicalUrl = `${baseUrl}/product/${encodeURIComponent(canonicalRequestedSlug || slug || prodMatch[1])}`;
        const sendProductNotFound = () => {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.status(404).send(
            injectRouteMetaIntoHtml(rawHtml, {
              title: "Product Not Found | CraftoLearn",
              description: "The requested hardware kit or spare part was not found.",
              canonicalUrl: fallbackCanonicalUrl,
              noindex: true,
              robotsContent: "noindex, nofollow",
            })
          );
        };
        const sendProductUnavailable = () => {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("Retry-After", "300");
          res.status(503).send(
            injectRouteMetaIntoHtml(rawHtml, {
              title: "CraftoLearn — Loading Product",
              description: "This CraftoLearn product page is temporarily unavailable. Please retry shortly.",
              canonicalUrl: fallbackCanonicalUrl,
              noindex: false,
              robotsContent: "index, follow",
            })
          );
        };

        if (!slug) {
          sendProductNotFound();
          return;
        }

        if (typeof deps.seoCatalogFetcher === "function") {
          const { products } = await deps.seoCatalogFetcher();
          const p =
            products.find((item) => item.slug === slug || item.id === slug) ||
            products.find((item) => doesRowMatchSlug("product", item as any, slug));
          if (p) {
            const rawResolved = normalizeSlugValue(p.slug);
            const canonicalSlug = resolveCanonicalSlug("product", rawResolved || slug);
            if (canonicalSlug && canonicalSlug !== slug && !isUuidString(canonicalSlug)) {
              return res.redirect(301, `/product/${encodeURIComponent(canonicalSlug)}`);
            }
            const resolvedSlug = canonicalSlug || slug;
            const canonicalUrl = `${baseUrl}/product/${encodeURIComponent(resolvedSlug)}`;
            const rawDesc = String(p.shortDescription || p.description || p.name).replace(/\s+/g, " ").trim();
            const desc = rawDesc.slice(0, 160);
            const isPart = p.productType === "part";
            const priceLabel = p.price && p.price > 0 ? ` — ₹${p.price.toLocaleString("en-IN")}` : "";
            const fullImg = p.image
              ? /^https?:\/\//i.test(p.image)
                ? p.image
                : `${baseUrl}${p.image.startsWith("/") ? p.image : `/${p.image}`}`
              : undefined;
            const reviewStats =
              p.reviewCount && p.reviewCount > 0 && p.averageRating && p.averageRating > 0
                ? { reviewCount: p.reviewCount, averageRating: p.averageRating }
                : undefined;
            const currentPrimaryCat = getPrimarySeoCategory(
              { slug: resolvedSlug, id: p.id, name: p.name, category: p.category, productType: isPart ? "part" : "kit" },
              isPart ? "part" : "kit"
            )?.slug;
            const relatedItems = products
              .map((r) => ({ ...r, slug: resolveCanonicalSlug("product", r.slug) }))
              .filter((r) => r.slug && r.slug !== resolvedSlug)
              .sort((a, b) => {
                const scoreRel = (cand: SeoCatalogProduct) => {
                  const candPart = cand.productType === "part";
                  let s = 0;
                  if (!isPart) {
                    if (!candPart) s += 40;
                  } else {
                    const candCat = getPrimarySeoCategory(
                      { slug: cand.slug, id: cand.id, name: cand.name, category: cand.category, productType: candPart ? "part" : "kit" },
                      candPart ? "part" : "kit"
                    )?.slug;
                    if (currentPrimaryCat && candCat === currentPrimaryCat) s += 30;
                    if (candPart) s += 6;
                  }
                  if ((cand.stock ?? 0) > 0) s += 3;
                  return s;
                };
                return scoreRel(b) - scoreRel(a);
              })
              .slice(0, 4);
            const depthFallback = getProductDepth({
              slug: resolvedSlug,
              name: p.name,
              categoryName: p.category,
              shortDescription: p.shortDescription,
              description: p.description,
              productType: isPart ? "part" : "kit",
            });
            const ssrSpecs =
              Array.isArray(p.specs) && p.specs.length > 0
                ? p.specs
                : depthFallback.specs;
            const ssrBoxContents =
              Array.isArray(p.boxContents) && p.boxContents.length > 0
                ? p.boxContents
                : depthFallback.boxContents;
            const ssrFaqs =
              Array.isArray(p.faqs) && p.faqs.length > 0
                ? p.faqs
                : depthFallback.faqs.length > 0
                  ? [...depthFallback.faqs]
                  : undefined;

            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
            res.status(200).send(
              injectRouteMetaIntoHtml(rawHtml, {
                title: `${p.name}${priceLabel} | CraftoLearn`,
                description: desc,
                canonicalUrl,
                ogImage: fullImg,
                ogType: "product",
                priceAmount: p.price,
                priceCurrency: "INR",
                structuredData: buildServerProductStructuredData({
                  name: p.name,
                  description: rawDesc,
                  canonicalUrl,
                  categoryLabel: isPart ? "Spare Parts" : "Project Kits",
                  categoryPath: isPart ? "/parts" : "/kits",
                  sku: p.sku || p.id || resolvedSlug,
                  mpn: p.mpn,
                  gtin: p.gtin,
                  image: fullImg,
                  price: p.price,
                  inStock: (p.stock ?? 1) > 0,
                  isLearningKit: !isPart && Boolean(p.projectId),
                  videoUrl: p.videoUrl,
                  videoUploadDate: p.videoUploadDate || p.updatedAt || undefined,
                  reviewStats,
                  faqs: p.faqs,
                }),
                rootFallbackHtml: buildRootFallbackHtml({
                  h1: p.name,
                  summary: rawDesc,
                    

                  imageUrl: fullImg,
                  imageAlt: p.name,
                  priceText: p.price && p.price > 0 ? `₹${p.price.toLocaleString("en-IN")}` : undefined,
                  availabilityText: (p.stock ?? 1) > 0 ? "In Stock" : "Out of Stock",
                  boxContents: ssrBoxContents,
                  specs: ssrSpecs,
                  idealFor: p.idealFor,
                  links: [
                    { label: isPart ? "All Spare Parts" : "All Project Kits", href: isPart ? "/parts" : "/kits" },
                    { label: "All Hardware Catalog", href: "/shop" },
                    ...getRelevantComparisonGuidesForProduct(
                      {
                        slug: resolvedSlug,
                        name: p.name,
                        category: p.category,
                        shortDescription: p.shortDescription,
                        description: p.description,
                      },
                      isPart ? "/parts" : "/kits",
                      2
                    ).map((g) => ({ label: g.h1, href: g.path })),
                  ],
                  itemsHeading: isPart ? "Related Spare Parts" : "Related Project Kits",
                  items: relatedItems.map((r) => ({
                    title: r.name,
                    href: `/product/${encodeURIComponent(r.slug)}`,
                    subtitle: r.price ? `₹${Number(r.price).toLocaleString("en-IN")}` : undefined,
                  })),
                  faqs: ssrFaqs,
                }),
                ssrEntityPayload: {
                  kind: "product",
                  requestedSlug: slug,
                  canonicalSlug: resolvedSlug,
                  entity: {
                    id: String(p.id || resolvedSlug),
                    name: p.name,
                    slug: resolvedSlug,
                    shortDescription: p.shortDescription || rawDesc,
                    description: p.description || rawDesc,
                    price: typeof p.price === "number" && Number.isFinite(p.price) ? p.price : 0,
                    compareAtPrice:
                      typeof p.compareAtPrice === "number" && Number.isFinite(p.compareAtPrice)
                        ? p.compareAtPrice
                        : undefined,
                    stock:
                      typeof p.stock === "number" && Number.isFinite(p.stock)
                        ? Math.max(0, Math.floor(p.stock))
                        : 1,
                    currency: "₹",
                    thumbnail: fullImg || p.image || "",
                    images: (fullImg ? [fullImg] : p.image ? [p.image] : []).filter(
                      (u): u is string => typeof u === "string" && u.trim().length > 0
                    ),
                    categoryName: p.category || (isPart ? "Spare Parts" : "Project Kits"),
                    sku: p.sku || p.id || resolvedSlug,
                    status: "published",
                    productType: isPart ? "part" : "kit",
                    product_type: isPart ? "part" : "kit",
                    conceptImage: Boolean((p as any).conceptImage ?? (p as any).concept_image),
                    projectId: p.projectId || undefined,
                    specs: Array.isArray(p.specs)
                      ? p.specs
                          .map((s: any) =>
                            typeof s === "string"
                              ? s.trim()
                              : s && typeof s === "object" && s.label && s.value
                                ? `${String(s.label).trim()}: ${String(s.value).trim()}`
                                : s && typeof s === "object" && s.value
                                  ? String(s.value).trim()
                                  : ""
                          )
                          .filter(Boolean)
                      : [],
                    includedItems: Array.isArray(p.boxContents)
                      ? p.boxContents
                          .map((item: any) =>
                            typeof item === "string"
                              ? item.trim()
                              : item && typeof item === "object" && item.name
                                ? `${String(item.name).trim()}${item.quantity ? ` (${item.quantity})` : ""}`
                                : ""
                          )
                          .filter(Boolean)
                      : [],
                    boxContents: Array.isArray(p.boxContents)
                      ? p.boxContents
                          .map((item: any) =>
                            typeof item === "string"
                              ? item.trim()
                              : item && typeof item === "object" && item.name
                                ? `${String(item.name).trim()}${item.quantity ? ` (${item.quantity})` : ""}`
                                : ""
                          )
                          .filter(Boolean)
                      : [],
                    learningOutcomes: [],
                    faqs: Array.isArray(p.faqs) ? p.faqs : [],
                    idealFor: p.idealFor,
                    updatedAt: p.updatedAt || undefined,
                  },
                },
              })
            );
            return;
          }
          sendProductNotFound();
          return;
        }

        if (isSeoSupabaseAvailable()) {
          const supabase = getSeoSupabaseClient();
          if (!supabase) {
            sendProductUnavailable();
            return;
          }
          // Omit optional product_type from initial select (not in base supabase/schema.sql)
          const selectFull = "id, name, slug, status, price, stock, updated_at, data";
          const selectMin = "id, name, slug, status, updated_at, data";
          const queryProduct = async (
            applyFilter: (q: any) => any
          ): Promise<{ data: any; error: any }> => {
            const full = await applyFilter(
              supabase.from("products").select(selectFull).eq("status", "published")
            ).maybeSingle();
            if (full.error && isMissingColumnError(full.error)) {
              return applyFilter(
                supabase.from("products").select(selectMin).eq("status", "published")
              ).maybeSingle();
            }
            return full;
          };

          const candidates = getSlugLookupCandidates("product", slug);
          let data: any = null;
          let error: any = null;

          // 1. Exact slug column match across canonical slug + known DB aliases
          for (const candidate of candidates) {
            const hit = await queryProduct((q) => q.eq("slug", candidate));
            if (hit.error) {
              error = hit.error;
              break;
            }
            if (hit.data) {
              data = hit.data;
              break;
            }
          }

          // 2. Case-insensitive slug match (no SQL wildcard expansion)
          if (!error && !data) {
            for (const candidate of candidates) {
              if (hasSqlWildcard(candidate)) continue;
              const byIlike = await queryProduct((q) => q.ilike("slug", candidate));
              if (byIlike.error) {
                error = byIlike.error;
                break;
              }
              if (byIlike.data) {
                data = byIlike.data;
                break;
              }
            }
          }

          // 3. Exact ID match (supports both UUID and 24-char hex IDs generated by storeRouter)
          if (!error && !data && /^[a-zA-Z0-9_-]{8,64}$/.test(slug)) {
            const byId = await queryProduct((q) => q.eq("id", slug));
            if (byId.error) {
              error = byId.error;
            } else if (byId.data) {
              data = byId.data;
            }
          }

          // 4. Fallback to JSONB data->>slug across candidates
          if (!error && !data) {
            for (const candidate of candidates) {
              const byDataSlug = await queryProduct((q) => q.eq("data->>slug", candidate));
              if (byDataSlug.error) {
                error = byDataSlug.error;
                break;
              }
              if (byDataSlug.data) {
                data = byDataSlug.data;
                break;
              }
            }
          }

          if (error) {
            console.error("[SSR /product lookup error]", {
              slug,
              candidates,
              code: error?.code,
              message: error?.message || String(error),
            });
            sendProductUnavailable();
            return;
          }

          if (data) {
            const d = (data as any).data || {};
            const rawDbSlug = normalizeSlugValue((data as any).slug || d.slug);
            const canonicalSlug = resolveCanonicalSlug("product", rawDbSlug || slug);
            if (canonicalSlug && canonicalSlug !== slug && !isUuidString(canonicalSlug)) {
              return res.redirect(301, `/product/${encodeURIComponent(canonicalSlug)}`);
            }
            const resolvedSlug = canonicalSlug || slug;
            const canonicalUrl = `${baseUrl}/product/${encodeURIComponent(resolvedSlug)}`;
            const name = String((data as any).name || d.name || resolvedSlug);
            const rawDesc = String(d.shortDescription || d.description || name).replace(/\s+/g, " ").trim();
            const desc = rawDesc.slice(0, 160);
            const img = d.thumbnail || (Array.isArray(d.images) && d.images[0]) || undefined;
            const fullImg = img
              ? /^https?:\/\//i.test(img)
                ? img
                : `${baseUrl}${img.startsWith("/") ? img : `/${img}`}`
              : undefined;
            const price = resolveCatalogPrice((data as any).price, d.price);
            const stock = resolveCatalogStock((data as any).stock, d.stock);
            const resolvedType = String(
              (data as any).product_type || d.productType || d.product_type || ""
            )
              .trim()
              .toLowerCase();
            const isPart = resolvedType === "part";
            const priceLabel = price && price > 0 ? ` — ₹${price.toLocaleString("en-IN")}` : "";

            let reviewStats: { averageRating: number; reviewCount: number } | undefined;
            try {
              const approvedFeedbackRes = await supabase
                .from("feedback")
                .select("id, is_approved, rating, data")
                .eq("is_approved", true)
                .limit(1000);
              reviewStats = computeApprovedProductReviewStats(
                !approvedFeedbackRes.error && Array.isArray(approvedFeedbackRes.data)
                  ? approvedFeedbackRes.data
                  : [],
                {
                  id: String((data as any).id || ""),
                  slug: resolvedSlug,
                  name,
                  projectId: d.projectId || null,
                }
              );
            } catch (fbErr) {
              console.warn("[SSR /product feedback lookup skipped]", (fbErr as Error)?.message || fbErr);
            }

            const faqs = Array.isArray(d.faqs)
              ? d.faqs
                  .filter((f: any) => f?.question && f?.answer)
                  .map((f: any) => ({ question: String(f.question), answer: String(f.answer) }))
              : undefined;
            const rawBox = Array.isArray(d.boxContents)
              ? d.boxContents
              : Array.isArray(d.whatsInTheBox)
                ? d.whatsInTheBox
                : Array.isArray(d.kitContents)
                  ? d.kitContents
                  : [];
            const boxContents = rawBox
              .map((entry: any) =>
                typeof entry === "string"
                  ? entry.trim()
                  : entry?.name
                    ? `${entry.name}${entry.quantity ? ` (${entry.quantity})` : ""}`.trim()
                    : ""
              )
              .filter(Boolean);
            const rawSpecs = Array.isArray(d.specs)
              ? d.specs
              : Array.isArray(d.specifications)
                ? d.specifications
                : d.specifications && typeof d.specifications === "object"
                  ? Object.entries(d.specifications).map(([label, value]) => ({ label, value }))
                  : [];
            const specs = rawSpecs
              .map((s: any) => {
                if (!s) return null;
                const label = String(s.label ?? s.key ?? s.name ?? "").trim();
                const value = String(s.value ?? "").trim();
                return label && value ? { label, value } : null;
              })
              .filter(Boolean) as Array<{ label: string; value: string }>;
            const idealFor = String(d.idealFor || d.targetAudience || "").trim() || undefined;
            const videoUrl =
              String(d.demoVideoUrl || d.videoUrl || d.youtubeUrl || "").trim() || undefined;
            const videoUploadDate =
              String(d.videoUploadDate || (data as any).updated_at || "").trim() || undefined;
            const gtin = String(d.gtin || "").trim() || undefined;
            const mpn = String(d.mpn || "").trim() || undefined;

            let relatedItems: SeoCatalogProduct[] = [];
            try {
              const { products: allCatProds } = await fetchPublishedSeoCatalog();
              relatedItems = allCatProds
                .filter((r) => r.slug && r.slug !== resolvedSlug && (r.productType === "part") === isPart)
                .slice(0, 4);
            } catch (catErr) {
              console.warn("[SSR /product related catalog skipped]", (catErr as Error)?.message || catErr);
            }

            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
            res.status(200).send(
              injectRouteMetaIntoHtml(rawHtml, {
                title: `${name}${priceLabel} | CraftoLearn`,
                description: desc,
                canonicalUrl,
                ogImage: fullImg,
                ogType: "product",
                priceAmount: price,
                priceCurrency: "INR",
                structuredData: buildServerProductStructuredData({
                  name,
                  description: rawDesc,
                  canonicalUrl,
                  categoryLabel: isPart ? "Spare Parts" : "Project Kits",
                  categoryPath: isPart ? "/parts" : "/kits",
                  sku: String(d.sku || (data as any).id || resolvedSlug),
                  mpn,
                  gtin,
                  image: fullImg,
                  price,
                  inStock: stock > 0,
                  isLearningKit: !isPart && Boolean(d.projectId),
                  videoUrl,
                  videoUploadDate,
                  reviewStats,
                  faqs,
                }),
                rootFallbackHtml: buildRootFallbackHtml({
                  h1: name,
                  summary: rawDesc,
                    

                  imageUrl: fullImg,
                  imageAlt: name,
                  priceText: price && price > 0 ? `₹${price.toLocaleString("en-IN")}` : undefined,
                  availabilityText: stock > 0 ? "In Stock" : "Out of Stock",
                  boxContents: boxContents.length > 0 ? boxContents : undefined,
                  specs: specs.length > 0 ? specs : undefined,
                  idealFor,
                  links: [
                    { label: isPart ? "All Spare Parts" : "All Project Kits", href: isPart ? "/parts" : "/kits" },
                    { label: "All Hardware Catalog", href: "/shop" },
                    ...getRelevantComparisonGuidesForProduct(
                      {
                        slug: resolvedSlug,
                        name,
                        category: String((data as any).category || d.category || ""),
                        shortDescription: String(d.shortDescription || rawDesc),
                        description: String(d.description || rawDesc),
                      },
                      isPart ? "/parts" : "/kits",
                      2
                    ).map((g) => ({ label: g.h1, href: g.path })),
                  ],
                  itemsHeading: isPart ? "Related Spare Parts" : "Related Project Kits",
                  items: relatedItems.map((r) => ({
                    title: r.name,
                    href: `/product/${encodeURIComponent(r.slug)}`,
                    subtitle: r.price ? `₹${Number(r.price).toLocaleString("en-IN")}` : undefined,
                  })),
                  faqs,
                }),
                ssrEntityPayload: {
                  kind: "product",
                  requestedSlug: slug,
                  canonicalSlug: resolvedSlug,
                  entity: {
                    ...d,
                    id: String((data as any).id || d.id || resolvedSlug),
                    name,
                    slug: resolvedSlug,
                    shortDescription: String(d.shortDescription || rawDesc),
                    description: String(d.description || rawDesc),
                    price: typeof price === "number" && Number.isFinite(price) ? Math.max(0, price) : 0,
                    compareAtPrice:
                      typeof d.compareAtPrice === "number" && Number.isFinite(d.compareAtPrice)
                        ? d.compareAtPrice
                        : undefined,
                    stock: Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : 0,
                    currency:
                      !d.currency || /^(?:inr|rs\.?|rupees?)$/i.test(String(d.currency).trim())
                        ? "₹"
                        : String(d.currency).trim(),
                    thumbnail: fullImg || img || "",
                    images:
                      Array.isArray(d.images) && d.images.length > 0
                        ? d.images
                            .filter((u: any) => typeof u === "string" && u.trim().length > 0)
                            .map((u: string) => u.trim())
                        : fullImg
                          ? [fullImg]
                          : [],
                    sku: String(d.sku || (data as any).id || resolvedSlug),
                    status: "published",
                    productType: isPart ? "part" : "kit",
                    product_type: isPart ? "part" : "kit",
                    conceptImage: Boolean(d.conceptImage ?? d.concept_image),
                    specs: specs.map((s) => `${s.label}: ${s.value}`),
                    includedItems: (Array.isArray(d.includedItems) && d.includedItems.length > 0
                      ? d.includedItems
                      : boxContents
                    )
                      .map((entry: any) =>
                        typeof entry === "string"
                          ? entry.trim()
                          : entry && typeof entry === "object" && entry.name
                            ? `${String(entry.name).trim()}${entry.quantity ? ` (${entry.quantity})` : ""}`
                            : ""
                      )
                      .filter(Boolean),
                    boxContents,
                    learningOutcomes: Array.isArray(d.learningOutcomes)
                      ? d.learningOutcomes
                          .map((entry: any) =>
                            typeof entry === "string"
                              ? entry.trim()
                              : typeof entry === "number" || typeof entry === "boolean"
                                ? String(entry)
                                : entry && typeof entry === "object" && entry.name
                                  ? String(entry.name).trim()
                                  : ""
                          )
                          .filter(Boolean)
                      : [],
                    faqs: Array.isArray(faqs) ? faqs : [],
                    updatedAt: String((data as any).updated_at || d.updatedAt || ""),
                  },
                },
              })
            );
            return;
          }

          sendProductNotFound();
          return;
        }

        // Neither test fetcher nor Supabase configured — never return HTTP 200 homepage Soft 404
        sendProductUnavailable();
        return;
      }

      const projMatch = cleanPath.match(/^\/projects\/([^/]+)$/);
      if (projMatch) {
        const slug = safeDecodeParam(projMatch[1]);
        const queryIdx = String(req.originalUrl || "").indexOf("?");
        const preservedQuery = queryIdx >= 0 ? String(req.originalUrl).slice(queryIdx) : "";
        const canonicalRequestedSlug = resolveCanonicalSlug("project", slug);
        const fallbackCanonicalUrl = `${baseUrl}/product/${encodeURIComponent(canonicalRequestedSlug || slug || projMatch[1])}`;
        // Canonical kit URL is /product/<kit-slug> — permanently redirect known kit slugs immediately (preserving query string)
        if (slug && isKnownCanonicalOrAliasSlug("project", slug)) {
          return res.redirect(
            301,
            `/product/${encodeURIComponent(canonicalRequestedSlug || slug)}${preservedQuery}`
          );
        }
        const sendProjectNotFound = () => {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.status(404).send(
            injectRouteMetaIntoHtml(rawHtml, {
              title: "Project Not Found | CraftoLearn",
              description: "The requested STEM project guide was not found.",
              canonicalUrl: fallbackCanonicalUrl,
              noindex: true,
              robotsContent: "noindex, nofollow",
            })
          );
        };
        const sendProjectUnavailable = () => {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("Retry-After", "300");
          res.status(503).send(
            injectRouteMetaIntoHtml(rawHtml, {
              title: "CraftoLearn — Loading Project",
              description: "This CraftoLearn project page is temporarily unavailable. Please retry shortly.",
              canonicalUrl: fallbackCanonicalUrl,
              noindex: false,
              robotsContent: "index, follow",
            })
          );
        };

        if (!slug) {
          sendProjectNotFound();
          return;
        }

        if (typeof deps.seoCatalogFetcher === "function") {
          const { products, projects } = await deps.seoCatalogFetcher();
          const proj =
            projects.find((p) => p.slug === slug || p.id === slug) ||
            projects.find((p) => doesRowMatchSlug("project", p as any, slug));
          if (!proj) {
            sendProjectNotFound();
            return;
          }
          const rawResolved = normalizeSlugValue(proj.slug);
          const canonicalSlug = resolveCanonicalSlug("project", rawResolved || slug);
          const hasMatchingKitProduct = (products || []).some(
            (pr) =>
              pr.productType !== "part" &&
              doesRowMatchSlug("product", pr as any, canonicalSlug || rawResolved || slug)
          );
          if (hasMatchingKitProduct || (typeof proj.price === "number" && proj.price > 0)) {
            return res.redirect(
              301,
              `/product/${encodeURIComponent(canonicalSlug || slug)}${preservedQuery}`
            );
          }
          if (canonicalSlug && canonicalSlug !== slug && !isUuidString(canonicalSlug)) {
            return res.redirect(301, `/projects/${encodeURIComponent(canonicalSlug)}${preservedQuery}`);
          }
          const resolvedSlug = canonicalSlug || slug;
          const canonicalUrl = `${baseUrl}/projects/${encodeURIComponent(resolvedSlug)}`;
          const rawDesc = String(proj.shortDescription || proj.description || proj.title).replace(/\s+/g, " ").trim();
          const desc = rawDesc.slice(0, 160);
          const fullImg = proj.image
            ? /^https?:\/\//i.test(proj.image)
              ? proj.image
              : `${baseUrl}${proj.image.startsWith("/") ? proj.image : `/${proj.image}`}`
            : undefined;
          const price = proj.price && proj.price > 0 ? proj.price : undefined;
          const stock = typeof proj.stock === "number" ? proj.stock : 1;
          const priceLabel = price ? ` — ₹${price.toLocaleString("en-IN")}` : "";
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
          res.status(200).send(
            injectRouteMetaIntoHtml(rawHtml, {
              title: `${proj.title}${priceLabel} | CraftoLearn`,
              description: desc,
              canonicalUrl,
              ogImage: fullImg,
              ogType: price ? "product" : "article",
              priceAmount: price,
              priceCurrency: "INR",
              structuredData: buildServerProductStructuredData({
                name: proj.title,
                description: rawDesc,
                canonicalUrl,
                categoryLabel: "Project Kits",
                categoryPath: "/kits",
                sku: proj.id || resolvedSlug,
                image: fullImg,
                price,
                inStock: stock > 0,
                isLearningKit: true,
              }),
              rootFallbackHtml: buildRootFallbackHtml({
                h1: proj.title,
                summary: rawDesc,
                imageUrl: fullImg,
                imageAlt: proj.title,
                priceText: price ? `₹${price.toLocaleString("en-IN")}` : undefined,
                availabilityText: stock > 0 ? "In Stock" : "Out of Stock",
                links: [
                  { label: "Read Public Build Guide", href: `/guides/${encodeURIComponent(resolvedSlug)}` },
                  { label: "Complete Project Kits", href: "/kits" },
                  { label: "All Hardware Catalog", href: "/shop" },
                ],
              }),
              ssrEntityPayload: {
                kind: "project",
                requestedSlug: slug,
                canonicalSlug: resolvedSlug,
                entity: {
                  id: String(proj.id || resolvedSlug),
                  title: proj.title,
                  slug: resolvedSlug,
                  shortDescription: proj.shortDescription || rawDesc,
                  description: proj.description || rawDesc,
                  category: proj.category || "",
                  difficulty: proj.difficulty || "Beginner",
                  estimatedTime: proj.estimatedTime || "",
                  estimatedBuildTime: proj.estimatedTime || "",
                  price: price ?? 0,
                  stock,
                  status: "published",
                  coverImage: fullImg || proj.image || "",
                  thumbnail: fullImg || proj.image || "",
                  gallery: fullImg ? [fullImg] : proj.image ? [proj.image] : [],
                  components: Array.isArray(proj.components) ? proj.components : [],
                  learningObjectives: Array.isArray(proj.learningObjectives)
                    ? proj.learningObjectives
                    : [],
                  faqs: Array.isArray(proj.faqs) ? proj.faqs : [],
                  updatedAt: proj.updatedAt || undefined,
                },
              },
            })
          );
          return;
        }
        if (isSeoSupabaseAvailable()) {
          const supabase = getSeoSupabaseClient();
          if (!supabase) {
            sendProjectUnavailable();
            return;
          }
          const selectFull = "id, title, slug, category, difficulty, status, price, stock, updated_at, data";
          const selectMin = "id, title, slug, status, updated_at, data";
          const queryProject = async (
            applyFilter: (q: any) => any
          ): Promise<{ data: any; error: any }> => {
            const full = await applyFilter(
              supabase.from("projects").select(selectFull).eq("status", "published")
            ).maybeSingle();
            if (full.error && isMissingColumnError(full.error)) {
              return applyFilter(
                supabase.from("projects").select(selectMin).eq("status", "published")
              ).maybeSingle();
            }
            return full;
          };

          const candidates = getSlugLookupCandidates("project", slug);
          let data: any = null;
          let error: any = null;

          // 1. Exact slug column match across canonical slug + known DB aliases
          for (const candidate of candidates) {
            const hit = await queryProject((q) => q.eq("slug", candidate));
            if (hit.error) {
              error = hit.error;
              break;
            }
            if (hit.data) {
              data = hit.data;
              break;
            }
          }

          // 2. Case-insensitive slug match (no SQL wildcard expansion)
          if (!error && !data) {
            for (const candidate of candidates) {
              if (hasSqlWildcard(candidate)) continue;
              const byIlike = await queryProject((q) => q.ilike("slug", candidate));
              if (byIlike.error) {
                error = byIlike.error;
                break;
              }
              if (byIlike.data) {
                data = byIlike.data;
                break;
              }
            }
          }

          // 3. Exact ID match
          if (!error && !data && /^[a-zA-Z0-9_-]{8,64}$/.test(slug)) {
            const byId = await queryProject((q) => q.eq("id", slug));
            if (byId.error) {
              error = byId.error;
            } else if (byId.data) {
              data = byId.data;
            }
          }

          // 4. Fallback to JSONB data->>slug or data->>linkedProjectSlug across candidates
          if (!error && !data) {
            for (const candidate of candidates) {
              const byDataSlug = await queryProject((q) => q.eq("data->>slug", candidate));
              if (byDataSlug.error) {
                error = byDataSlug.error;
                break;
              }
              if (byDataSlug.data) {
                data = byDataSlug.data;
                break;
              }
            }
          }

          if (error) {
            console.error("[SSR /projects lookup error]", {
              slug,
              candidates,
              code: error?.code,
              message: error?.message || String(error),
            });
            sendProjectUnavailable();
            return;
          }

          if (data) {
            const d = (data as any).data || {};
            const rawDbSlug = normalizeSlugValue((data as any).slug || d.slug);
            const canonicalSlug = resolveCanonicalSlug("project", rawDbSlug || slug);
            const dbPrice = resolveCatalogPrice((data as any).price, d.price);
            if (
              (typeof dbPrice === "number" && dbPrice > 0) ||
              isKnownCanonicalOrAliasSlug("project", canonicalSlug || slug)
            ) {
              return res.redirect(
                301,
                `/product/${encodeURIComponent(canonicalSlug || slug)}${preservedQuery}`
              );
            }
            if (canonicalSlug && canonicalSlug !== slug && !isUuidString(canonicalSlug)) {
              return res.redirect(301, `/projects/${encodeURIComponent(canonicalSlug)}${preservedQuery}`);
            }
            const resolvedSlug = canonicalSlug || slug;
            const canonicalUrl = `${baseUrl}/projects/${encodeURIComponent(resolvedSlug)}`;
            const name = String(d.metaTitle || (data as any).title || resolvedSlug);
            const rawDesc = String(d.metaDescription || d.shortDescription || d.description || name)
              .replace(/\s+/g, " ")
              .trim();
            const desc = rawDesc.slice(0, 160);
            const img = d.coverImage || d.thumbnail || undefined;
            const fullImg = img
              ? /^https?:\/\//i.test(img)
                ? img
                : `${baseUrl}${img.startsWith("/") ? img : `/${img}`}`
              : undefined;
            const price = resolveCatalogPrice((data as any).price, d.price);
            const stock = resolveCatalogStock((data as any).stock, d.stock);
            const priceLabel = price && price > 0 ? ` — ₹${price.toLocaleString("en-IN")}` : "";

            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
            res.status(200).send(
              injectRouteMetaIntoHtml(rawHtml, {
                title: `${name}${priceLabel} | CraftoLearn`,
                description: desc,
                canonicalUrl,
                ogImage: fullImg,
                ogType: price && price > 0 ? "product" : "article",
                priceAmount: price,
                priceCurrency: "INR",
                structuredData: buildServerProductStructuredData({
                  name,
                  description: rawDesc,
                  canonicalUrl,
                  categoryLabel: "Project Kits",
                  categoryPath: "/kits",
                  sku: String(d.sku || (data as any).id || resolvedSlug),
                  image: fullImg,
                  price,
                  inStock: stock > 0,
                  isLearningKit: true,
                }),
                rootFallbackHtml: buildRootFallbackHtml({
                  h1: name,
                  summary: rawDesc,
                  imageUrl: fullImg,
                  imageAlt: name,
                  priceText: price && price > 0 ? `₹${price.toLocaleString("en-IN")}` : undefined,
                  availabilityText: stock > 0 ? "In Stock" : "Out of Stock",
                  links: [
                    { label: "Read Public Build Guide", href: `/guides/${encodeURIComponent(resolvedSlug)}` },
                    { label: "Complete Project Kits", href: "/kits" },
                    { label: "All Hardware Catalog", href: "/shop" },
                  ],
                }),
                ssrEntityPayload: {
                  kind: "project",
                  requestedSlug: slug,
                  canonicalSlug: resolvedSlug,
                  entity: {
                    ...d,
                    id: String((data as any).id || d.id || resolvedSlug),
                    title: String((data as any).title || d.title || name),
                    slug: resolvedSlug,
                    shortDescription: String(d.shortDescription || rawDesc),
                    description: String(d.description || rawDesc),
                    category: String((data as any).category || d.category || ""),
                    difficulty: String((data as any).difficulty || d.difficulty || "Beginner"),
                    price: typeof price === "number" && Number.isFinite(price) ? Math.max(0, price) : 0,
                    stock: Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : 0,
                    status: "published",
                    coverImage: fullImg || img || "",
                    thumbnail: fullImg || img || "",
                    gallery:
                      Array.isArray(d.gallery) && d.gallery.length > 0
                        ? d.gallery.filter((u: any) => typeof u === "string" && u.trim().length > 0)
                        : fullImg
                          ? [fullImg]
                          : [],
                    requiredComponents: Array.isArray(d.requiredComponents)
                      ? d.requiredComponents.filter(
                          (c: any) => c && typeof c === "object" && typeof c.name === "string" && c.name.trim()
                        )
                      : [],
                    components: Array.isArray(d.components)
                      ? d.components
                          .map((c: any) =>
                            typeof c === "string"
                              ? c.trim()
                              : c && typeof c === "object" && c.name
                                ? String(c.name).trim()
                                : ""
                          )
                          .filter(Boolean)
                      : [],
                    learningObjectives: Array.isArray(d.learningObjectives)
                      ? d.learningObjectives
                          .map((entry: any) =>
                            typeof entry === "string"
                              ? entry.trim()
                              : typeof entry === "number" || typeof entry === "boolean"
                                ? String(entry)
                                : entry && typeof entry === "object" && entry.name
                                  ? String(entry.name).trim()
                                  : ""
                          )
                          .filter(Boolean)
                      : [],
                    metaTitle: String(d.metaTitle || ""),
                    metaDescription: String(d.metaDescription || ""),
                    updatedAt: String((data as any).updated_at || d.updatedAt || ""),
                  },
                },
              })
            );
            return;
          }

          sendProjectNotFound();
          return;
        }

        // Neither test fetcher nor Supabase configured — never return HTTP 200 homepage Soft 404
        sendProjectUnavailable();
        return;
      }

      if (cleanPath.startsWith("/verify-certificate")) {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
        res.status(200).send(
          injectRouteMetaIntoHtml(rawHtml, {
            title: STATIC_PAGE_META_MAP["/verify-certificate"].title,
            description: STATIC_PAGE_META_MAP["/verify-certificate"].description,
            canonicalUrl: `${baseUrl}/verify-certificate`,
            rootFallbackHtml: buildRootFallbackHtml({
              h1: "Verify a CraftoLearn STEM Certificate",
              summary: STATIC_PAGE_META_MAP["/verify-certificate"].description,
            }),
          })
        );
        return;
      }

      if (cleanPath.startsWith("/learn/")) {
        const slugRaw = safeDecodeParam(cleanPath.slice("/learn/".length));
        const slugLabel = slugRaw
          .replace(/[-_]+/g, " ")
          .replace(/\b\w/g, (ch) => ch.toUpperCase())
          .slice(0, 60);
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
        res.status(200).send(
          injectRouteMetaIntoHtml(rawHtml, {
            title: `${slugLabel} — 5-Step Learn | CraftoLearn`,
            description: `Interactive 5-Step Learn lab guide for ${slugLabel} — unlocked with a verified CraftoLearn project kit purchase.`,
            canonicalUrl: `${baseUrl}${cleanPath}`,
            robotsContent: "noindex, follow",
            rootFallbackHtml: buildRootFallbackHtml({
              h1: `${slugLabel} — 5-Step Learn Guide`,
              summary: `Full wiring diagrams, tested code, and verification milestones for ${slugLabel} are unlocked with a verified CraftoLearn project kit purchase.`,
              links: [
                { label: "Browse Complete Project Kits", href: "/kits" },
                { label: "Read Public Build Guides", href: "/guides" },
              ],
            }),
          })
        );
        return;
      }

      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.status(200).send(
        injectRouteMetaIntoHtml(rawHtml, {
          title: STATIC_PAGE_META_MAP["/"].title,
          description: STATIC_PAGE_META_MAP["/"].description,
          canonicalUrl: `${baseUrl}${cleanPath === "/" ? "/" : cleanPath}`,
          rootFallbackHtml: buildRootFallbackHtml({
            h1: STATIC_PAGE_META_MAP["/"].h1 || STATIC_PAGE_META_MAP["/"].title,
            summary: STATIC_PAGE_META_MAP["/"].description,
            links: getAllSeoCategoryLinks(),
          }),
        })
      );
    } catch (err) {
      const p = String(req.path || "/");
      console.error("[SSR HTML error]", p, (err as Error)?.message || err);
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      if (/^\/(?:product|products|projects)\//i.test(p)) {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Retry-After", "300");
        res.status(503).send(
          injectRouteMetaIntoHtml(rawHtml, {
            title: "CraftoLearn — Temporarily Unavailable",
            description: "This page is temporarily unavailable. Please retry shortly.",
            canonicalUrl: `${CANONICAL_SITE_URL}${p}`,
            noindex: false,
            robotsContent: "index, follow",
          })
        );
        return;
      }
      res.status(200).send(rawHtml);
    }
  };

  if (process.env.VERCEL || process.env.NODE_ENV === "production" || deps.enableHtmlMetaRoutes) {
    app.get(
      [
        "/",
        "/kits",
        "/kits/:category",
        "/parts",
        "/parts/:category",
        "/guides",
        "/guides/:slug",
        "/shop",
        "/projects",
        "/projects/:slug",
        "/product/:slug",
        "/products/:slug",
        "/learn",
        "/learn/:slug",
        "/about",
        "/faq",
        "/contact",
        "/feedback",
        "/shipping",
        "/returns",
        "/privacy",
        "/terms",
        "/complete-profile",
        "/certificate/:id",
        "/verify-certificate",
        "/verify-certificate/:id",
        "/verify/:id",
      ],
      handleCrawlerHtmlRequest
    );
  }

  (app as any).locals.handleCrawlerHtmlRequest = handleCrawlerHtmlRequest;

  return app;
}

export const app = createApp();
export default app;

async function startServer() {
  if (process.env.VERCEL) {
    return;
  }

  const portArgIdx = process.argv.indexOf('--port');
  const cliPort = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) : NaN;
  const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : Number(process.env.PORT || 3000);

  if (process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (!process.env.VERCEL) {
    const distPath = path.join(process.cwd(), "dist");
    app.use(
      express.static(distPath, {
        maxAge: "1h",
        setHeaders(res, filePath) {
          if (
            filePath.includes(`${path.sep}assets${path.sep}parts${path.sep}`) ||
            filePath.includes(`${path.sep}assets${path.sep}hero${path.sep}`)
          ) {
            res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=86400");
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          } else if (
            filePath.includes(`${path.sep}brand${path.sep}`) ||
            filePath.includes(`${path.sep}images${path.sep}`) ||
            /\.(?:svg|png|webp|jpg|jpeg|ico|woff2?)$/i.test(filePath)
          ) {
            res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=86400");
          } else if (filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-cache");
          } else {
            res.setHeader("Cache-Control", "public, max-age=86400");
          }
          res.setHeader("X-Content-Type-Options", "nosniff");
        },
      })
    );
    app.get(/.*/, (req, res) => {
      const handler = (app as any).locals?.handleCrawlerHtmlRequest;
      if (typeof handler === "function") {
        return handler(req, res);
      }
      return res.sendFile(path.join(distPath, "index.html"));
    });
  }

  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  }
}

if (
  !process.env.VERCEL &&
  process.env.NODE_ENV !== "test" &&
  !process.env.SKIP_SERVER_AUTOSTART
) {
  startServer();
}
