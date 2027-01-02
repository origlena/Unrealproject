# CraftoLearn SEO & Web Update Plan

Last updated: 2027-01-02 (baseline synced with GitHub `main` `3a95047`)

## 1. Live & Search Console Audit Summary (2027-01-02)

- **Live site (`https://www.craftolearn.in`):**
  - Homepage `<title>`: `CraftoLearn — DIY Electronics Kits, Arduino & ESP32 India`.
  - `/kits`, `/parts`, `/guides`, and product pages emit unique titles (e.g., Plant Kit ₹999).
  - `/robots.txt` allows `/`, disallows private/admin/cart/checkout/account/orders/login routes, and lists `Sitemap: https://www.craftolearn.in/sitemap.xml`.
  - `/sitemap.xml` includes home, kits, parts, guides, shop, categories, products, and guides with `<lastmod>` timestamps where real dates exist.
  - `/llms.txt` exists for optional AI answer-engine discovery (updated in this pass for route/category/guide/product freshness).
- **Google Search Console (domain property):**
  - Indexed: **2** pages.
  - Not indexed: **8** pages (2 Discovered – currently not indexed, 1 Crawled – currently not indexed, 3 Alternate page with proper canonical tag, 2 Page with redirect).
  - Sitemap status: **Success** (75 discovered URLs; submitted Jan 1, last read Jan 2).
  - HTTPS: 11 valid.
  - Enhancements: Breadcrumbs 10 valid, Product snippets 8 valid, Merchant listings 8 valid.
  - Performance: 23 clicks over the last 3 months.
  - Brand visibility: `site:craftolearn.in "crafto learn"` already surfaces Home, About, Guides, and Kits.
- **Core diagnosis:** Foundational SEO basics are already working well. The primary bottleneck is **indexation / crawl prioritization and SSR-to-client consistency**, not missing basics.

## 2. What Was Already Correct (Left Untouched)

- Canonical host locked to `https://www.craftolearn.in` (query/tracking params stripped on canonical tags).
- `Organization` / `OnlineStore` JSON-LD includes `name: "CraftoLearn"`, `alternateName` (`Crafto Learn`, `CraftoLearn by Origlena`, etc.), logo, email, `contactPoint`, `sameAs: ["https://www.instagram.com/craftolearn"]`, shipping service, and 7-day DOA return policy.
- `WebSite` JSON-LD includes `SearchAction` targeting `/shop?q={search_term_string}` (which works natively in `ShopPage.tsx`).
- `Product` / `Offer` JSON-LD uses real INR price, availability, brand, shipping/return policy, and never fabricates `aggregateRating`, `review`, `gtin`, or `mpn` on `ProductDetailPage.tsx` or SSR.
- `/projects/:kit-slug` permanently **301**-redirects to canonical `/product/:kit-slug` preserving query strings, and sitemap lists kits only once under `/product/`.
- `robots.txt` allows public assets/feeds/pages, disallows private/transactional routes, and declares the canonical sitemap.
- Homepage renders visible SSR product/kit cards (kits first) replaced cleanly by React on mount.
- `/shop` SSR `ItemList` emits all published catalog items (kits first).
- Concept-image label remains removed; prices, policies, DB image URLs, and checkout/auth logic remain unchanged.
- Explicit `.js` extensions on relative value imports reachable from `api/index.ts` and `server.ts` for Vercel Node ESM compatibility.
- Hero and product main images already use `aspect-[4/3]` / explicit `width`+`height` and `fetchPriority="high"`; below-the-fold gallery/card images use `loading="lazy"`.

## 3. Changes Made in This Pass (Real Gaps Only)

1. **Removed fabricated MPN fallback on `ProjectDetailPage.tsx`:** Stopped passing `connectedProduct?.sku || project.sku || project.id` as `mpn` in Product JSON-LD so `mpn` is only emitted when real manufacturer data exists.
2. **Aligned `/parts` title & description intent (SSR + client):** Updated both `server/lib/seoHtml.ts` and `src/utils/seoManager.ts` to `Electronic Components, Boards & Sensors India | CraftoLearn` so titles accurately cover boards, sensors, motors, displays, breadboards, and spare parts (not just Arduino/ESP32 boards).
3. **Removed 20-item client `ItemList` cap on `/shop`:** Updated `applyCollectionStructuredData` in `src/utils/seoManager.ts` so client-hydrated `/shop` `ItemList` keeps all catalog items, matching SSR.
4. **Search/filter duplicate `noindex, follow` (SSR + client):** Added `noindex, follow` on `/shop`, `/kits`, and `/parts` when non-empty `q` or filter params (`category`, `price`, `inStock`, `saved`, `sort`) are present, while keeping canonical pointing to the clean base URL.
5. **Exact SSR ↔ client `FAQPage` parity:** Expanded `src/pages/FaqPage.tsx` fallback FAQs from 4 to 8 entries to match `DEFAULT_SERVER_FAQS` in `server/lib/seoHtml.ts` verbatim (including Instant UPI/no COD, dispatch/delivery timelines, ESP32-included Plant Kit, and Uno HC-SR04 no-level-shift FAQ).
6. **Refreshed `public/llms.txt`:** Added active part categories (`Sensors`, `Motors & Drivers`, `Breadboards & Wires`), all 6 canonical `/guides/<slug>` comparison/build guides, canonical `/product/<slug>` URLs for the 2 kits and 3 core boards with confirmed ₹ prices, alternate names, and confirmed policies (kept empty/excluded `/kits/robotics` and `/parts/displays-modules` out of static `llms.txt` per existing guard; dynamic `/llms.txt` automatically includes categories when active in DB).
7. **Visible breadcrumb parity:** Added compact, accessible `<nav aria-label="Breadcrumb">` navigation to `KitsPage`, `PartsPage`, `ShopPage`, and `ProductDetailPage` to match their existing `BreadcrumbList` JSON-LD (matching `GuidesPage` and `GuideDetailPage`).
8. **Expanded regression tests:** Added assertions in `tests/server.test.ts` covering canonical/OG/Twitter metadata, `Organization`/`OnlineStore` `alternateName` + `sameAs`, zero fake ratings/GTIN/MPN on Product JSON-LD, FAQ parity, `/parts` intent, `/shop?q=...` `noindex, follow` with clean canonical, sitemap exclusion of noindex/redirect duplicates, `robots.txt` sitemap line, and `public/llms.txt` canonical links.

