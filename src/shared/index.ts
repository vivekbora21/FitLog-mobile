export * from './types';

// Shared utility helpers
export const formatNumber = (value: number | null | undefined, fallback: string = '--'): string => {
  if (value == null || isNaN(value)) return fallback;
  return Math.round(value).toLocaleString();
};

export const formatDecimal = (value: number | null | undefined, decimals: number = 1, fallback: string = '--'): string => {
  if (value == null || isNaN(value)) return fallback;
  return value.toFixed(decimals);
};

export const calculateMacroPercentage = (consumed: number, target: number): number => {
  if (!target || target <= 0) return 0;
  return Math.min(100, Math.round((consumed / target) * 100));
};

/** Formats a Date into local YYYY-MM-DD date key without UTC shift. */
export const toLocalDateKey = (date: Date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/** Parses a local YYYY-MM-DD string into a local Date without UTC shift. */
export const parseLocalDateKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

export * from './contracts';
