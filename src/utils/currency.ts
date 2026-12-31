import type { MonetaryUnit } from '../types/intelligence';

export const UNIT_TO_INR: Record<MonetaryUnit, number> = {
  rupees: 1,
  lakhs: 100_000,
  crores: 10_000_000,
};

/**
 * Convert a monetary value from its source unit into exact rounded INR rupees.
 * Rounding eliminates IEEE-754 drift (e.g. 6.38 * 1e7 -> 63800000).
 */
export function normalizeToInr(value: number, unit: MonetaryUnit): number {
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid monetary value: ${String(value)}`);
  }
  const factor = UNIT_TO_INR[unit];
  // Scale to 2 decimals of a rupee precision then round to integer rupee
  // (financial statements here are reported in whole rupees or 2-decimal lakhs/crores)
  return Math.round((value * factor + Number.EPSILON) * 100) / 100;
}

export function inrToLakhs(inr: number): number {
  return Math.round((inr / 100_000) * 10000) / 10000;
}

export function inrToCrores(inr: number): number {
  return Math.round((inr / 10_000_000) * 10000) / 10000;
}

export function formatInrInteger(inr: number): string {
  const isNeg = inr < 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: Math.abs(inr) % 1 === 0 ? 0 : 2,
  }).format(Math.abs(inr));
  return `${isNeg ? '−' : ''}₹${formatted}`;
}

export function formatLakhs(lakhs: number, decimals = 2): string {
  const isNeg = lakhs < 0;
  const abs = Math.abs(lakhs);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return `${isNeg ? '−' : ''}₹${formatted} L`;
}

export function formatCrores(crores: number, decimals = 2): string {
  const isNeg = crores < 0;
  const abs = Math.abs(crores);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return `${isNeg ? '−' : ''}₹${formatted} Cr`;
}

/**
 * Formats an INR amount in the most readable Indian scale (Cr / L / ₹).
 */
export function formatSmartInr(inr: number | null | undefined): string {
  if (inr === null || inr === undefined || !Number.isFinite(inr)) {
    return 'Not reported';
  }
  const abs = Math.abs(inr);
  if (abs >= 10_000_000) {
    return formatCrores(inr / 10_000_000, 2);
  }
  if (abs >= 100_000) {
    return formatLakhs(inr / 100_000, 2);
  }
  return formatInrInteger(inr);
}

/**
 * Formats the exact original source value with its original unit label.
 */
export function formatSourceMonetary(
  value: number | null | undefined,
  unit: MonetaryUnit | null | undefined,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Not reported';
  }
  if (!unit) {
    return String(value);
  }
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 4,
  }).format(Math.abs(value));
  const sign = value < 0 ? '−' : '';
  if (unit === 'rupees') return `${sign}₹${formatted} (rupees)`;
  if (unit === 'lakhs') return `${sign}${formatted} lakhs`;
  return `${sign}${formatted} crores`;
}

export function formatUnitLabel(unit: MonetaryUnit | null | undefined): string {
  if (!unit) return 'Unknown unit';
  return unit.charAt(0).toUpperCase() + unit.slice(1);
}