## 4. Next 7 Days — Indexation & Monitoring Checklist

> **GSC Quota Note:** Google Search Console's **Request Indexing** tool has a strict daily per-property quota (typically ~10–12 URLs/day). Prioritize high-intent commercial and hub URLs first. Resubmitting the sitemap does **not** guarantee immediate indexing—Google prioritizes pages based on internal links, crawl history, and unique content value.

### Priority URL Inspection / Request Indexing Queue
1. `https://www.craftolearn.in/` (Home)
2. `https://www.craftolearn.in/kits` (Kits hub)
3. `https://www.craftolearn.in/parts` (Components, boards & sensors hub)
4. `https://www.craftolearn.in/guides` (Build guides hub)
5. `https://www.craftolearn.in/product/smart-auto-plant-watering-system-kit` (₹999 flagship kit)
6. `https://www.craftolearn.in/product/smart-ultrasonic-parking-assistant-arduino-uno` (₹1,199 flagship kit)
7. `https://www.craftolearn.in/guides/arduino-uno-vs-esp32-which-kit-to-buy`
8. `https://www.craftolearn.in/guides/smart-auto-plant-watering-science-exhibition-guide`
9. `https://www.craftolearn.in/guides/ultrasonic-parking-assistant-guide-arduino-uno`
10. `https://www.craftolearn.in/product/arduino-uno-r3-microcontroller-board` (₹399 core board)

### Daily Checks
- Verify the **2 Discovered – currently not indexed** and **1 Crawled – currently not indexed** URLs in GSC after requesting indexing.
- Confirm the **3 Alternate page with proper canonical tag** and **2 Page with redirect** entries correspond to expected legacy `/projects/<kit-slug>` or `/products/<slug>` URLs (no accidental redirects on live canonical pages).
- Spot-check **Enhancements → Breadcrumbs, Product snippets, Merchant listings** remain error-free.
- Link directly to `/kits`, `/guides`, and top kit `/product/` pages from Instagram (`https://www.instagram.com/craftolearn`) bio/highlights and keep About/guide cross-links clean.

## 5. Next 30 Days — Growth & Readiness Plan

- **Content & guide expansion:** Publish focused student-intent guides (e.g., ESP32 vs ESP8266 NodeMCU, L298N vs L293D motor driver wiring, DHT11 vs DHT22 accuracy, science exhibition viva checklist) linking bidirectionally to in-stock `/product/` items and `/parts/` categories.
- **Category depth:** Enrich product descriptions, specs, and box contents in Supabase (especially aligning `smart-auto-plant-watering-system-kit` DB fields to confirm ESP32 is included and aligning `category_name` values with canonical primary categories).
- **Performance & Core Web Vitals:** Review field/lab LCP, CLS, and INP on mobile for Home, `/kits`, `/parts`, and top `/product/` pages; replace heavy/missing product photography with clean compressed real photos in DB/admin when ready.
- **Merchant Center readiness:** Confirm `https://www.craftolearn.in/api/feeds/google-merchant.xml` stays valid in Google Merchant Center, monitor image diagnostics, and keep `identifier_exists=no` until real manufacturer GTIN/MPNs exist.
- **Backlinks & brand mentions:** Earn authentic references from school robotics clubs, ATL lab pages, GitHub sample-code repos, YouTube build demos, and student project write-ups pointing to canonical `www.craftolearn.in` guides and kits.
- **Honest review collection:** Encourage verified buyers to submit feedback via `/feedback` (never fabricate ratings or reviews; `aggregateRating` emits automatically only once real approved reviews exist).
- **Monthly GSC query review:** Compare impressions, CTR, and average position across branded (`craftolearn`, `crafto learn`) and non-branded (`arduino kit india`, `esp32 project kit`, `science exhibition kit`) queries; tune titles/descriptions only where CTR lags impressions.

## 6. DB / Admin-Only Follow-Ups (Not Code-Masked)

- **`products` row `smart-auto-plant-watering-system-kit` (and alias `smart-auto-plant-watering-kit`):** Confirm `category_name` = `ESP32 & IoT Kits`, and confirm `boxContents` / `includedItems`, `description`, `shortDescription`, and `specs` explicitly include the **ESP32 development board (3.3V logic, Wi-Fi/BLE)**.
- **`projects` row `smart-auto-plant-watering-system-kit`:** Ensure `title`, `description`, `components` (BOM), and step copy consistently reference **ESP32** (not Uno / "add your own").
- **`faqs` table (if populated in live Supabase):** Ensure no row omits ESP32 from the Plant Kit, claims Uno needs level shifting for HC-SR04 Echo, or mentions unconfirmed COD/phone/hours/refund-timeline terms.
- **`products.category_name` alignment:** Verify DB `category_name` matches canonical primary categories (e.g., `active-buzzer` → `Displays & Modules`, `relay-module-1ch-5v` → `Motors & Drivers`, `rgb-led-module` / `led-kit` → `Breadboards & Wires`).
