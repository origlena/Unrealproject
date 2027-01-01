import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

const HERO_FILES = [
  { name: 'hero-banner-mobile-480.avif', maxBytes: 25_000 },
  { name: 'hero-banner-mobile-480.webp', maxBytes: 35_000 },
  { name: 'hero-banner-mobile-720.avif', maxBytes: 35_000 },
  { name: 'hero-banner-mobile-720.webp', maxBytes: 45_000 },
  { name: 'hero-banner-desktop-960.avif', maxBytes: 40_000 },
  { name: 'hero-banner-desktop-960.webp', maxBytes: 55_000 },
];

describe('Hero image LCP & final QA guardrails', () => {
  it('ships all responsive local hero variants within mobile byte budgets', () => {
    for (const file of HERO_FILES) {
      const fullPath = path.join(ROOT, 'public', 'assets', 'hero', file.name);
      assert.equal(fs.existsSync(fullPath), true, `Missing hero asset: ${file.name}`);
      const stat = fs.statSync(fullPath);
      assert.ok(stat.size > 2_000, `${file.name} appears unexpectedly empty (${stat.size}B)`);
      assert.ok(
        stat.size <= file.maxBytes,
        `${file.name} exceeds byte budget (${stat.size}B > ${file.maxBytes}B)`
      );
    }
  });

  it('preloads viewport-scoped AVIF hero variants and preconnects to Supabase storage', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.match(html, /rel="preconnect"\s+href="https:\/\/zwxjfvccfyngxillqdwu\.supabase\.co"/);
    assert.match(html, /media="\(max-width: 1023px\)"[\s\S]*hero-banner-mobile-480\.avif/);
    assert.match(html, /media="\(min-width: 1024px\)"[\s\S]*hero-banner-desktop-960\.avif/);
    assert.match(html, /fetchpriority="high"/);
  });

  it('uses light fallback backgrounds instead of dark #0F172A blanks on hero containers', () => {
    const carousel = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'home', 'HomeBannerCarousel.tsx'),
      'utf8'
    );
    const home = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'HomePage.tsx'), 'utf8');
    assert.doesNotMatch(carousel, /clay-card bg-\[#0F172A\]/);
    assert.doesNotMatch(carousel, /overflow-hidden bg-\[#0F172A\]/);
    assert.match(carousel, /bg-gradient-to-br from-\[#EFF6FF\]/);
    assert.match(carousel, /fetchPriority=\{idx === 0 \? 'high' : 'auto'\}/);
    assert.match(carousel, /avifMobileSrcSet/);
    assert.match(carousel, /DEFAULT_PRIMARY_BANNER/);

    assert.doesNotMatch(home, /aspect-\[4\/3\] w-full bg-\[#0F172A\]/);
    assert.match(home, /aspect-\[4\/3\] w-full bg-gradient-to-br from-\[#EFF6FF\]/);
  });

  it('positions product page sticky mobile bar cleanly above the 62px bottom nav', () => {
    const productPage = fs.readFileSync(
      path.join(ROOT, 'src', 'pages', 'ProductDetailPage.tsx'),
      'utf8'
    );
    assert.match(productPage, /bottom-\[calc\(62px\+env\(safe-area-inset-bottom\)\)\]/);
    assert.doesNotMatch(productPage, /bottom-\[60px\]/);
  });
});
