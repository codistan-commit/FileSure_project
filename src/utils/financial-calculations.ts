/**
 * Calculates YoY revenue growth percentage:
 * ((current - previous) / previous) * 100
 * Returns null if either value is missing or previous is zero (avoiding Infinity/NaN).
 */
export function calculateRevenueGrowthPct(
  current: number | null | undefined,
  previous: number | null | undefined,
): number | null {
  if (
    current === null ||
    current === undefined ||
    previous === null ||
    previous === undefined ||
    !Number.isFinite(current) ||
    !Number.isFinite(previous)
  ) {
    return null;
  }
  if (previous === 0) {
    return null;
  }
  return ((current - previous) / previous) * 100;
}

/**
 * Calculates profit margin percentage:
 * (profit / revenue) * 100
 * Returns null if either value is missing or revenue is zero.
 */
export function calculateProfitMarginPct(
  profit: number | null | undefined,
  revenue: number | null | undefined,
): number | null {
  if (
    profit === null ||
    profit === undefined ||
    revenue === null ||
    revenue === undefined ||
    !Number.isFinite(profit) ||
    !Number.isFinite(revenue)
  ) {
    return null;
  }
  if (revenue === 0) {
    return null;
  }
  return (profit / revenue) * 100;
}

/**
 * Calculates profit change percentage using |previous| as denominator when
 * previous is non-zero so sign transitions (e.g. loss -> profit) remain interpretable.
 */
export function calculateProfitChangePct(
  current: number | null | undefined,
  previous: number | null | undefined,
): number | null {
  if (
    current === null ||
    current === undefined ||
    previous === null ||
    previous === undefined ||
    !Number.isFinite(current) ||
    !Number.isFinite(previous) ||
    previous === 0
  ) {
    return null;
  }
  return ((current - previous) / Math.abs(previous)) * 100;
}

/**
 * Calculates Compound Annual Growth Rate (CAGR) over `years`.
 */
export function calculateCagrPct(
  startValue: number | null | undefined,
  endValue: number | null | undefined,
  years: number,
): number | null {
  if (
    startValue === null ||
    startValue === undefined ||
    endValue === null ||
    endValue === undefined ||
    !Number.isFinite(startValue) ||
    !Number.isFinite(endValue) ||
    startValue <= 0 ||
    endValue <= 0 ||
    years <= 0
  ) {
    return null;
  }
  return (Math.pow(endValue / startValue, 1 / years) - 1) * 100;
}

export function formatPct(
  value: number | null | undefined,
  decimals = 1,
  includePlus = true,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  const sign = value > 0 && includePlus ? '+' : value < 0 ? '−' : '';
  return `${sign}${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(value))}%`;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}
