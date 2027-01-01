export interface SeoGuideLinkMeta {
  slug: string;
  path: string;
  categoryLabel: string;
}

/**
 * Lightweight guide link metadata used by global Footer and navigation so the
 * full 44KB guide article bodies in seoComparisonGuides.ts stay out of the
 * homepage entry bundle.
 */
export const SEO_GUIDE_LINKS: readonly SeoGuideLinkMeta[] = [
  {
    slug: 'arduino-uno-vs-esp32-which-kit-to-buy',
    path: '/guides/arduino-uno-vs-esp32-which-kit-to-buy',
    categoryLabel: 'Uno vs ESP32 Guide',
  },
  {
    slug: 'smart-auto-plant-watering-science-exhibition-guide',
    path: '/guides/smart-auto-plant-watering-science-exhibition-guide',
    categoryLabel: 'Plant Watering Guide',
  },
  {
    slug: 'ultrasonic-parking-assistant-guide-arduino-uno',
    path: '/guides/ultrasonic-parking-assistant-guide-arduino-uno',
    categoryLabel: 'Parking Sensor Guide',
  },
  {
    slug: 'science-exhibition-working-model-kits-india',
    path: '/guides/science-exhibition-working-model-kits-india',
    categoryLabel: 'Exhibition Kits Guide',
  },
  {
    slug: 'esp32-iot-mini-project-kits-guide',
    path: '/guides/esp32-iot-mini-project-kits-guide',
    categoryLabel: 'ESP32 IoT Guide',
  },
  {
    slug: 'beginner-electronics-components-checklist-india',
    path: '/guides/beginner-electronics-components-checklist-india',
    categoryLabel: 'Starter Checklist',
  },
] as const;

export function extractYouTubeVideoId(rawUrl?: string | null): string | null {
  const value = String(rawUrl || '').trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        const id = parsed.searchParams.get('v') || '';
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
      const match = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([a-zA-Z0-9_-]{11})(?:\/|$)/);
      return match ? match[1] : null;
    }
  } catch {
    return null;
  }
  return null;
}
