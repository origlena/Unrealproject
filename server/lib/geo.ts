export interface GeoLocationResult {
  latitude: number;
  longitude: number;
  localityTitle: string;
  addressLine2: string;
  city: string;
  state: string;
  pincode: string;
  formattedMapAddress: string;
  countryCode: string;
}

export interface GeoSearchSuggestion {
  displayName: string;
  localityTitle: string;
  lat: number;
  lng: number;
  pincode: string;
  city: string;
  state: string;
  addressLine2: string;
}

export type GeoFetcher = (
  url: string,
  init?: RequestInit
) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

const NOMINATIM_ORIGIN = 'https://nominatim.openstreetmap.org';
const INDIA_POST_ORIGIN = 'https://api.postalpincode.in';
const GEO_USER_AGENT = 'CraftoLearn-Store/1.0';
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;

const reverseGeoCache = new Map<string, { expiresAt: number; data: GeoLocationResult }>();

export function parseCoordinates(
  latRaw: unknown,
  lngRaw: unknown
): { ok: true; lat: number; lng: number } | { ok: false; error: string } {
  if (latRaw === undefined || latRaw === null || latRaw === '' || lngRaw === undefined || lngRaw === null || lngRaw === '') {
    return { ok: false, error: 'Both lat and lng query parameters are required.' };
  }

  const lat = Number(latRaw);
  const lng = Number(lngRaw);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return { ok: false, error: 'Invalid latitude. Must be a number between -90 and 90.' };
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return { ok: false, error: 'Invalid longitude. Must be a number between -180 and 180.' };
  }

  return { ok: true, lat, lng };
}

function cleanPincode(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  return /^\d{6}$/.test(digits) ? digits : '';
}

function dedupeJoin(parts: Array<string | undefined | null>): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const clean = String(part ?? '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out.join(', ');
}

export function normalizeNominatimAddress(
  raw: Record<string, any> | null | undefined,
  fallbackLat?: number,
  fallbackLng?: number
): GeoLocationResult {
  const addr = raw && typeof raw.address === 'object' && raw.address ? raw.address : {};

  const road = String(addr.road || addr.pedestrian || addr.residential || addr.footway || '').trim();
  const neighbourhood = String(
    addr.neighbourhood || addr.suburb || addr.quarter || addr.hamlet || addr.locality || ''
  ).trim();
  const village = String(addr.village || '').trim();
  const addressLine2 = dedupeJoin([road, neighbourhood || village]).slice(0, 200);

  const city = String(
    addr.city ||
      addr.town ||
      addr.municipality ||
      addr.county ||
      addr.state_district ||
      addr.city_district ||
      village ||
      ''
  )
    .replace(/\s+District$/i, '')
    .trim()
    .slice(0, 100);

  const state = String(addr.state || '').trim().slice(0, 100);
  const pincode = cleanPincode(addr.postcode);
  const formattedMapAddress = String(raw?.display_name || '').trim().slice(0, 320);

  const localityTitle = String(
    neighbourhood || road || village || city || state || raw?.name || 'Pinned Location'
  )
    .trim()
    .slice(0, 100);

  const latParsed = Number(raw?.lat ?? fallbackLat ?? 0);
  const lngParsed = Number(raw?.lon ?? fallbackLng ?? 0);

  return {
    latitude: Number.isFinite(latParsed) ? Number(latParsed.toFixed(7)) : 0,
    longitude: Number.isFinite(lngParsed) ? Number(lngParsed.toFixed(7)) : 0,
    localityTitle,
    addressLine2,
    city,
    state,
    pincode,
    formattedMapAddress,
    countryCode: String(addr.country_code || '').toLowerCase(),
  };
}

