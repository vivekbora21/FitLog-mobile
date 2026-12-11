// Date & display helpers shared by the tab screens.

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayDateKey(): string {
  return toDateKey(new Date());
}

export function compareDateKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Consecutive-day logging streak, counted backward from the most recent day
 * the user had a chance to log (today, or yesterday if today isn't logged yet).
 * `isLogged` reports whether a given date key counts as "logged" for the metric.
 */
export function computeLoggingStreak(isLogged: (dateKey: string) => boolean): number {
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!isLogged(toDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (isLogged(toDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function formatDateKey(key: string, options: Intl.DateTimeFormatOptions): string {
  return parseDateKey(key).toLocaleDateString('en-US', options);
}

export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return 'Late night grind';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getInitials(name?: string | null): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** "Today", "Yesterday", "Mon", or "Sep 12" depending on distance from now. */
export function formatRelativeDay(iso?: string | null): string {
  if (!iso) return 'Past session';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const today = todayDateKey();
    if (iso === today) return 'Today';
    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    if (iso === toDateKey(yest)) return 'Yesterday';
    const d = parseDateKey(iso);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const diffDays = Math.round((startOfToday.getTime() - d.getTime()) / 86_400_000);
    if (diffDays > 1 && diffDays < 7) return d.toLocaleDateString('en-US', { weekday: 'long' });
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  const date = new Date(iso);
  if (isNaN(date.getTime())) return 'Past session';

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfDate = new Date(date);
  startOfDate.setHours(0, 0, 0, 0);
  const diffDays = Math.round((startOfToday.getTime() - startOfDate.getTime()) / 86_400_000);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays > 1 && diffDays < 7) return date.toLocaleDateString('en-US', { weekday: 'long' });
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDuration(seconds?: number | null): string | null {
  if (!seconds || seconds <= 0) return null;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function humanize(value?: string | null): string {
  if (!value) return '';
  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Compact training volume: "850 kg", "12.4 t". */
export function formatVolume(kg?: number | null): string {
  if (!kg || kg <= 0) return '0 kg';
  if (kg >= 10_000) return `${(kg / 1000).toFixed(1)} t`;
  return `${Math.round(kg).toLocaleString()} kg`;
}

/** Parses a "YYYY-MM-DD" key as a local-time date (Date's own parser would treat it as UTC). */
export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Returns the Monday date key ("YYYY-MM-DD") for the week containing `dateKey`. */
export function mondayKey(dateKey: string): string {
  const d = parseDateKey(dateKey.slice(0, 10));
  const dow = d.getDay();
  d.setDate(d.getDate() + (dow === 0 ? -6 : 1 - dow));
  return toDateKey(d);
}

export function formatRest(seconds?: number | null, style: 'short' | 'label' = 'short'): string {
  if (!seconds || seconds < 60) {
    const s = seconds || 0;
    return style === 'label' ? `rest ${s}s` : `${s}s`;
  }
  const minutes = Math.round(seconds / 60);
  return style === 'label' ? `rest ${minutes} min` : `${minutes}m`;
}

export function shiftDateKey(key: string, days: number): string {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

export function isValidDateKey(key?: string | null): key is string {
  return !!key && /^\d{4}-\d{2}-\d{2}$/.test(key) && !isNaN(parseDateKey(key).getTime());
}

/** "Today", "Yesterday", or "Mon, Sep 22" for a date key. */
export function formatDayLabel(key: string): string {
  const todayKey = toDateKey(new Date());
  if (key === todayKey) return 'Today';
  if (key === shiftDateKey(todayKey, -1)) return 'Yesterday';
  return parseDateKey(key).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/** Loose numeric parse for text inputs; empty or invalid input yields null. */
export function parseNumberInput(value: string): number | null {
  const n = parseFloat(value.replace(',', '.'));
  return isNaN(n) ? null : n;
}

export interface ProgramDayDateInfo {
  dateKey: string;
  formattedShort: string; // e.g. "10 Sep"
  formattedFull: string;  // e.g. "Wed, 10 Sep"
  weekday: string;        // e.g. "Wed"
  dayOfMonth: number;     // e.g. 10
  monthShort: string;     // e.g. "Sep"
}

/** Given program start date (YYYY-MM-DD) and a day number (1-indexed), returns date details */
export function getProgramDayDate(startDateStr: string | null | undefined, dayNumber: number): ProgramDayDateInfo | null {
  if (!startDateStr || !isValidDateKey(startDateStr) || !dayNumber || dayNumber < 1) return null;
  const d = parseDateKey(startDateStr);
  d.setDate(d.getDate() + (dayNumber - 1));
  const dateKey = toDateKey(d);
  const formattedShort = d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  const formattedFull = d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
  const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
  const dayOfMonth = d.getDate();
  const monthShort = d.toLocaleDateString('en-US', { month: 'short' });
  return { dateKey, formattedShort, formattedFull, weekday, dayOfMonth, monthShort };
}

/** Given a date key and program start date, returns the program day number (1-indexed) if within duration */
export function getDateProgramDayNumber(startDateStr: string | null | undefined, dateKey: string, durationDays: number = 30): number | null {
  if (!startDateStr || !isValidDateKey(startDateStr) || !isValidDateKey(dateKey)) return null;
  const start = parseDateKey(startDateStr);
  const target = parseDateKey(dateKey);
  const diffDays = Math.round((target.getTime() - start.getTime()) / 86_400_000);
  const dayNum = diffDays + 1;
  if (dayNum >= 1 && dayNum <= durationDays) return dayNum;
  return null;
}

/** Calculates age in years from YYYY-MM-DD string */
export function calculateAge(dobStr?: string | null): number | null {
  if (!dobStr || !isValidDateKey(dobStr)) return null;
  const [y, m, d] = dobStr.split('-').map(Number);
  const birthDate = new Date(y, (m || 1) - 1, d || 1);
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age >= 0 && age < 130 ? age : null;
}

/** Backs a manually-entered age into an approximate YYYY-MM-DD birth date (Jan 1 of the
 * implied birth year), for persisting to a profile that only stores `date_of_birth`. */
export function dateOfBirthFromAge(ageYears: number): string {
  return `${new Date().getFullYear() - ageYears}-01-01`;
}

/** Formats YYYY-MM-DD into "15 May 1998" */
export function formatDobDisplay(dobStr?: string | null): string {
  if (!dobStr || !isValidDateKey(dobStr)) return '--';
  const d = parseDateKey(dobStr);
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** BMI = weight(kg) / height(m)^2, rounded to 1 decimal place. */
export function calculateBMI(weightKg?: number | null, heightCm?: number | null): number | null {
  if (!weightKg || !heightCm) return null;
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  return Number.isFinite(bmi) ? Math.round(bmi * 10) / 10 : null;
}

type BMITone = 'cyan' | 'success' | 'amber' | 'error';

/** Standard WHO adult BMI bands, each mapped to a theme color tone. */
export function getBMICategory(bmi: number): { label: string; tone: BMITone } {
  if (bmi < 18.5) return { label: 'Underweight', tone: 'cyan' };
  if (bmi < 25) return { label: 'Normal', tone: 'success' };
  if (bmi < 30) return { label: 'Overweight', tone: 'amber' };
  return { label: 'Obese', tone: 'error' };
}
