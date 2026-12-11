const TIMEZONE_CANONICAL_MAP: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
};

export function canonicalizeTimezone(tz?: string | null): string | null {
  if (!tz) return null;
  return TIMEZONE_CANONICAL_MAP[tz] || tz;
}

export function getDeviceTimezone(): string | null {
  try {
    const raw = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return canonicalizeTimezone(raw);
  } catch {
    return null;
  }
}
