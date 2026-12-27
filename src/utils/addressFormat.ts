export function hasValidGpsCoords(
  addr?: { latitude?: number | null; longitude?: number | null } | null
): addr is { latitude: number; longitude: number } {
  return (
    Boolean(addr) &&
    typeof addr!.latitude === 'number' &&
    typeof addr!.longitude === 'number' &&
    Number.isFinite(addr!.latitude) &&
    Number.isFinite(addr!.longitude) &&
    addr!.latitude >= -90 &&
    addr!.latitude <= 90 &&
    addr!.longitude >= -180 &&
    addr!.longitude <= 180
  );
}

export function buildSafeGoogleMapsUrl(
  lat?: number | null,
  lng?: number | null
): string | null {
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return `https://www.google.com/maps?q=${encodeURIComponent(`${lat.toFixed(6)},${lng.toFixed(6)}`)}`;
}

export function formatAddressDisplayLabel(addr: {
  label?: string | null;
  customLabel?: string;
}): string {
  if (addr.label === 'Other' && addr.customLabel?.trim()) {
    return addr.customLabel.trim();
  }
  return addr.label || 'Home';
}

function cleanAddressSegment(value?: string | null): string {
  if (!value) return '';
  return value
    .replace(/\s*,\s*/g, ', ')
    .replace(/(?:,\s*){2,}/g, ', ')
    .replace(/^[\s,]+|[\s,]+$/g, '')
    .replace(/\s{2,}/g, ' ');
}

function endsWithCitySegment(segment: string, city: string): boolean {
  if (!segment || !city) return false;
  const lastCommaSegment = segment.split(',').pop()?.trim() || '';
  return lastCommaSegment.toLowerCase() === city.toLowerCase();
}

export function formatAddressOneLine(addr: {
  addressLine1: string;
  addressLine2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
}): string {
  const line1 = cleanAddressSegment(addr.addressLine1);
  const line2 = cleanAddressSegment(addr.addressLine2);
  const rawLandmark = cleanAddressSegment(addr.landmark);
  const landmarkPart = rawLandmark
    ? /^near\b/i.test(rawLandmark)
      ? rawLandmark
      : `Near ${rawLandmark}`
    : '';
  const city = cleanAddressSegment(addr.city);
  const state = cleanAddressSegment(addr.state);
  const pincode = cleanAddressSegment(addr.pincode);

  const primaryLocation = [line1, line2, landmarkPart].filter(Boolean);
  const citySourceCheck = line2 || line1;
  const lastSegment = primaryLocation[primaryLocation.length - 1] || '';

  const skipDuplicateCity =
    Boolean(city) &&
    (endsWithCitySegment(lastSegment, city) ||
      (!landmarkPart && endsWithCitySegment(citySourceCheck, city)));

  const regionParts = [skipDuplicateCity ? '' : city, state].filter(Boolean);
  const mainBody = [...primaryLocation, ...regionParts].filter(Boolean).join(', ');

  if (!pincode) {
    return mainBody;
  }
  return mainBody ? `${mainBody} - ${pincode}` : pincode;
}