export function normalizeNominatimSearchResult(raw: Record<string, any>): GeoSearchSuggestion | null {
  const lat = Number(raw?.lat);
  const lng = Number(raw?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  const normalized = normalizeNominatimAddress(raw, lat, lng);
  if (!normalized.formattedMapAddress) return null;

  return {
    displayName: normalized.formattedMapAddress,
    localityTitle: normalized.localityTitle,
    lat: Number(lat.toFixed(7)),
    lng: Number(lng.toFixed(7)),
    pincode: normalized.pincode,
    city: normalized.city,
    state: normalized.state,
    addressLine2: normalized.addressLine2,
  };
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
  headers: Record<string, string>,
  fetcher: GeoFetcher
): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetcher(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw Object.assign(new Error(`Upstream geocoding service returned ${res.status}.`), {
        status: res.status === 429 ? 429 : 502,
      });
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function enrichFromIndiaPost(
  base: GeoLocationResult,
  fetcher: GeoFetcher
): Promise<GeoLocationResult> {
  if (!base.pincode || !/^\d{6}$/.test(base.pincode)) return base;

  try {
    const url = `${INDIA_POST_ORIGIN}/pincode/${encodeURIComponent(base.pincode)}`;
    const payload = await fetchJsonWithTimeout(
      url,
      2500,
      { Accept: 'application/json' },
      fetcher
    );
    const first = Array.isArray(payload) ? payload[0] : null;
    const office = first?.Status === 'Success' && Array.isArray(first.PostOffice) ? first.PostOffice[0] : null;
    if (!office) return base;

    return {
      ...base,
      city: String(office.District || base.city || '').trim().slice(0, 100),
      state: String(office.State || base.state || '').trim().slice(0, 100),
    };
  } catch {
    // India Post enrichment is best-effort with a 2.5s cap.
    return base;
  }
}

function getCacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

function readReverseCache(key: string): GeoLocationResult | null {
  const hit = reverseGeoCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    reverseGeoCache.delete(key);
    return null;
  }
  return hit.data;
}

function writeReverseCache(key: string, data: GeoLocationResult) {
  if (reverseGeoCache.size >= CACHE_MAX_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of reverseGeoCache.entries()) {
      if (now > v.expiresAt) reverseGeoCache.delete(k);
    }
    if (reverseGeoCache.size >= CACHE_MAX_ENTRIES) {
      const oldestKey = reverseGeoCache.keys().next().value;
      if (oldestKey) reverseGeoCache.delete(oldestKey);
    }
  }
  reverseGeoCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data,
  });
}

export function clearGeoCache() {
  reverseGeoCache.clear();
}

export async function reverseGeocode(
  lat: number,
  lng: number,
  options: { fetcher?: GeoFetcher; skipCache?: boolean } = {}
): Promise<GeoLocationResult> {
  const cacheKey = getCacheKey(lat, lng);
  if (!options.skipCache) {
    const cached = readReverseCache(cacheKey);
    if (cached) return cached;
  }

  const fetcher: GeoFetcher = options.fetcher || (fetch as GeoFetcher);
  const url = new URL('/reverse', NOMINATIM_ORIGIN);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('lat', String(lat));
  url.searchParams.set('lon', String(lng));
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('zoom', '18');

  const raw = await fetchJsonWithTimeout(
    url.toString(),
    4500,
    {
      Accept: 'application/json',
      'User-Agent': GEO_USER_AGENT,
    },
    fetcher
  );

  let normalized = normalizeNominatimAddress(raw, lat, lng);
  if (!normalized.countryCode || normalized.countryCode === 'in') {
    normalized = await enrichFromIndiaPost(normalized, fetcher);
  }

  if (!options.skipCache) {
    writeReverseCache(cacheKey, normalized);
  }
  return normalized;
}

export async function searchPlaces(
  query: string,
  options: { fetcher?: GeoFetcher } = {}
): Promise<GeoSearchSuggestion[]> {
  const cleanQuery = String(query ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

  if (cleanQuery.length < 2) {
    throw Object.assign(new Error('Search query must be at least 2 characters.'), { status: 400 });
  }

  const fetcher: GeoFetcher = options.fetcher || (fetch as GeoFetcher);
  const url = new URL('/search', NOMINATIM_ORIGIN);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('countrycodes', 'in');
  url.searchParams.set('limit', '5');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('q', cleanQuery);

  const raw = await fetchJsonWithTimeout(
    url.toString(),
    4500,
    {
      Accept: 'application/json',
      'User-Agent': GEO_USER_AGENT,
    },
    fetcher
  );

  if (!Array.isArray(raw)) return [];
  const results: GeoSearchSuggestion[] = [];
  for (const item of raw) {
    const parsed = normalizeNominatimSearchResult(item);
    if (parsed) results.push(parsed);
    if (results.length >= 5) break;
  }
  return results;
}
