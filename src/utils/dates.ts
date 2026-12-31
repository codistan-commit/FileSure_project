import { format, isValid, parseISO } from 'date-fns';
import type { DateFormatDetected } from '../types/intelligence';

export interface ParsedFilingDate {
  normalizedDate: string | null; // ISO YYYY-MM-DD
  format: DateFormatDetected;
  isValid: boolean;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1800 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const candidate = new Date(Date.UTC(year, month - 1, day));
  return (
    candidate.getUTCFullYear() === year &&
    candidate.getUTCMonth() === month - 1 &&
    candidate.getUTCDate() === day
  );
}

function toIso(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseFilingDate(raw: string | null | undefined): ParsedFilingDate {
  if (raw === null || raw === undefined || raw.trim() === '') {
    return { normalizedDate: null, format: 'MISSING', isValid: false };
  }
  const s = raw.trim();

  // YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const yr = Number(y);
    const mo = Number(m);
    const dy = Number(d);
    if (isValidCalendarDate(yr, mo, dy)) {
      return { normalizedDate: toIso(yr, mo, dy), format: 'ISO_YYYY_MM_DD', isValid: true };
    }
    return { normalizedDate: null, format: 'INVALID', isValid: false };
  }

  // DD/MM/YYYY
  const dmySlashMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (dmySlashMatch) {
    const [, d, m, y] = dmySlashMatch;
    const yr = Number(y);
    const mo = Number(m);
    const dy = Number(d);
    if (isValidCalendarDate(yr, mo, dy)) {
      return { normalizedDate: toIso(yr, mo, dy), format: 'DMY_SLASH', isValid: true };
    }
    return { normalizedDate: null, format: 'INVALID', isValid: false };
  }

  // DD-MM-YYYY
  const dmyDashMatch = /^(\d{2})-(\d{2})-(\d{4})$/.exec(s);
  if (dmyDashMatch) {
    const [, d, m, y] = dmyDashMatch;
    const yr = Number(y);
    const mo = Number(m);
    const dy = Number(d);
    if (isValidCalendarDate(yr, mo, dy)) {
      return { normalizedDate: toIso(yr, mo, dy), format: 'DMY_DASH', isValid: true };
    }
    return { normalizedDate: null, format: 'INVALID', isValid: false };
  }

  // YYYY/MM/DD
  const ymdSlashMatch = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(s);
  if (ymdSlashMatch) {
    const [, y, m, d] = ymdSlashMatch;
    const yr = Number(y);
    const mo = Number(m);
    const dy = Number(d);
    if (isValidCalendarDate(yr, mo, dy)) {
      return { normalizedDate: toIso(yr, mo, dy), format: 'YMD_SLASH', isValid: true };
    }
    return { normalizedDate: null, format: 'INVALID', isValid: false };
  }

  return { normalizedDate: null, format: 'INVALID', isValid: false };
}

export function formatDisplayDate(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Date unavailable';
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) return isoDate;
  return format(parsed, 'dd MMM yyyy');
}

export function getDateFormatLabel(fmt: DateFormatDetected): string {
  switch (fmt) {
    case 'ISO_YYYY_MM_DD':
      return 'YYYY-MM-DD (ISO)';
    case 'DMY_SLASH':
      return 'DD/MM/YYYY';
    case 'DMY_DASH':
      return 'DD-MM-YYYY';
    case 'YMD_SLASH':
      return 'YYYY/MM/DD';
    case 'MISSING':
      return 'Missing date';
    case 'INVALID':
      return 'Invalid date';
  }
}

/**
 * Parses Indian fiscal year string "YYYY-YY" (e.g. "2021-22") -> start year 2021.
 */
export function parseFinancialYearStart(fy: string | null | undefined): number | null {
  if (!fy) return null;
  const trimmed = fy.trim();
  const match = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const start = Number(match[1]);
  const endTwo = Number(match[2]);
  const expectedEndTwo = (start + 1) % 100;
  if (endTwo !== expectedEndTwo) return null;
  return start;
}

export function formatFinancialYearFromStart(startYear: number): string {
  const endTwo = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endTwo}`;
}

export function shortFyLabel(fy: string): string {
  return `FY ${fy}`;
}

export function daysBetweenIso(earlierIso: string, laterIso: string): number | null {
  const a = parseISO(earlierIso);
  const b = parseISO(laterIso);
  if (!isValid(a) || !isValid(b)) return null;
  const msPerDay = 86_400_000;
  return Math.round((b.getTime() - a.getTime()) / msPerDay);
}
