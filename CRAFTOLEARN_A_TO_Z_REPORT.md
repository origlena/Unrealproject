# CraftoLearn — Complete End-to-End A-to-Z Master Report

> **Audit Scope:** Strictly read-only, 100% codebase-grounded technical, product, architecture, UI/UX, API, database, security, and operations audit of the CraftoLearn repository (V7).  
> **Zero Code Modified:** No existing application source files, routes, configs, schemas, or tests were edited, refactored, or deleted.  
> **Secret Safety:** Zero secret values, API keys, service-role tokens, or credentials appear in this document. Only environment variable **names** are referenced.  
> **Conventions:** Items absent from the repository are explicitly marked `Not found in repo`.

---

## Table of Contents

1. [Executive Summary & Platform Snapshot](#1-executive-summary--platform-snapshot)
2. [Repository Structure & Tech Stack](#2-repository-structure--tech-stack)
3. [Frontend Architecture, Routes, Lazy Loading & State](#3-frontend-architecture-routes-lazy-loading--state)
4. [Design System, Layout Shell, Footer Allowlist & Micro-Animations](#4-design-system-layout-shell-footer-allowlist--micro-animations)
5. [Dual Storefront, Search, Conversion Tools & Saved Addresses](#5-dual-storefront-search-conversion-tools--saved-addresses)
6. [Checkout, Order Lifecycle & Unique-Paise UPI Payment Architecture](#6-checkout-order-lifecycle--unique-paise-upi-payment-architecture)
7. [Learning Platform, Workbench Mode, Digital Labs & Certificates](#7-learning-platform-workbench-mode-digital-labs--certificates)
8. [Real-Time Notifications Engine & Supabase Storage Media Pipeline](#8-real-time-notifications-engine--supabase-storage-media-pipeline)
9. [Admin Merchant Ops Console & AI Assistants](#9-admin-merchant-ops-console--ai-assistants)
10. [Complete Backend API Reference (64 Endpoints)](#10-complete-backend-api-reference-64-endpoints)
11. [Native Android Mobile API Contract (`/api/mobile/*`)](#11-native-android-mobile-api-contract-apimobile)
12. [Database Schema, RPCs, RLS, Storage Buckets & Drift Analysis](#12-database-schema-rpcs-rls-storage-buckets--drift-analysis)
13. [Security Audit, Environment Variables Matrix (58 Keys), Testing & Build Pipeline](#13-security-audit-environment-variables-matrix-58-keys-testing--build-pipeline)
14. [Prioritized Issues, Tech Debt & Launch Readiness Checklist](#14-prioritized-issues-tech-debt--launch-readiness-checklist)

---

## 1. Executive Summary & Platform Snapshot

**CraftoLearn** (package name: `craftolearn` in `/package.json`) is a full-stack Indian STEM hardware D2C storefront and project-based digital learning platform built with **React 19 + Vite 6 + Tailwind CSS v4**, an **Express 4 (`server.ts`)** backend deployable both as a standalone Node server (`dist/server.cjs`) and a **Vercel Serverless Function** (`/api/index.ts`), and **Supabase** (PostgreSQL, Auth, Realtime, and Storage).

### Key Platform Capabilities (V7)
- **Dual Storefront:** Strict separation of **Complete Project Kits** (`/kits`, unlock Digital Lab upon paid order) vs. **Spare Parts & Modules** (`/parts`, hardware-only, never unlock Digital Lab), plus unified catalog (`/shop`).
- **Unique-Paise UPI Payment Architecture:** Server-locked exact-paise UPI intent/QR checkout with Android notification bridge webhook verification (`POST /api/webhooks/upi-bridge`, HMAC-SHA256, `utr: null` FamPay support), Supabase Realtime instant payment confirmation, 12-digit manual UTR fallback with auto-matching, and 1-click Admin reconciliation queue.
- **Flipkart-Style Saved Addresses:** Single source of truth in `public.user_addresses` with GPS auto-fill, interactive **Leaflet** map picker, server-side **Nominatim + India Post** geo proxy (`/api/geo/reverse`, `/api/geo/search`), and clean profile view (no legacy address form in `EditProfileTab.tsx`).
- **Interactive Learning & Workbench Mode:** Gated `/learn/:slug` and `/lab/:slug` digital labs, offline lab caching (`localStorage` + Cache API), wiring checklist persistence, milestone submission, and verifiable `ORI-CERT-YYYY-XXXXXX` certificates.
- **Real-Time Notifications Engine (V7):** `public.user_notifications` backed by Supabase Realtime `postgres_changes`, slide-in toast UI, native browser notification fallback, bell dropdown, `/account/notifications`, and Admin Broadcast composer.
- **Supabase Storage Media Pipeline (V7):** Browser-side WebP compression (`maxWidth: 1200`, `quality: 0.82`) feeding server-assisted admin uploads to public `catalog-media` (5 MB max, images only) and direct authenticated student uploads to private `student-uploads` (10 MB max, `{user_id}/*`).
- **Native Android Mobile API:** Dedicated `/api/mobile/*` router (17 endpoints) gated by `X-App-Key` (with rotation support) and `X-App-Version-Code` middleware.
- **AI Content Generation (Admin Only):** 5 Admin endpoints backed by `@google/genai` (`gemini-2.5-flash`).

### Snapshot Metrics (Verified Directly from Repo)

| Metric | Count / Status | Evidence |
|---|---|---|
| Total workspace files (excl. `node_modules`, `dist`, `.git`) | **287** (`src`: 174, `server`: 24, `.aistudio`: 75, root: 10, `api`: 1, `assets`: 1, `supabase`: 1, `tests`: 1) | Direct filesystem walk |
| Version control (`.git`) | `Not found in repo` | No `.git` directory |
| Public static assets dir (`public/`) | `Not found in repo` | Missing — see P0 finding |
| Express HTTP Route Handlers | **64** (`server.ts`: 41, `mobileRouter.ts`: 17, `storeRouter.ts`: 6) | Route AST/regex scan |
| Generic `/api/store/:collection` collections | **18** | `server/lib/storePolicy.ts` |
| Supabase Tables | **25** (23 in `supabase/schema.sql` + 2 referenced in code only) | Schema + `.from()` scan |
| Supabase Functions / RPCs | **8** (6 callable RPCs + 2 trigger functions) | `supabase/schema.sql` |
| Supabase RLS Policies in `schema.sql` | **12** | `supabase/schema.sql` |
| Supabase Storage Buckets referenced | **2** (`catalog-media`, `student-uploads`) | `server/lib/storage.ts`, `src/services/storageService.ts` |
| Environment Variable Keys referenced | **58** unique keys | Recursive source scan |
| Automated Test Cases | **34** server `it()` tests + **22** frontend utility `test()` cases (not wired into `package.json` scripts) | `tests/server.test.ts`, `src/utils/*.test.ts` |
| Production Domains referenced | `unrealproject.vercel.app` (6 hits: `.env.example`, `mobileRouter.ts`, `tests/server.test.ts`), `www.craftolearn.in` (1 hit: `OrderDetailsPage.tsx:274`) | Repo scan |

---

## 2. Repository Structure & Tech Stack

### High-Level Directory Tree

```text
/
├── api/
│   └── index.ts                  # Vercel serverless entry wrapper exporting Express app
├── assets/                       # Repo asset folder (1 file)
├── server/                       # Express backend modules (24 files)
│   ├── lib/
│   │   ├── addresses.ts          # Saved Addresses CRUD & validation (public.user_addresses)
│   │   ├── authMiddleware.ts     # Supabase JWT verification + admin role check
│   │   ├── catalog.ts            # Catalog helper utilities
│   │   ├── certificates.ts       # Certificate issuance/revocation/verification (ORI-CERT-*)
│   │   ├── coupons.ts            # Coupon validation logic
│   │   ├── geo.ts                # Nominatim + India Post proxy with 5-min LRU cache (max 500)
│   │   ├── mobileRouter.ts       # 17 native Android API routes (/api/mobile/*)
│   │   ├── notifications.ts      # Real-time user_notifications service & broadcasts
│   │   ├── orderLab.ts           # Strict kit-only Digital Lab eligibility helper
│   │   ├── orders.ts             # Server-side order creation & pricing lock
│   │   ├── pricing.ts            # Server-authoritative item/shipping/coupon pricing
│   │   ├── storage.ts            # Admin catalog-media upload/delete helpers
│   │   ├── storePolicy.ts        # Allowlist & RBAC policy for 18 store collections
│   │   ├── storeRouter.ts        # 6 generic CRUD routes (/api/store/:collection)
│   │   └── supabaseAdmin.ts      # Singleton Supabase service-role client
│   └── payments/
│       ├── index.ts              # Payment provider registry
│       ├── types.ts              # Shared adapter interfaces
│       ├── hmac.ts               # HMAC-SHA256 verification helpers
│       ├── upiBridge.ts          # Unique-paise UPI bridge adapter
│       ├── webhookProcessor.ts   # Payment webhook processing & finalization
│       ├── mockAdapter.ts        # Dev/test mock payment adapter
│       ├── customGatewayAdapter.ts # Custom gateway adapter
│       ├── hyperswitchAdapter.ts # Hyperswitch adapter
│       └── razorpayAdapter.ts    # Legacy Razorpay adapter (unused in live UPI flow)
├── src/                          # React 19 frontend (174 files, incl. 11 .jpg in src/assets/images/)
│   ├── App.tsx                   # SPA router (24 route blocks), shell, providers, lazy imports
│   ├── main.tsx                  # React DOM entry
│   ├── index.css                 # Tailwind v4 @import, @theme tokens, :root vars, animations, print CSS
│   ├── config/
│   │   ├── brand.ts              # Brand identity constants (env-driven)
│   │   └── features.ts           # Feature flags
│   ├── context/                  # 6 React contexts: Auth, Notification, Cart, Catalog, Wishlist, Theme
│   ├── lib/                      # api.ts, supabase.ts client wrappers
│   ├── services/                 # API & Supabase service layers (storage, order, payment, address, coupon, etc.)
│   ├── components/
│   │   ├── common/               # Header/Navbar, Footer, Logo, MobileBottomNav, MobileMiniCartBar, NetworkStatusPill, ErrorBoundary, PageSkeleton, EmptyState, CouponBox, WhatsAppFab (unmounted)
│   │   ├── shop/                 # KitCard, PartCard, ProductCard
│   │   ├── cart/                 # SmartFreeShippingGauge
│   │   ├── address/              # AddressFormModal, AddressSelectorModal, Leaflet map picker
│   │   ├── learning/             # ProjectLessonViewer, ProjectSubmissionForm
│   │   ├── certificate/          # CertificateTemplate, CertificateModal
│   │   ├── account/              # EditProfileTab, NotificationsTab, etc.
│   │   └── admin/                # AdminSidebar (7 tabs), ImageUploader, AdminNotificationsView, AdminOrdersView, AdminDashboardView, etc.
│   ├── pages/                    # 29 lazy/eager route pages (incl. inline FindMyKitModal in HomePage.tsx)
│   ├── types/                    # Shared TypeScript interfaces
│   └── utils/                    # storefront, workbench, search, shareParent, shipping, seoManager, prefetch, etc. + 5 *.test.ts files
├── supabase/
│   └── schema.sql                # Reference DB schema (1,342 lines; drifted from live V7 DB)
├── tests/
│   └── server.test.ts            # 34 server integration/unit tests (node:test)
├── server.ts                     # Main Express server entry (41 direct routes + middleware + Vite/static)
├── index.html                    # HTML shell, OG/Twitter meta tags, Google Fonts, favicons
├── package.json                  # Dependencies & npm scripts
├── vite.config.ts                # Vite 6 build config & manualChunks splitting
├── vercel.json                   # Vercel v2 rewrites (/api/*, /sitemap.xml, /robots.txt, SPA fallback)
├── tsconfig.json                 # TypeScript 5.8 config (ES2022, bundler, noEmit)
├── metadata.json                 # AI Studio applet metadata
└── .env.example                  # Documented environment variable template (89 lines)
```

> **Note:** `public/` directory is `Not found in repo`. `.git/` directory is `Not found in repo`.

### Tech Stack (`package.json`)

| Layer | Package | Version | Classification |
|---|---|---|---|
| UI Framework | `react`, `react-dom` | `^19.0.1` | Runtime (`dependencies`) |
| Build & Dev | `vite` | `^6.2.3` | `devDependencies` |
| React Vite Plugin | `@vitejs/plugin-react` | `^5.0.4` | Misplaced in `dependencies` (P2) |
| Styling | `tailwindcss`, `@tailwindcss/vite` | `^4.1.14` | Mixed (`@tailwindcss/vite` in `dependencies`, `tailwindcss` in `devDependencies`) |
| Icons | `lucide-react` | `^0.546.0` | Runtime (`dependencies`) |
| Server | `express` | `^4.21.2` | Runtime (`dependencies`) |
| Env Loading | `dotenv` | `^17.2.3` | Runtime (`dependencies`) |
| Backend / DB / Auth / Realtime / Storage | `@supabase/supabase-js` | `^2.121.0` | Runtime (`dependencies`) |
| AI SDK | `@google/genai` | `^2.4.0` | Runtime (`dependencies`) — uses `gemini-2.5-flash` |
| Maps | `leaflet` | `^1.9.4` | Runtime (`dependencies`) |
| Map Types | `@types/leaflet` | `^1.9.23` | Misplaced in `dependencies` (P2) |
| QR Generation | `qrcode` | `^1.5.4` | Runtime (`dependencies`) |
| PDF & Image Export | `jspdf`, `html2canvas`, `html-to-image` | `^4.2.1`, `^1.4.1`, `^1.11.13` | Runtime (`dependencies`) |
| Legacy Payment SDK | `razorpay` | `^2.9.9` | Unused legacy in `dependencies` (P1) |
| Bundler / Runtime TS | `esbuild`, `tsx`, `typescript` | `^0.25.0`, `^4.21.0`, `~5.8.2` | `devDependencies` |

### Build & Deployment Configuration

- **NPM Scripts (`package.json`):**
  - `dev`: `tsx server.ts`
  - `build`: `vite build && esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs`
  - `start`: `node dist/server.cjs`
  - `preview`: `vite preview`
  - `clean`: `rm -rf dist server.js`
  - `lint`: `tsc --noEmit`
  - `test:server`: `SKIP_SERVER_AUTOSTART=1 NODE_ENV=test node --import tsx --test tests/server.test.ts`
- **Vite Code Splitting (`vite.config.ts`):**
  - `vendor-supabase`: `@supabase/*`
  - `vendor-leaflet`: `leaflet`
  - `vendor-pdf`: `html2canvas`, `html-to-image`, `jspdf`
  - Alias: `@` → project root; `hmr` disabled when `DISABLE_HMR === 'true'`.
- **Vercel Deployment (`vercel.json`):**
  - `version: 2`, `outputDirectory: "dist"`
  - Rewrites:
    - `/api/(.*)` → `/api/index`
    - `/sitemap.xml` → `/api/index`
    - `/robots.txt` → `/api/index`
    - `/((?!api/).*)` → `/index.html` (SPA fallback)
- **TypeScript (`tsconfig.json`):** `target: "ES2022"`, `module: "ESNext"`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`, `skipLibCheck: true`, `isolatedModules: true`, `allowImportingTsExtensions: true`, `noEmit: true`. Note: `strict` mode is NOT enabled.

---

## 3. Frontend Architecture, Routes, Lazy Loading & State

### Provider Nesting Order (`src/App.tsx:491-507`)

```mermaid
flowchart TD
  A[AuthProvider] --> B[NotificationProvider]
  B --> C[CartProvider]
  C --> D[CatalogProvider]
  D --> E[WishlistProvider]
  E --> F[ThemeProvider]
  F --> G[AppContent]
  G --> H[Header / Navbar]
  G --> I[NetworkStatusPill]
  G --> J[ErrorBoundary + Suspense -> Active Route]
  G --> K[Footer - Conditional Allowlist]
  G --> L[MobileMiniCartBar]
  G --> M[MobileBottomNav]
```

- **Routing:** Custom lightweight History API SPA router (`normalizePathname`, `window.history.pushState`/`replaceState`, `popstate` listener, auto scroll-to-top, body overflow reset on navigation). No `react-router-dom` dependency.
- **Error Boundary:** Wraps `<Suspense>` with `resetKey={`${currentPath}${currentSearch}`}` so route changes automatically clear transient render errors.
- **Code Splitting:** `HomePage` is **eagerly imported** for instant first paint on `/`; all **28 other page components** use `React.lazy(...)` with route-specific `<PageSkeleton variant={...} />` fallbacks (`admin`, `account`, `checkout`, `detail`, `default`).

### Complete Client-Side Route Table (24 Route Blocks in `src/App.tsx`)

| # | Route Pattern(s) | Page Component | Loading | Footer Shown? | Notes |
|---|---|---|---|---|---|
| 1 | `/` | `HomePage` | Eager | Yes | Inline `FindMyKitModal` at lines 419–794 |
| 2 | `/kits`, `/parts`, `/shop` | `KitsPage`, `PartsPage`, `ShopPage` | Lazy | No | Dual storefront + unified catalog |
| 3 | `/products/:slug`, `/product/:slug` | `ProductDetailPage` | Lazy | No | Product detail view |
| 4 | `/projects` | `ProjectsPage` | Lazy | No | Preserved projects hub alias |
| 5 | `/projects/:slug` | `ProjectDetailPage` | Lazy | No | Project detail & kit specs |
| 6 | `/order-kit/:slug`, `/direct-order/:slug` | `DirectKitOrderPage` | Lazy | No | Express kit order flow |
| 7 | `/learn`, `/learn/:slug`, `/learn/:slug/lab`, `/lab/:slug` | `LearnPage`, `DigitalLabPage` | Lazy | No | Gated kit-only digital lab & offline viewer |
| 8 | `/track-order`, `/track`, `/track-order/:orderId`, `/track/:orderId` | `TrackOrderPage` | Lazy | No | Public zero-PII order tracker |
| 9 | `/order-confirmation/:orderId`, `/order-confirmed/:orderId`, `/checkout/success/:orderId` | `OrderConfirmationPage` | Lazy | No | Post-payment confirmation |
| 10 | `/orders/:orderId`, `/order/:orderId`, `/order-details/:orderId` | `OrderDetailsPage` | Lazy | No | Order details + Bill of Supply receipt |
| 10b | `/pay/:sessionId` | `PaymentSessionPage` | Lazy | No | Locked unique-paise UPI payment + Realtime |
| 11 | `/about` | `AboutPage` | Lazy | **Check!** | Listed in `/sitemap.xml` but omitted from footer allowlist |
| 12 | `/faq` | `FaqPage` | Lazy | Yes | Static info |
| 13 | `/contact` | `ContactPage` | Lazy | Yes | Static info |
| 14 | `/shipping` | `ShippingPage` | Lazy | Yes | Policy page |
| 15 | `/returns` | `ReturnsPage` | Lazy | Yes | Policy page |
| 16 | `/privacy` | `PrivacyPage` | Lazy | Yes | Policy page |
| 17 | `/terms` | `TermsPage` | Lazy | Yes | Policy page |
| 18 | `/cart` | `CartPage` | Lazy | No | Cart + SmartFreeShippingGauge + Share with Parent |
| 19 | `/checkout` | `CheckoutPage` | Lazy | No | Auth-gated, Saved Addresses, payment mode selector |
| 20 | `/login`, `/signup`, `/forgot-password`, `/reset-password` | Auth pages | Lazy | No | Supabase Auth flows |
| 21 | `/account`, `/account/:subview` (`dashboard`/`projects`, `labs`, `addresses`, `wishlist`/`saved`, `orders`/`kits`, `certificates`, `cart`, `notifications`, `edit-profile`/`profile`) | `AccountPage` | Lazy | No | Also supports `?tab=` query param |
| 22 | `/admin`, `/admin/:tab` | `AdminPage` | Lazy | No | 7-tab merchant ops portal |
| 23 | `/verify-certificate`, `/verify`, `/verify-certificate/:certId`, `/verify/:certId` | `CertificateVerificationPage` | Lazy | Yes (`/verify-certificate*`) | Public certificate registry |
| 24 | `/certificate/verify`, `/certificate/:certificateId` | `CertificateVerificationPage`, `CertificateViewPage` | Lazy | No | Direct authenticated certificate view |
| — | `*` (fallback) | Inline 404 UI | — | No | "Error 404 — Page Not Found" |

### Client Storage Keys (`localStorage` / `sessionStorage` / Cache API)

| Key Pattern | Store | Owner File | Purpose |
|---|---|---|---|
| `cl_v6_catalog_swr_v1` | `localStorage` | `src/context/CatalogContext.tsx` | SWR catalog cache (3-min TTL) |
| `cl_v4_catalog_swr_v1` | `sessionStorage` | `src/context/CatalogContext.tsx` | Legacy migration fallback key |
| `craftolearn_cart_v1` (`CART_STORAGE_KEY`) | `localStorage` | `src/context/CartContext.tsx` | Persistent cart items |
| `craftolearn_wishlist_v1` (`WISHLIST_STORAGE_KEY`) | `localStorage` | `src/context/WishlistContext.tsx` | Saved wishlist IDs |
| `craftolearn_active_theme_v1` (`THEME_STORAGE_KEY`) | `localStorage` | `src/context/ThemeContext.tsx` | Theme preference |
| `APPLIED_COUPON_STORAGE_KEY` (`craftolearn_applied_coupon`) | `localStorage` | `src/services/couponService.ts` | Single-apply active coupon persistence |
| `LOCAL_STORAGE_KEY` (`craftolearn_coupons_cache`) | `localStorage` | `src/services/couponService.ts` | Admin coupons cache |
| `craftolearn_lab_${userId}_${projectId}` | `localStorage` | `src/services/digitalLabService.ts` | Local digital lab state |
| `${OFFLINE_LAB_PREFIX}${slug}` (`cl_v6_offline_lab_*`) | `localStorage` | `src/utils/workbench.ts` | Offline saved lab payload |
| `${WIRING_CHECK_PREFIX}${projectKey}` (`cl_v6_wiring_checks_*`) | `localStorage` | `src/utils/workbench.ts` | Workbench wiring checklist state |
| `SEO_STORAGE_KEY` | `localStorage` | `src/utils/seoManager.ts` | SEO settings cache |
| `pending_lab_evidence_${project.id}` | `sessionStorage` | `DigitalLabPage.tsx`, `ProjectSubmissionForm.tsx` | Unsubmitted lab evidence draft |
| `craftolearn-offline-labs-v1` | Cache API | `src/utils/workbench.ts` | Offline lab asset caching |

---

## 4. Design System, Layout Shell, Footer Allowlist & Micro-Animations

### PCB Forest & Clean Lab Design Tokens (`src/index.css`)
- **Typography:** `Plus Jakarta Sans` (sans & display), `JetBrains Mono` (prices, IDs, code, `tabular-nums`), plus `Cinzel` and `Playfair Display` loaded in `index.html` for certificate typography.
- **V5/V6 Minimalist Hardware Store Palette (`@theme`):**
  - Primary Accent: `#0B5D2A` (`--color-pcb-primary`), Hover `#07421D`, Lime Accent `#4D9A1D`, Soft Mint `#EEF6F1`
  - Surfaces: `#FFFFFF` (`--color-pcb-bg`, `--color-pcb-card`), Input `#F6F7F6`, Hero Deep Forest `#082E17` → `#0B3D1F`
  - Borders: `#EAECEB` (hairline), Strong `#D6DCD8`
  - Text: Primary `#111613`, Secondary `#647068`, Muted `#8A948E`
  - Semantic: Rating `#F59E0B`, Discount `#FEE2E2` / `#DC2626`, Processing `#FEF3C7` / `#B45309`, Shipped `#DBEAFE` / `#1D4ED8`
- **Token Drift Finding (P2):** `:root` CSS variables (`src/index.css:71-88`) and compatibility aliases (`--color-cl-*`, `--color-ori-*`) still carry slightly older hex values (`#062C15`, `#E8F5EC`, `#F5F7F6`, `#E2E8E4`, `#111814`, `#5A655E`) vs. the V5/V6 `@theme` tokens (`#082E17`, `#EEF6F1`, `#FFFFFF`, `#EAECEB`, `#111613`, `#647068`). `index.html:21` also sets `theme-color` to `#062C15`.
- **Global Print Styles Quirk (P1):** `src/index.css:144-148` sets `@page { size: A4 landscape; margin: 0; }` globally for certificates, which also impacts printing portrait receipts/invoices on `/orders/:orderId`.

### Micro-Animations & Accessibility (`src/index.css:204-349`)
- `animate-marquee-smooth` (34s continuous horizontal ticker, hover/class pauseable)
- `skeleton-shimmer` (1.35s linear gradient shimmer on `#F2F4F3`)
- `animate-badge-pop` (320ms spring pop on cart badge updates)
- `animate-toast-in` (220ms slide-in)
- `animate-check-scale` (460ms scale-in check confirmation)
- `animate-fade-slide-in` (180ms subtle fade-slide entrance)
- Full `@media (prefers-reduced-motion: reduce)` override disabling all animations and collapsing transitions to `0.01ms`.

### Layout Shell & Footer Visibility
- **Global Components (`src/App.tsx:470-487`):** `Header` (re-export of `Navbar`), `NetworkStatusPill`, `<main>`, conditional `Footer`, `MobileMiniCartBar`, `MobileBottomNav`.
- **Footer Visibility Allowlist (`src/utils/storefront.ts` `shouldShowFooter`):** Renders `<Footer />` **only** when the normalized path is in `FOOTER_ALLOWED_EXACT_PATHS` (`/`, `/contact`, `/privacy`, `/terms`, `/shipping`, `/returns`, `/faq`, `/verify-certificate`) or starts with `/verify-certificate/`. Hidden on all storefront, checkout, learning, auth, account, and admin routes.
- **Unmounted Component:** `src/components/common/WhatsAppFab.tsx` exists and has unit tests for `shouldShowWhatsAppFab`, but is **never mounted** in `App.tsx`.

---

## 5. Dual Storefront, Search, Conversion Tools & Saved Addresses

### Dual Storefront Architecture
- **`/kits` (`KitsPage`):** Complete project kits (`product_type = 'kit'`). Purchasing a kit via a paid order unlocks its linked interactive Digital Lab.
- **`/parts` (`PartsPage`):** Individual components & spare parts (`product_type = 'part'`). Never unlock Digital Labs.
- **`/shop` (`ShopPage`):** Combined browseable catalog powered by stable `CatalogContext` with SWR caching (`cl_v6_catalog_swr_v1`, 3-min TTL) to prevent freezes and redundant fetches.

### Discovery & Conversion Components
- **Fuzzy Search:** `src/utils/search.ts` (unit-tested in `src/utils/search.test.ts`).
- **3-Tap "Find My Kit" Guided Picker:** Defined **inline** inside `src/pages/HomePage.tsx` (lines 419–794) — *NOT* at `src/components/home/FindMyKitModal.tsx` (a previous standalone path does not exist).
- **`SmartFreeShippingGauge` (`src/components/cart/SmartFreeShippingGauge.tsx`):**
  - Displays live progress toward `FREE_SHIPPING_THRESHOLD` (`src/utils/shipping.ts`).
  - Animates fill bar (`from-[#0B5D2A] to-[#4D9A1D]`) and switches to unlocked confirmation with `animate-check-scale`.
  - Recommends up to **4 in-stock spare parts priced ≤ ₹299** not already in the cart for 1-tap quick-add.
- **Cart Features (`src/pages/CartPage.tsx`):**
  - Selective item checkout checkboxes (`deselectedIds` state) with dynamic subtotal/MRP/coupon recalculation.
  - Persistent single-apply coupon box (`CouponBox` → `/api/coupons/validate`).
  - Stock over-quantity guard blocking checkout when `stock <= 0 || quantity > stock`.
  - **"Share with Parent"** button using `buildParentShareMessage` and `triggerShareWithParent` (`src/utils/shareParent.ts`).
  - Guest cart sign-in prompt preserving redirect (`buildAuthUrl('/login', '/checkout')`).

### Saved Addresses Single Source of Truth (`public.user_addresses`)
- **Backend:** `server/lib/addresses.ts` exposing 5 web endpoints (`/api/addresses*`) and 5 mobile endpoints (`/api/mobile/addresses*`).
- **Columns used by backend (`server/lib/addresses.ts`):** `id`, `user_id`, `label`, `custom_label`, `full_name`, `phone`, `alt_phone`, `address_line1`, `address_line2`, `landmark`, `city`, `state`, `pincode`, `delivery_instructions`, `latitude`, `longitude`, `formatted_map_address`, `is_default`, `created_at`, `updated_at`.
- **UX (`src/pages/CheckoutPage.tsx` + `src/components/address/*`):**
  - `AddressSelectorModal` & `AddressFormModal` with 3 entry actions: **Use Current Location (GPS)**, **Select on Map (Leaflet)**, **Add Address Manually**.
  - `GET /api/geo/reverse` & `GET /api/geo/search` proxy Nominatim + India Post with a 5-min LRU cache (max 500 entries, rate limit 40/min).
  - PIN-code serviceability validation via `checkShippingServiceability(pincode, BRAND.shippingScope)`.
  - `EditProfileTab.tsx` has zero legacy address form fields and links directly to Saved Addresses.

---

## 6. Checkout, Order Lifecycle & Unique-Paise UPI Payment Architecture

### End-to-End Unique-Paise UPI Flow

```mermaid
sequenceDiagram
  autonumber
  actor U as Student / Buyer
  participant FE as Web App (Checkout / Pay)
  participant BE as Express Server
  participant DB as Supabase Postgres + Realtime
  participant BR as Android UPI Bridge

  U->>FE: Confirm Saved Address & mode (upi_app | qr | utr)
  FE->>BE: GET /api/health (pre-flight MERCHANT_UPI_VPA check)
  FE->>BE: POST /api/orders/create (items, shippingAddress, couponCode)
  BE->>DB: Server-price items, verify stock/coupon, insert order (pending)
  FE->>BE: POST /api/payments/upi/initiate { orderId }
  BE->>DB: RPC create_locked_upi_session(...) [advisory lock]
  Note over DB: Live DB expected: minus-paise offset (₹0.01–₹0.99 off)<br/>DRIFT: supabase/schema.sql still uses PLUS-paise!
  DB-->>BE: { session_id, locked_amount_paise, upi_intent, expires_at }
  BE-->>FE: Locked session
  FE->>DB: Subscribe Realtime postgres_changes on public.upi_sessions
  U->>BR: Pays exact locked amount via GPay / PhonePe / Paytm / BHIM / FamPay
  BR->>BE: POST /api/webhooks/upi-bridge (raw body + HMAC-SHA256, utr may be null)
  BE->>DB: RPC verify_upi_webhook_payment(amount_paise, utr?, ...)
  DB->>DB: Match pending session → status='paid' → RPC finalize_paid_order(...)
  DB-->>FE: Realtime UPDATE event (status='paid')
  FE->>U: Auto-redirect to /order-confirmation/:orderId
  Note over U,DB: Fallback: POST /api/payments/upi/submit-utr (12-digit UTR)
  U->>BE: Manual UTR → auto-match unmatched_upi_credits OR status='manual_review'
```

### Payment Safeguards & Features
- **Pre-flight Health Gate (`CheckoutPage.tsx:199-213`):** Checks `/api/health` for `upiConfigured` before creating an order to avoid orphan unpaid orders when `MERCHANT_UPI_VPA` is missing or malformed.
- **Double-Submit Lock:** `submitLockRef` prevents duplicate order creation on rapid taps.
- **Raw Body HMAC Verification:** `POST /api/webhooks/payment` and `POST /api/webhooks/upi-bridge` mount raw body parsers **before** `express.json()` in `server.ts`.
- **FamPay `utr: null` Support:** `verify_upi_webhook_payment` (`supabase/schema.sql:966,1048`) accepts nullable `p_utr_number` and matches solely by exact integer `locked_amount_paise` within active session window.
- **Hybrid 12-Digit UTR Fallback:** `submit_manual_utr` validates `/^\d{12}$/`, blocks duplicate UTR claims, auto-matches any previously arrived `unmatched_upi_credits` row with exact `(utr_number, amount_paise)`, or queues the session into `manual_review` for 1-click Admin approve/reject (`admin_resolve_manual_utr`).
- **Stale Razorpay Copy & Unused Code (P1):** While checkout is 100% Unique-Paise UPI, **18 hits** of `Razorpay`/`razorpay` remain in `src/` (including `LearnPage.tsx:316,355,392`, `DirectKitOrderPage.tsx:620`, `ProjectDetailPage.tsx:342,372`, `AdminDashboardView.tsx:368`, `AdminOrdersView.tsx:636,644`, `PrivacyPage.tsx`, `ReturnsPage.tsx`, `TermsPage.tsx`, `orderService.ts`, `paymentService.ts`), plus `razorpay` package in `package.json`.

---

## 7. Learning Platform, Workbench Mode, Digital Labs & Certificates

### Strict Kit-Only Digital Lab Unlock
- **Order-time sanitization:** `server/lib/orders.ts` and `server/lib/orderLab.ts` enforce that only **kits** carry linked project lab identifiers; spare parts (`product_type = 'part'`) are stripped of lab entitlements.
- **SQL RPC gap (P0 hardening):** In `supabase/schema.sql:604`, `finalize_paid_order` checks:
  ```sql
  if v_order.user_id is not null and (v_project_slug is not null or v_item_type = 'project' or v_item->>'projectId' is not null) then
  ```
  It does **not** explicitly exclude `item_type = 'part'` or `product_type = 'part'`. Section B of `CRAFTOLEARN_DB_MASTER_AUDIT.sql` patches this guard.

### Workbench Mode & Offline Labs (`src/pages/LearnPage.tsx`, `src/utils/workbench.ts`)
- Partitioned `/learn` landing page into **UNLOCKED** (with progress bars, certificate badge modal trigger, offline-ready indicator) and **LOCKED** (with contextual states: `verification_pending`, `rejected`, `pending`, or unpurchased).
- **One-Tap Offline Save:** `saveLabForOffline(project)` / `removeOfflineSavedLab(slug)` store lab guides in `localStorage` (`cl_v6_offline_lab_*`) and cache media via Cache API (`craftolearn-offline-labs-v1`). When offline or fetch fails, `/learn/:slug` seamlessly renders the offline copy with a `Viewing Offline Copy` badge.
- **Wiring Checklist Persistence:** `cl_v6_wiring_checks_${projectKey}` remembers step-by-step wiring verification per project.

### Certificates (`server/lib/certificates.ts`)
- Admin issues (`POST /api/admin/certificates/issue`) and revokes (`POST /api/admin/certificates/revoke`) certificates.
- Public verification endpoint `GET /api/certificates/verify/:certId` (rate limit: 30/min).
- Certificate rendering (`src/components/certificate/CertificateTemplate.tsx`) exports printable A4 landscape PDF via `html2canvas` / `html-to-image` / `jspdf`.
- **Legacy Prefix Note (P2):** Certificate IDs still use legacy Origlena prefix **`ORI-CERT-YYYY-XXXXXX`** (`server/lib/certificates.ts:12`, `CertificateVerificationPage.tsx:107,298`, `certificateService.ts:217`, `tests/server.test.ts:167,169`).

---

## 8. Real-Time Notifications Engine & Supabase Storage Media Pipeline

### Real-Time Notifications Engine (V7)
- **Server Service (`server/lib/notifications.ts`):** Inserts into `public.user_notifications` with sanitized `action_url` and typed payload (`order`, `payment`, `shipping`, `lab`, `stock`, `promo`, `system`). Includes automatic helpers for paid orders, admin payment alerts, low-stock alerts (deduped via metadata check), and shipping status updates.
- **Client Provider (`src/context/NotificationContext.tsx`):**
  - Initial fetch: `GET /api/notifications?limit=40`.
  - Realtime subscription: `supabase.channel('user-notifications-${uid}').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'user_notifications', filter: 'user_id=eq.${uid}' })`.
  - Optimistic `markRead`, `markAllRead`, `removeNotification`.
  - Slide-in non-blocking toast (5.5s auto-dismiss) + optional native browser `Notification` when tab is hidden and permission is already granted.
  - **Icon Path Bug (P1):** `NotificationContext.tsx:109` sets `icon: '/logo-mark.png'`, while `index.html`, `Logo.tsx`, and `PageSkeleton.tsx` reference `/brand/logo-mark.png`.
- **Admin Broadcast Console (`src/components/admin/AdminNotificationsView.tsx`):** Broadcast to **All Users** or **Specific User (Email)** with type, optional `actionUrl`, title, body, and live Recent Notifications Log (`GET /api/admin/notifications/recent`).

### Supabase Storage Media Pipeline (V7)
| Bucket | Visibility | Max Size | Allowed MIME Types | Upload Path | Client / Server File |
|---|---|---|---|---|---|
| `catalog-media` | Public | 5 MB | `image/jpeg`, `image/png`, `image/webp`, `image/avif` | `{folder}/{ts}-{rand8}-{slug}.{ext}` (`products`, `kits`, `banners`, `labs`, `categories`, `misc`) | Server-assisted (`POST`/`DELETE /api/admin/upload` via `server/lib/storage.ts`) + browser WebP compression (`src/services/storageService.ts`, `ImageUploader.tsx`) |
| `student-uploads` | Private | 10 MB | Any file (submission evidence) | `{userId}/{subfolder}/{ts}-{safeName}` | Direct browser upload via authenticated Supabase client (`storageService.uploadStudentFile`, signed URL helper `getStudentSignedUrl`) |

- **Legacy Bucket Check:** Zero occurrences of `craftolearn-uploads` remain anywhere in the repo.
- **Env Var Drift (P2):** `src/services/storageService.ts:9` reads `VITE_SUPABASE_STUDENT_STORAGE_BUCKET`, which is **missing from `.env.example`** (only server-side `SUPABASE_STUDENT_STORAGE_BUCKET` is documented).

---

## 9. Admin Merchant Ops Console & AI Assistants

### Sidebar Navigation (`src/components/admin/AdminSidebar.tsx`)
Exactly **7 top-level tabs**:
1. `dashboard` — KPI overview & quick alerts (`AdminDashboardView.tsx`)
2. `orders` — Order management, status transitions, manual UTR review queue (`AdminOrdersView.tsx`)
3. `catalog` — Dual storefront products (`product_type: kit | part`) + `ImageUploader` (`catalog-media`)
4. `learning` — Projects, lessons, lab steps, certificates (`AdminLearningView.tsx`)
5. `storefront` — Banners, announcements, FAQs, site content (`AdminContentFaqView.tsx`)
6. `notifications` — Broadcast notifications & sent audit log (`AdminNotificationsView.tsx`)
7. `community-ops` — Coupons, feedback, reviews

### Admin AI Content Assistants (`@google/genai` — `gemini-2.5-flash`)
All 5 endpoints require Admin authentication and share `aiRateLimit` (20 req/min):
- `POST /api/admin/ai-generate-project-proposal`
- `POST /api/admin/ai-regenerate-section`
- `POST /api/admin/ai-generate-product`
- `POST /api/admin/ai-generate-project-kit`
- `POST /api/admin/ai-generate-project`

### Admin UX Hygiene Issue (P1)
**10 native browser `confirm()` calls** remain across 5 Admin views despite a custom modal component existing:
- `AdminContentFaqView.tsx`: lines 219, 238, 322, 390
- `AdminFeedbackView.tsx`: lines 69, 75
- `AdminLearningView.tsx`: lines 151, 289
- `AdminCouponsView.tsx`: line 75
- `AdminOrdersView.tsx`: line 61

---

## 10. Complete Backend API Reference (64 Endpoints)

### 10.1 Direct Express Routes in `server.ts` (41 Endpoints)

| # | Method | Path | Auth | Rate Limit / Notes | Source |
|---|---|---|---|---|---|
| 1 | `POST` | `/api/webhooks/payment` | HMAC-SHA256 | Raw body mounted before `express.json()` | `server.ts:783` |
| 2 | `POST` | `/api/webhooks/upi-bridge` | HMAC-SHA256 (`UPI_BRIDGE_SECRET`) | Raw body; supports `utr: null` (FamPay) | `server.ts:860` |
| 3 | `POST` | `/api/auth/sync-role` | Auth Bearer | Syncs user role | `server.ts:897` |
| 4 | `POST` | `/api/coupons/validate` | Public / Optional Auth | 25/min | `server.ts:957` |
| 5 | `GET` | `/api/addresses` | Auth Bearer | Lists `public.user_addresses` for user | `server.ts:1034` |
| 6 | `POST` | `/api/addresses` | Auth Bearer | Creates saved address (first auto-default) | `server.ts:1045` |
| 7 | `PATCH` | `/api/addresses/:id` | Auth Bearer | Updates owned address | `server.ts:1056` |
| 8 | `POST` | `/api/addresses/:id/default` | Auth Bearer | Sets single default address | `server.ts:1072` |
| 9 | `DELETE` | `/api/addresses/:id` | Auth Bearer | Deletes owned address | `server.ts:1087` |
| 10 | `GET` | `/api/geo/reverse` | Public | 40/min, Nominatim proxy + 5-min LRU cache | `server.ts:1103` |
| 11 | `GET` | `/api/geo/search` | Public | 40/min, Nominatim + India Post proxy | `server.ts:1121` |
| 12 | `POST` | `/api/orders/create` | Auth Bearer | Server-authoritative pricing & stock check | `server.ts:1134` |
| 13 | `POST` | `/api/payments/initiate` | Auth Bearer | Pluggable gateway session initiate | `server.ts:1154` |
| 14 | `GET` | `/api/payments/status/:sessionId` | Auth Bearer | Pluggable session status | `server.ts:1296` |
| 15 | `POST` | `/api/payments/mock-webhook` | Dev/Admin/Secret | Mock webhook tester | `server.ts:1370` |
| 16 | `POST` | `/api/payments/upi/initiate` | Auth Bearer | Calls `create_locked_upi_session` RPC | `server.ts:1429` |
| 17 | `GET` | `/api/payments/upi/status/:sessionId` | Auth Bearer | UPI session polling fallback | `server.ts:1499` |
| 18 | `POST` | `/api/payments/upi/submit-utr` | Auth Bearer | Calls `submit_manual_utr` RPC | `server.ts:1583` |
| 19 | `GET` | `/api/admin/upi/review-queue` | Admin Bearer | Lists `manual_review` & unmatched credits | `server.ts:1648` |
| 20 | `POST` | `/api/admin/upi/resolve` | Admin Bearer | Calls `admin_resolve_manual_utr` RPC | `server.ts:1750` |
| 21 | `POST` | `/api/payments/upi/simulate-bridge` | Admin + `ALLOW_UPI_SIMULATOR=true` | Simulates bridge webhook credit | `server.ts:1828` |
| 22 | `POST` | `/api/orders/track` | Public | 30/min, zero-PII order tracker | `server.ts:1899` |
| 23 | `POST` | `/api/admin/certificates/issue` | Admin Bearer | Issues `ORI-CERT-*` credential | `server.ts:1952` |
| 24 | `POST` | `/api/admin/certificates/revoke` | Admin Bearer | Revokes credential | `server.ts:1979` |
| 25 | `GET` | `/api/certificates/verify/:certId` | Public | 30/min | `server.ts:1999` |
| 26 | `GET` | `/api/notifications` | Auth Bearer | Fetches user notifications + unreadCount | `server.ts:2019` |
| 27 | `POST` | `/api/notifications/read-all` | Auth Bearer | Marks all user notifications read | `server.ts:2044` |
| 28 | `POST` | `/api/notifications/:id/read` | Auth Bearer | Marks single notification read | `server.ts:2061` |
| 29 | `DELETE` | `/api/notifications/:id` | Auth Bearer | Deletes owned notification | `server.ts:2082` |
| 30 | `POST` | `/api/admin/upload` | Admin Bearer | Uploads base64 image to `catalog-media` | `server.ts:2104` |
| 31 | `DELETE` | `/api/admin/upload` | Admin Bearer | Deletes image from `catalog-media` | `server.ts:2146` |
| 32 | `GET` | `/api/admin/notifications/recent` | Admin Bearer | Audit log of recent notifications | `server.ts:2167` |
| 33 | `POST` | `/api/admin/notifications/broadcast` | Admin Bearer | Broadcast to all users or single email | `server.ts:2190` |
| 34 | `POST` | `/api/admin/ai-generate-project-proposal` | Admin Bearer | `aiRateLimit` (20/min), `gemini-2.5-flash` | `server.ts:2293` |
| 35 | `POST` | `/api/admin/ai-regenerate-section` | Admin Bearer | `aiRateLimit` (20/min), `gemini-2.5-flash` | `server.ts:2579` |
| 36 | `POST` | `/api/admin/ai-generate-product` | Admin Bearer | `aiRateLimit` (20/min), `gemini-2.5-flash` | `server.ts:2644` |
| 37 | `POST` | `/api/admin/ai-generate-project-kit` | Admin Bearer | `aiRateLimit` (20/min), `gemini-2.5-flash` | `server.ts:2730` |
| 38 | `POST` | `/api/admin/ai-generate-project` | Admin Bearer | `aiRateLimit` (20/min), `gemini-2.5-flash` | `server.ts:2873` |
| 39 | `GET` | `/sitemap.xml` | Public | Dynamic XML sitemap (includes `/about`) | `server.ts:2890` |
| 40 | `GET` | `/robots.txt` | Public | Dynamic crawler directives | `server.ts:2937` |
| 41 | `GET` | `/api/health` | Public | Health + `upiConfigured` / `upiConfigIssue` | `server.ts:2949` |

### 10.2 Generic Store Router `/api/store` (`server/lib/storeRouter.ts` — 6 Endpoints)

| # | Method | Path | Auth & RBAC | Notes | Source |
|---|---|---|---|---|---|
| 42 | `GET` | `/api/store/:collection` | Policy-driven | Enforces `storePolicy.ts` allowlist (**18 collections**); **P2 note:** non-admin filter pulls `.limit(500)` rows and filters in memory | `storeRouter.ts:105` |
| 43 | `GET` | `/api/store/:collection/:id` | Policy-driven | Owner/admin or public-read collection | `storeRouter.ts:179` |
| 44 | `POST` | `/api/store/:collection` | Policy-driven | Admin or owner-create collection | `storeRouter.ts:236` |
| 45 | `PUT` | `/api/store/:collection/:id` | Policy-driven | Full update under policy | `storeRouter.ts:284` |
| 46 | `PATCH` | `/api/store/:collection/:id` | Policy-driven | Partial update under policy | `storeRouter.ts:353` |
| 47 | `DELETE` | `/api/store/:collection/:id` | Policy-driven | Delete under policy | `storeRouter.ts:466` |

### 10.3 Mobile API Router `/api/mobile` (`server/lib/mobileRouter.ts` — 17 Endpoints)
*(Full contract in Section 11 below; route numbers #48–#64.)*

---

## 11. Native Android Mobile API Contract (`/api/mobile/*`)

All 17 endpoints live in `server/lib/mobileRouter.ts` and are protected by `X-App-Key` (validated against `MOBILE_APP_API_KEY`, supporting key rotation) and `X-App-Version-Code` minimum-version gating (`MOBILE_MIN_VERSION_CODE`).

| # | Method | Path (under `/api/mobile`) | Auth | Description | Line |
|---|---|---|---|---|---|
| 48 | `GET` | `/bootstrap` | App Key | Returns app version metadata, `activeBaseUrl`, maintenance flag, support contact, release notes | `252` |
| 49 | `POST` | `/auth/login` | App Key | Supabase email/password sign-in | `329` |
| 50 | `POST` | `/auth/signup` | App Key | Account registration | `384` |
| 51 | `POST` | `/auth/refresh` | App Key | Refresh JWT session | `471` |
| 52 | `GET` | `/catalog` | App Key | Dual storefront catalog (`kits` & `parts`) | `514` |
| 53 | `GET` | `/orders` | App Key + Bearer | User orders list | `574` |
| 54 | `POST` | `/checkout` | App Key + Bearer | Server-priced order + locked UPI session (computes `discountPaise = max(0, baseAmountPaise - lockedAmountPaise)`) | `615` |
| 55 | `GET` | `/upi/status/:sessionId` | App Key + Bearer | UPI session status | `707` |
| 56 | `POST` | `/upi/utr` | App Key + Bearer | Submit 12-digit manual UTR | `766` |
| 57 | `GET` | `/addresses` | App Key + Bearer | List saved addresses | `833` |
| 58 | `POST` | `/addresses` | App Key + Bearer | Create saved address | `847` |
| 59 | `PATCH` | `/addresses/:id` | App Key + Bearer | Update saved address | `861` |
| 60 | `POST` | `/addresses/:id/default` | App Key + Bearer | Set default address | `880` |
| 61 | `DELETE` | `/addresses/:id` | App Key + Bearer | Delete saved address | `898` |
| 62 | `GET` | `/notifications` | App Key + Bearer | List notifications + unread count | `917` |
| 63 | `POST` | `/notifications/read-all` | App Key + Bearer | Mark all read | `943` |
| 64 | `POST` | `/notifications/:id/read` | App Key + Bearer | Mark single read | `963` |

- **Default Bootstrap Drift (P2):** `mobileRouter.ts:254` falls back to `https://unrealproject.vercel.app`, and defaults version metadata to V6 (`6.0.0`, code `8`) unless overridden via env vars.

---

## 12. Database Schema, RPCs, RLS, Storage Buckets & Drift Analysis

### Complete Table Inventory (25 Tables)

#### A. Present in `supabase/schema.sql` (23 Tables)
`users`, `products`, `projects`, `categories`, `orders`, `coupons`, `certificates`, `user_entitlements`, `user_progress`, `submissions`, `wishlists`, `feedback`, `faqs`, `announcements`, `hero_banners`, `site_content`, `digital_lab_sessions`, `lab_evidence`, `profiles`, `payment_sessions`, `webhook_events`, `upi_sessions`, `unmatched_upi_credits`.

#### B. Referenced in Live Code ONLY — **Missing from `supabase/schema.sql`** (2 Tables)
| Table | Referenced In | Status in `schema.sql` |
|---|---|---|
| `public.user_addresses` | `server/lib/addresses.ts` (all CRUD routes + mobile routes) | **Missing (P0 drift)** |
| `public.user_notifications` | `server/lib/notifications.ts`, `server.ts`, `mobileRouter.ts`, `NotificationContext.tsx` | **Missing (P0 drift)** |

### Functions & RPCs in `supabase/schema.sql` (8 Total)
- **Trigger functions (2):** `set_updated_at()`, `handle_new_auth_user()`
- **Service-role-only callable RPCs (6):**
  1. `finalize_paid_order(p_order_id text, p_session_id uuid, p_provider text, p_gateway_payment_id text, p_utr_number text)`
  2. `mark_payment_failed(p_order_id text, p_session_id uuid, p_provider text, p_reason text)`
  3. `create_locked_upi_session(p_order_id text, p_user_id text, p_upi_vpa text, p_merchant_name text, p_ttl_minutes integer)`
  4. `verify_upi_webhook_payment(p_amount_paise integer, p_utr_number text, p_sender_name text, p_sender_vpa text, p_source_app text, p_raw_payload jsonb)`
  5. `submit_manual_utr(p_session_id uuid, p_user_id text, p_utr_number text)`
  6. `admin_resolve_manual_utr(p_session_id uuid, p_action text, p_admin_note text)`

### RLS Policies in `supabase/schema.sql` (12 Total)
1. `public.products` :: `public_read_published_products`
2. `public.projects` :: `public_read_published_projects`
3. `public.categories` :: `public_read_categories`
4. `public.faqs` :: `public_read_faqs`
5. `public.announcements` :: `public_read_active_announcements`
6. `public.hero_banners` :: `public_read_active_banners`
7. `public.site_content` :: `public_read_site_settings`
8. `public.profiles` :: `profiles_select_own`
9. `public.profiles` :: `profiles_insert_own_student`
10. `public.profiles` :: `profiles_update_own_no_role_change`
11. `public.payment_sessions` :: `payment_sessions_select_own`
12. `public.upi_sessions` :: `upi_sessions_select_own`

### Realtime Publication & Storage Buckets
- **Realtime (`supabase_realtime`):** `schema.sql:775` adds `public.upi_sessions` only. `public.user_notifications` is **missing** from `schema.sql` (configured directly in live DB per V7).
- **Storage (`storage.buckets` / `storage.objects`):** Neither `catalog-media` nor `student-uploads` (nor their RLS policies) is defined in `supabase/schema.sql`.

### Critical Schema Drift Summary (`supabase/schema.sql` vs. Live V7 Backend)
1. **P0 — `create_locked_upi_session` uses PLUS-paise (`schema.sql:900,909`):** `v_locked_paise := v_base_paise + v_offset` instead of **minus-paise** (`v_base_paise - v_offset` with 60-minute cooldown). Running `schema.sql` fresh would overcharge buyers `+₹0.01..₹0.99` instead of granting the Instant UPI Discount expected by `mobileRouter.ts` and `PaymentSessionPage.tsx`.
2. **P0 — Missing tables `user_addresses` & `user_notifications`** in `schema.sql`.
3. **P0 — Missing column `products.product_type`** (`kit` | `part`) in `schema.sql`, required by `storePolicy.ts`.
4. **P0 — `finalize_paid_order` lab-unlock guard (`schema.sql:604`):** Does not explicitly reject `item_type = 'part'` / `product_type = 'part'`.
5. **P2 — Role enum naming mismatch:** `server/lib/storePolicy.ts` allows `'customer'|'educator'|'admin'` on `users.role`, while `public.profiles.role` uses `'student'|'customer'|'educator'|'admin'`.

> **Repair Artifact:** See `/CRAFTOLEARN_DB_MASTER_AUDIT.sql` (Section A read-only health/drift queries + Section B idempotent V7 repair schema).

---

## 13. Security Audit, Environment Variables Matrix (58 Keys), Testing & Build Pipeline

### Security Highlights
- **Strong Controls:**
  - Server-side pricing & stock validation on `/api/orders/create` and `/api/mobile/checkout`.
  - Raw-body HMAC-SHA256 verification on payment & UPI bridge webhooks.
  - All 6 payment/UPI RPCs are `security definer set search_path = public` with `execute` revoked from `public, anon, authenticated` and granted exclusively to `service_role`.
  - `pg_advisory_xact_lock` serializes concurrent paise-slot allocation & webhook matching.
  - `storage.ts` validates allowed MIME types, enforces 5 MB max, allowlists upload folders, and prevents path traversal (`..`, `\`).
  - Zero-PII public order tracking (`POST /api/orders/track`).
  - Rate limiters on coupons (25/min), geo proxy (40/min), order track (30/min), certificate verify (30/min), and admin AI (20/min).
- **Risks to Remediate:**
  - `ALLOW_UPI_SIMULATOR="true"` in `.env.example:61` (must be `"false"` in production).
  - `storeRouter.ts:125` fetches up to 500 rows before in-memory user filtering (read-amplification / scale risk).
  - Missing `public/` brand assets risk broken favicons/OG images/PDF logo.
  - No `strict: true` in `tsconfig.json`.

### Complete Environment Variables Matrix (58 Unique Keys — Zero Values Shown)

| Category | Variable Names |
|---|---|
| **Server Supabase (7)** | `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY` *(legacy fallback)*, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_ANON_KEY`, `SUPABASE_STORAGE_BUCKET`, `SUPABASE_STUDENT_STORAGE_BUCKET` |
| **Server Core & AI (10)** | `GEMINI_API_KEY`, `APP_URL`, `SITE_URL`, `ADMIN_EMAILS`, `SHIPPING_SCOPE`, `PORT`, `NODE_ENV`, `VERCEL`, `SKIP_SERVER_AUTOSTART`, `DISABLE_HMR` |
| **Payments & UPI (15)** | `PAYMENT_PROVIDER`, `WEBHOOK_SECRET`, `CUSTOM_GATEWAY_BASE_URL`, `CUSTOM_GATEWAY_API_KEY`, `CUSTOM_GATEWAY_WEBHOOK_SECRET`, `HYPERSWITCH_BASE_URL`, `HYPERSWITCH_API_KEY`, `HYPERSWITCH_WEBHOOK_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `MERCHANT_UPI_VPA`, `MERCHANT_NAME`, `UPI_BRIDGE_SECRET`, `ALLOW_UPI_SIMULATOR` |
| **Mobile API (9)** | `MOBILE_APP_API_KEY`, `MOBILE_MIN_VERSION_CODE`, `MOBILE_LATEST_VERSION_CODE`, `MOBILE_LATEST_VERSION_NAME`, `MOBILE_RELEASE_NOTES`, `MOBILE_APK_URL`, `MOBILE_MAINTENANCE_MODE`, `SUPPORT_EMAIL`, `WHATSAPP_NUMBER` |
| **Client Vite (17)** | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_ANON_KEY` *(fallback)*, `VITE_SUPABASE_STORAGE_BUCKET`, `VITE_SUPABASE_STUDENT_STORAGE_BUCKET` *(missing from `.env.example`!)*, `VITE_BRAND_NAME`, `VITE_LEGAL_BUSINESS_NAME`, `VITE_SUPPORT_EMAIL`, `VITE_SUPPORT_PHONE`, `VITE_WHATSAPP_NUMBER`, `VITE_REGISTERED_ADDRESS`, `VITE_REGISTERED_CITY`, `VITE_REGISTERED_STATE`, `VITE_GST_REGISTERED`, `VITE_GSTIN`, `VITE_SHIPPING_SCOPE`, `VITE_SITE_URL` |

### Automated Test Inventory
| File | Framework | Cases | Wired into `package.json`? |
|---|---|---|---|
| `tests/server.test.ts` | `node:test` (`describe`/`it`) | **34** tests (12 suites) | Yes (`npm run test:server`) |
| `src/utils/storefront.test.ts` | `node:test` (`test`) | **11** tests | No |
| `src/utils/addressFormat.test.ts` | `node:test` (`test`) | **4** tests | No |
| `src/utils/catalog.test.ts` | `node:test` (`test`) | **4** tests | No |
| `src/utils/search.test.ts` | `node:test` (`test`) | **2** tests | No |
| `src/utils/workbench.test.ts` | `node:test` (`test`) | **1** test | No |

> **Total:** 56 automated test cases across 6 files (22 frontend utility tests are not invoked by `npm run test:server`).

---

## 14. Prioritized Issues, Tech Debt & Launch Readiness Checklist

### P0 — Critical (Fix Before Fresh Deploy / Production Cutover)
- [ ] **Sync `supabase/schema.sql` with live V7 DB** using `CRAFTOLEARN_DB_MASTER_AUDIT.sql` (adds `user_addresses`, `user_notifications`, `products.product_type`, `catalog-media`/`student-uploads` buckets & RLS, `user_notifications` Realtime publication).
- [ ] **Switch `create_locked_upi_session` in `schema.sql` from plus-paise (`+`) to minus-paise (`-`)** with 60-min cooldown so fresh deploys grant the Instant UPI Discount instead of overcharging.
- [ ] **Harden `finalize_paid_order` RPC** to explicitly skip Digital Lab unlock when `item_type = 'part'` or `product_type = 'part'`.
- [ ] **Add missing `public/brand/logo-full.png` & `public/brand/logo-mark.png`** (no `public/` folder currently exists in repo; breaks OG/Twitter images, favicons, apple-touch-icon, PDF certificate logo).

### P1 — High (Fix Pre-Launch for Clean UX, Ops & Hygiene)
- [ ] **Fix notification icon path** in `src/context/NotificationContext.tsx:109` (`/logo-mark.png` → `/brand/logo-mark.png`).
- [ ] **Verify `ALLOW_UPI_SIMULATOR="false"`** in Vercel production env (currently `"true"` in `.env.example:61`).
- [ ] **Scope `@page { size: A4 landscape; margin: 0; }`** in `src/index.css:145` so printing Bill of Supply receipts on `/orders/:orderId` uses portrait A4.
- [ ] **Remove stale `Razorpay` copy & unused package** (18 hits across `src/`, incl. `LearnPage.tsx:316,355,392`, plus `razorpay` dep in `package.json` and `razorpayAdapter.ts`).
- [ ] **Replace 10 native `confirm()` calls** across 5 Admin views with `ConfirmModal.tsx`.
- [ ] **Mount or remove `WhatsAppFab.tsx`** (currently dead code despite unit tests).

### P2 — Medium (Polish & Maintainability)
- [ ] Add `VITE_SUPABASE_STUDENT_STORAGE_BUCKET` to `.env.example`.
- [ ] Align `:root` CSS variables in `src/index.css:71-88` and `theme-color` in `index.html:21` with V5/V6 `@theme` tokens.
- [ ] Decide whether `/about` should be in `shouldShowFooter` allowlist (currently in `/sitemap.xml` only).
- [ ] Move `@types/leaflet` and `@vitejs/plugin-react` from `dependencies` to `devDependencies` in `package.json`.
- [ ] Wire `src/utils/*.test.ts` (22 tests) into a `test:utils` / `test` script in `package.json`.
- [ ] Update `mobileRouter.ts:254` default `activeBaseUrl` & V6 fallback version metadata once `www.craftolearn.in` is finalized.
- [ ] Replace `storeRouter.ts:125` `.limit(500)` in-memory filtering with parameterized DB filtering for scale.
- [ ] Consider migrating certificate ID prefix from legacy `ORI-CERT-*` to `CL-CERT-*` (with backwards-compatible verification).
- [ ] Reconcile `users.role` (`customer`) vs. `profiles.role` (`student`) naming convention.
- [ ] Consider enabling `strict: true` incrementally in `tsconfig.json`.
- [ ] Optionally extract inline `FindMyKitModal` (`HomePage.tsx:419-794`) into its own module for reuse on `/kits` and `/projects`.

---

*End of Report — Generated from read-only inspection of CraftoLearn repository.*
