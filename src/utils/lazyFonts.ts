const CERT_FONTS_LINK_ID = 'craftolearn-certificate-fonts';
const MONO_FONT_LINK_ID = 'craftolearn-mono-font';

const CERT_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800;900&family=Great+Vibes&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,400;1,600&display=swap';

const MONO_FONT_HREF =
  'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&display=swap';

function injectStylesheetOnce(id: string, href: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = href;
  link.crossOrigin = 'anonymous';
  document.head.appendChild(link);
}

/**
 * Loads decorative certificate typography (Cinzel, Great Vibes, Playfair Display)
 * only when rendering certificate previews, verification pages, or PDF exports.
 */
export function loadCertificateFonts(): void {
  injectStylesheetOnce(CERT_FONTS_LINK_ID, CERT_FONTS_HREF);
}

/**
 * Loads JetBrains Mono lazily for code/spec/admin routes.
 */
export function loadMonoFont(): void {
  injectStylesheetOnce(MONO_FONT_LINK_ID, MONO_FONT_HREF);
}
