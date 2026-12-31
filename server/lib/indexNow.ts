import { CANONICAL_SITE_URL } from './siteUrl.js';

const SAFE_INDEXNOW_KEY_REGEX = /^[a-zA-Z0-9-]{8,128}$/;

export function getIndexNowKey(): string | null {
  const raw = String(process.env.INDEXNOW_KEY || '').trim();
  if (!raw || !SAFE_INDEXNOW_KEY_REGEX.test(raw)) {
    return null;
  }
  return raw;
}

export async function submitIndexNowUrls(urls: string[]): Promise<{
  submitted: boolean;
  count: number;
  reason?: string;
}> {
  const key = getIndexNowKey();
  if (!key) {
    return { submitted: false, count: 0, reason: 'INDEXNOW_KEY not configured' };
  }

  const origin = new URL(CANONICAL_SITE_URL);
  const validUrls = Array.from(
    new Set(
      (urls || [])
        .map((raw) => String(raw || '').trim())
        .filter((u) => {
          try {
            const parsed = new URL(u);
            return parsed.protocol === 'https:' && parsed.hostname === origin.hostname;
          } catch {
            return false;
          }
        })
    )
  ).slice(0, 100);

  if (validUrls.length === 0) {
    return { submitted: false, count: 0, reason: 'No canonical URLs to submit' };
  }

  try {
    const response = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: origin.hostname,
        key,
        keyLocation: `${CANONICAL_SITE_URL}/${key}.txt`,
        urlList: validUrls,
      }),
    });

    if (!response.ok) {
      return {
        submitted: false,
        count: validUrls.length,
        reason: `IndexNow responded with HTTP ${response.status}`,
      };
    }

    return { submitted: true, count: validUrls.length };
  } catch (err) {
    return {
      submitted: false,
      count: validUrls.length,
      reason: (err as Error)?.message || 'IndexNow request failed',
    };
  }
}
