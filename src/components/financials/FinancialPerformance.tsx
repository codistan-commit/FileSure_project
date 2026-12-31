import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FinancialYearRow, MonetaryUnit, ProcessedCompanyData } from '../../types/intelligence';
import {
  formatCrores,
  formatLakhs,
  formatSmartInr,
  formatSourceMonetary,
} from '../../utils/currency';
import { formatPct } from '../../utils/financial-calculations';
import { Badge } from '../shared/Badge';
import { SectionHeader } from '../shared/SectionHeader';

interface FinancialPerformanceProps {
  data: ProcessedCompanyData;
}

type DisplayScale = 'lakhs' | 'crores';
type YearFilter = 'all' | 'last5' | 'firstHalf' | 'secondHalf';

interface ChartPoint {
  fy: string;
  shortFy: string;
  axisLabel: string;
  isMissing: boolean;
  isRevised: boolean;
  hasSuspectedUnitError: boolean;
  filingId: string | null;
  originalUnit: MonetaryUnit | null;
  rawRevenue: number | null;
  rawProfit: number | null;
  revenue: number | null;
  profit: number | null;
  unverifiedRevenueOverlay: number | null;
  yoyGrowth: number | null;
  yoyGrowthStatus: FinancialYearRow['yoyGrowthStatus'];
  yoyGrowthNote: string | null;
  priorYearDistorted: boolean;
  profitMargin: number | null;
  originalVersionLabel: string | null;
}

function formatScaled(val: number | null, scale: DisplayScale, decimals = 2): string {
  if (val === null || !Number.isFinite(val)) return 'Missing';
  return scale === 'crores' ? formatCrores(val, decimals) : formatLakhs(val, decimals);
}

function formatIndianNumber(val: number, maxDecimals = 2): string {
  const neg = val < 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: maxDecimals,
  }).format(Math.abs(val));
  return `${neg ? '−' : ''}${formatted}`;
}

function formatCompactTick(val: number, scale: DisplayScale): string {
  if (val === 0) return '₹0';
  const sign = val < 0 ? '−' : '';
  const abs = Math.abs(val);
  const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(abs);
  return `${sign}₹${num}${scale === 'crores' ? 'Cr' : 'L'}`;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
  scale: DisplayScale;
  mode: 'revenue' | 'profit' | 'yoy' | 'margin';
  showOverlay: boolean;
}

function FinancialTooltip({ active, payload, scale, mode, showOverlay }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;

  return (
    <div className="max-w-xs rounded-lg border border-white/10 bg-[var(--chart-tooltip-bg)] px-3.5 py-2.5 text-xs text-[var(--chart-tooltip-text)] shadow-lg">
      <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-1.5">
        <span className="font-semibold">
          FY {pt.fy}
          {pt.isRevised ? ' (Revised)' : ''}
        </span>
        {pt.filingId && <span className="font-mono-id text-[11px] opacity-80">{pt.filingId}</span>}
      </div>

      {pt.isMissing ? (
        <p className="mt-2 text-amber-300">
          No Accounts filing for FY {pt.fy}. Intentionally blank (not zero).
        </p>
      ) : (
        <div className="mt-2 space-y-1 tabular-nums">
          {mode === 'revenue' && (
            <>
              <div className="flex justify-between gap-4">
                <span className="opacity-75">Normalized:</span>
                <span className="font-semibold">{formatScaled(pt.revenue, scale)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="opacity-75">Source value:</span>
                <span>{formatSourceMonetary(pt.rawRevenue, pt.originalUnit)}</span>
              </div>
              {showOverlay && pt.hasSuspectedUnitError && pt.unverifiedRevenueOverlay !== null && (
                <div className="mt-1.5 border-t border-white/15 pt-1.5 text-amber-300">
                  If crores (unverified): {formatScaled(pt.unverifiedRevenueOverlay, scale)}
                </div>
              )}
            </>
          )}

          {mode === 'profit' && (
            <>
              <div className="flex justify-between gap-4">
                <span className="opacity-75">
                  Net {pt.profit !== null && pt.profit < 0 ? 'loss' : 'profit'}:
                </span>
                <span className="font-semibold">{formatScaled(pt.profit, scale)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="opacity-75">Source value:</span>
                <span>{formatSourceMonetary(pt.rawProfit, pt.originalUnit)}</span>
              </div>
            </>
          )}

          {mode === 'yoy' && (
            <>
              <div className="flex justify-between gap-4">
                <span className="opacity-75">YoY growth:</span>
                <span className="font-semibold">
                  {pt.yoyGrowth !== null ? formatPct(pt.yoyGrowth, 1) : 'N/A'}
                </span>
              </div>
              {pt.yoyGrowthNote && <p className="pt-1 text-[11px] opacity-80">{pt.yoyGrowthNote}</p>}
              {pt.priorYearDistorted && (
                <p className="pt-1 text-[11px] text-amber-300">
                  Prior year has a suspected unit mismatch, distorting this ratio.
                </p>
              )}
            </>
          )}

          {mode === 'margin' && (
            <>
              <div className="flex justify-between gap-4">
                <span className="opacity-75">Profit margin:</span>
                <span className="font-semibold">
                  {pt.profitMargin !== null ? formatPct(pt.profitMargin, 2, false) : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between gap-4 opacity-80">
                <span>Profit / Rev:</span>
                <span>
                  {formatScaled(pt.profit, scale)} / {formatScaled(pt.revenue, scale)}
                </span>
              </div>
            </>
          )}

          {pt.originalVersionLabel && (
            <p className="mt-1.5 border-t border-white/15 pt-1.5 text-[11px] text-sky-300">
              {pt.originalVersionLabel}
            </p>
          )}
          {pt.hasSuspectedUnitError && (
            <p className="mt-1.5 border-t border-white/15 pt-1.5 text-[11px] text-amber-300">
              Flagged: possible &quot;lakhs&quot; vs &quot;crores&quot; mismatch. Verify MCA filing.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function FinancialPerformance({ data }: FinancialPerformanceProps) {
  const [scale, setScale] = useState<DisplayScale>('lakhs');
  const [yearFilter, setYearFilter] = useState<YearFilter>('all');
  const [showUnverifiedOverlay, setShowUnverifiedOverlay] = useState(false);
  const [excludeDistortedYoy, setExcludeDistortedYoy] = useState(true);

  const unitFlagRow = data.financialYears.find((r) => r.hasSuspectedUnitError) ?? null;

  const midpointIndex = Math.ceil(data.financialYears.length / 2);
  const firstHalfRange =
    data.financialYears.length > 5
      ? `${data.financialYears[0].financialYear.slice(2, 4)}–${String(
          (data.financialYears[midpointIndex - 1].startYear + 1) % 100,
        ).padStart(2, '0')}`
      : null;
  const secondHalfRange =
    data.financialYears.length > 5
      ? `${data.financialYears[midpointIndex].financialYear.slice(2, 4)}–${String(
          (data.financialYears[data.financialYears.length - 1].startYear + 1) % 100,
        ).padStart(2, '0')}`
      : null;

  const filteredRows = useMemo(() => {
    const all = data.financialYears;
    if (yearFilter === 'last5') return all.slice(-5);
    if (yearFilter === 'firstHalf') return all.slice(0, midpointIndex);
    if (yearFilter === 'secondHalf') return all.slice(midpointIndex);
    return all;
  }, [data.financialYears, yearFilter, midpointIndex]);

  const chartData: ChartPoint[] = useMemo(() => {
    return filteredRows.map((r) => {
      const prevInFull = data.financialYears.find((x) => x.startYear === r.startYear - 1);
      const revVal = r.isMissing
        ? null
        : scale === 'crores'
          ? r.revenueCrores
          : r.revenueLakhs;
      const profVal = r.isMissing
        ? null
        : scale === 'crores'
          ? r.profitCrores
          : r.profitLakhs;
      const overlayVal =
        r.unverifiedIfCroresRevenueLakhs !== null
          ? scale === 'crores'
            ? r.unverifiedIfCroresRevenueLakhs / 100
            : r.unverifiedIfCroresRevenueLakhs
          : null;
      const shortFy = `FY${r.financialYear.slice(2)}`;

      return {
        fy: r.financialYear,
        shortFy,
        // Explicitly mark revised (*) and flagged (!) directly on axis ticks for zero-hover clarity
        axisLabel: r.isRevised ? `${shortFy}*` : r.hasSuspectedUnitError ? `${shortFy}!` : shortFy,
        isMissing: r.isMissing,
        isRevised: r.isRevised,
        hasSuspectedUnitError: r.hasSuspectedUnitError,
        filingId: r.filingId,
        originalUnit: r.originalUnit,
        rawRevenue: r.rawRevenue,
        rawProfit: r.rawProfit,
        revenue: revVal,
        profit: profVal,
        unverifiedRevenueOverlay: overlayVal,
        yoyGrowth: r.yoyRevenueGrowthPct,
        yoyGrowthStatus: r.yoyGrowthStatus,
        yoyGrowthNote: r.yoyGrowthNote,
        priorYearDistorted: Boolean(prevInFull?.hasSuspectedUnitError),
        profitMargin: r.profitMarginPct,
        originalVersionLabel: r.originalVersion
          ? `Original ${r.originalVersion.filingId}: ${formatSmartInr(
              r.originalVersion.revenueInr,
            )} rev / ${formatSmartInr(r.originalVersion.profitInr)} profit`
          : null,
      };
    });
  }, [filteredRows, scale, data.financialYears]);

  const missingAxisLabels = useMemo(
    () => chartData.filter((d) => d.isMissing).map((d) => d.axisLabel),
    [chartData],
  );

  const distortedYoyPoint = useMemo(
    () =>
      chartData.find(
        (d) => d.priorYearDistorted && d.yoyGrowth !== null && Math.abs(d.yoyGrowth) > 500,
      ) ?? null,
    [chartData],
  );

  const yoyChartData = useMemo(() => {
    return chartData.map((pt) => {
      if (
        excludeDistortedYoy &&
        pt.priorYearDistorted &&
        pt.yoyGrowth !== null &&
        Math.abs(pt.yoyGrowth) > 500
      ) {
        return { ...pt, displayYoy: null };
      }
      return { ...pt, displayYoy: pt.yoyGrowth };
    });
  }, [chartData, excludeDistortedYoy]);

  const unitSuffix = scale === 'crores' ? 'Cr' : 'L';
  const unitHeading = scale === 'crores' ? '₹ crore' : '₹ lakh';

  if (data.financialYears.length === 0) {
    return (
      <section id="financials" className="border-t border-[var(--border)] py-10 sm:py-12">
        <SectionHeader
          eyebrow="Financial Performance"
          title="Revenue, profitability & trend analysis"
        />
        <div className="fs-card p-8 text-center text-sm text-[var(--text-muted)]">
          No financial statement (Accounts) filings are present in this dataset.
        </div>
      </section>
    );
  }

  return (
    <section id="financials" className="border-t border-[var(--border)] py-10 sm:py-12">
      <SectionHeader
        eyebrow="Financial Performance"
        title="Revenue, profitability & trend analysis"
        description={`Normalized from source units (${Object.entries(data.unitBreakdown)
          .filter(([, count]) => count > 0)
          .map(([u, c]) => `${c} ${u}`)
          .join(', ')}) into ${unitHeading}. Asterisk (*) = revised filing; exclamation (!) = unit flag.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Year filter */}
            {data.financialYears.length > 5 && (
              <div
                className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5"
                role="group"
                aria-label="Filter financial years"
              >
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'last5', label: 'Last 5' },
                    ...(firstHalfRange ? [{ id: 'firstHalf' as const, label: firstHalfRange }] : []),
                    ...(secondHalfRange ? [{ id: 'secondHalf' as const, label: secondHalfRange }] : []),
                  ] as const
                ).map((opt) => {
                  const active = yearFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setYearFilter(opt.id)}
                      className={`min-h-[30px] rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--accent)] text-white dark:text-slate-950'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Display unit switcher */}
            <div
              className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5"
              role="group"
              aria-label="Select display monetary unit"
            >
              {(['lakhs', 'crores'] as const).map((u) => {
                const active = scale === u;
                return (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setScale(u)}
                    className={`min-h-[30px] rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--navy-brand)] text-[var(--surface)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {u === 'lakhs' ? '₹ Lakh' : '₹ Crore'}
                  </button>
                );
              })}
            </div>
          </div>
        }
      />

      {/* Focused FY 2023-24 unit flag notice with opt-in sensitivity toggle */}
      {unitFlagRow && (
        <div className="mb-6 flex flex-col gap-3 border-l-2 border-[var(--warning-solid)] bg-[var(--warning-bg)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between rounded-r-md">
          <div className="flex items-start gap-2 text-xs leading-relaxed text-[var(--warning-text)]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-semibold">
                FY {unitFlagRow.financialYear} ({unitFlagRow.filingId}) unit flag:
              </strong>{' '}
              Charts plot the literal source figure (
              {formatSourceMonetary(unitFlagRow.rawRevenue, unitFlagRow.originalUnit)} rev /{' '}
              {formatSourceMonetary(unitFlagRow.rawProfit, unitFlagRow.originalUnit)} profit).
              Values are not altered.
            </span>
          </div>
          <button
            type="button"
            aria-pressed={showUnverifiedOverlay}
            onClick={() => setShowUnverifiedOverlay((prev) => !prev)}
            className="inline-flex min-h-[34px] w-fit shrink-0 items-center gap-1.5 rounded-md border border-[var(--warning-border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-secondary)] transition-colors cursor-pointer"
          >
            {showUnverifiedOverlay ? (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                Hide sensitivity check
              </>
            ) : (
              <>
                <Eye className="h-3.5 w-3.5" />
                Overlay if crores (unverified)
              </>
            )}
          </button>
        </div>
      )}

      {/* 2x2 Chart Grid — consistent scales, honest gaps, linear margin segments */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 1. Revenue Over Time */}
        <article className="fs-card p-4 sm:p-5">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Revenue Over Time
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                In {unitHeading} · shaded column = missing filing
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2.5 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--chart-1)]" />
                Reported
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--warning-solid)]" />
                Unit flag
              </span>
              {showUnverifiedOverlay && (
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-[var(--chart-5)] bg-[var(--chart-5)]/30" />
                  If crores*
                </span>
              )}
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                {missingAxisLabels.map((lbl) => (
                  <ReferenceArea
                    key={lbl}
                    x1={lbl}
                    x2={lbl}
                    fill="var(--surface-secondary)"
                    fillOpacity={0.95}
                    label={{
                      value: 'No filing',
                      position: 'center',
                      fill: 'var(--text-muted)',
                      fontSize: 10,
                    }}
                  />
                ))}
                <XAxis
                  dataKey="axisLabel"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--border)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => formatCompactTick(v, scale)}
                  width={62}
                />
                <Tooltip
                  cursor={{ fill: 'var(--surface-secondary)', opacity: 0.6 }}
                  content={
                    <FinancialTooltip
                      scale={scale}
                      mode="revenue"
                      showOverlay={showUnverifiedOverlay}
                    />
                  }
                />
                <Bar dataKey="revenue" name="Reported Revenue" radius={[3, 3, 0, 0]} maxBarSize={36}>
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.fy}
                      fill={
                        entry.hasSuspectedUnitError
                          ? 'var(--warning-solid)'
                          : 'var(--chart-1)'
                      }
                    />
                  ))}
                </Bar>
                {showUnverifiedOverlay && (
                  <Bar
                    dataKey="unverifiedRevenueOverlay"
                    name="Unverified if crores"
                    fill="var(--chart-5)"
                    fillOpacity={0.3}
                    stroke="var(--chart-5)"
                    strokeDasharray="4 2"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={36}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* 2. Profit and Loss Over Time */}
        <article className="fs-card p-4 sm:p-5">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Profit &amp; Loss Over Time
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Separate scale in {unitHeading} so losses remain legible
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2.5 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--chart-2)]" />
                Profit
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--chart-3)]" />
                Loss
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--warning-solid)]" />
                Unit flag
              </span>
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                {missingAxisLabels.map((lbl) => (
                  <ReferenceArea
                    key={lbl}
                    x1={lbl}
                    x2={lbl}
                    fill="var(--surface-secondary)"
                    fillOpacity={0.95}
                    label={{
                      value: 'No filing',
                      position: 'center',
                      fill: 'var(--text-muted)',
                      fontSize: 10,
                    }}
                  />
                ))}
                <XAxis
                  dataKey="axisLabel"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--border)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => formatCompactTick(v, scale)}
                  width={62}
                />
                <ReferenceLine y={0} stroke="var(--border-strong)" strokeWidth={1.5} />
                <Tooltip
                  cursor={{ fill: 'var(--surface-secondary)', opacity: 0.6 }}
                  content={
                    <FinancialTooltip
                      scale={scale}
                      mode="profit"
                      showOverlay={showUnverifiedOverlay}
                    />
                  }
                />
                <Bar dataKey="profit" name="Net Profit / Loss" radius={[2, 2, 2, 2]} maxBarSize={36}>
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.fy}
                      fill={
                        entry.profit !== null && entry.profit < 0
                          ? 'var(--chart-3)'
                          : entry.hasSuspectedUnitError
                            ? 'var(--warning-solid)'
                            : 'var(--chart-2)'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* 3. Year-over-Year Revenue Growth */}
        <article className="fs-card p-4 sm:p-5">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                YoY Revenue Growth (%)
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {excludeDistortedYoy && distortedYoyPoint
                  ? `FY ${distortedYoyPoint.fy} (${formatPct(distortedYoyPoint.yoyGrowth, 0)}) hidden from scale`
                  : '(Current − Previous) ÷ Previous × 100'}
              </p>
            </div>
            {distortedYoyPoint && (
              <button
                type="button"
                aria-pressed={!excludeDistortedYoy}
                onClick={() => setExcludeDistortedYoy((prev) => !prev)}
                className="w-fit rounded border border-[var(--border)] bg-[var(--surface-secondary)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap"
              >
                {excludeDistortedYoy
                  ? `Show FY${distortedYoyPoint.fy.slice(2)} spike`
                  : 'Rescale chart'}
              </button>
            )}
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yoyChartData} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                {missingAxisLabels.map((lbl) => (
                  <ReferenceArea
                    key={lbl}
                    x1={lbl}
                    x2={lbl}
                    fill="var(--surface-secondary)"
                    fillOpacity={0.95}
                    label={{
                      value: 'No filing',
                      position: 'center',
                      fill: 'var(--text-muted)',
                      fontSize: 10,
                    }}
                  />
                ))}
                <XAxis
                  dataKey="axisLabel"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--border)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${formatIndianNumber(v, 0)}%`}
                  width={58}
                />
                <ReferenceLine y={0} stroke="var(--border-strong)" strokeWidth={1.5} />
                <Tooltip
                  cursor={{ fill: 'var(--surface-secondary)', opacity: 0.6 }}
                  content={
                    <FinancialTooltip
                      scale={scale}
                      mode="yoy"
                      showOverlay={showUnverifiedOverlay}
                    />
                  }
                />
                <Bar dataKey="displayYoy" name="YoY Growth %" radius={[2, 2, 2, 2]} maxBarSize={36}>
                  {yoyChartData.map((entry) => (
                    <Cell
                      key={entry.fy}
                      fill={
                        entry.hasSuspectedUnitError || entry.priorYearDistorted
                          ? 'var(--warning-solid)'
                          : entry.yoyGrowth !== null && entry.yoyGrowth < 0
                            ? 'var(--chart-3)'
                            : 'var(--chart-1)'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* 4. Profit Margin Trend — linear segments, broken on missing year */}
        <article className="fs-card p-4 sm:p-5">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                Profit Margin Trend (%)
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                {unitFlagRow && filteredRows.some((r) => r.financialYear === unitFlagRow.financialYear)
                  ? `Scale-invariant ratio — FY ${unitFlagRow.financialYear} (${formatPct(
                      unitFlagRow.profitMarginPct,
                      2,
                      false,
                    )}) aligns with neighbors`
                  : 'Scale-invariant ratio (Profit ÷ Revenue × 100)'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--chart-4)]" />
              Margin %
            </span>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
                {missingAxisLabels.map((lbl) => (
                  <ReferenceArea
                    key={lbl}
                    x1={lbl}
                    x2={lbl}
                    fill="var(--surface-secondary)"
                    fillOpacity={0.95}
                    label={{
                      value: 'No filing',
                      position: 'center',
                      fill: 'var(--text-muted)',
                      fontSize: 10,
                    }}
                  />
                ))}
                <XAxis
                  dataKey="axisLabel"
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--border)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--chart-axis)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) => `${v}%`}
                  width={48}
                />
                <ReferenceLine
                  y={0}
                  stroke="var(--border-strong)"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                />
                <Tooltip
                  content={
                    <FinancialTooltip
                      scale={scale}
                      mode="margin"
                      showOverlay={showUnverifiedOverlay}
                    />
                  }
                />
                <Line
                  type="linear"
                  dataKey="profitMargin"
                  name="Profit Margin %"
                  stroke="var(--chart-4)"
                  strokeWidth={2}
                  connectNulls={false}
                  dot={{ r: 4, fill: 'var(--surface)', stroke: 'var(--chart-4)', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: 'var(--chart-4)' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>
      </div>

      {/* Normalized Financial Statement Table — pinned FY col on mobile, Indian-formatted raw numbers */}
      <div className="fs-card mt-6 overflow-hidden">
        <div className="flex flex-col gap-1 border-b border-[var(--border)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Normalized Financial Summary ({unitHeading})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Original source figures shown beside normalized values for direct reconciliation.
            </p>
          </div>
          <span className="text-[11px] text-[var(--text-muted)] md:hidden">
            Swipe table horizontally →
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-secondary)] text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                <th className="sticky left-0 z-10 bg-[var(--surface-secondary)] px-4 py-2.5">FY</th>
                <th className="px-3 py-2.5">Filing</th>
                <th className="px-3 py-2.5 text-right">Revenue ({unitSuffix})</th>
                <th className="px-3 py-2.5 text-right">Profit / Loss ({unitSuffix})</th>
                <th className="px-3 py-2.5 text-right">Margin</th>
                <th className="px-3 py-2.5 text-right">YoY Rev</th>
                <th className="px-3 py-2.5">Source Value (Rev / Profit)</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] tabular-nums">
              {filteredRows.map((row) => {
                const revNorm = scale === 'crores' ? row.revenueCrores : row.revenueLakhs;
                const profNorm = scale === 'crores' ? row.profitCrores : row.profitLakhs;
                const rowBg = row.isMissing
                  ? 'bg-[var(--surface-secondary)]/55 text-[var(--text-muted)]'
                  : row.hasSuspectedUnitError
                    ? 'bg-[var(--warning-bg)]/45'
                    : 'hover:bg-[var(--surface-hover)]/50';
                const stickyBg = row.isMissing
                  ? 'bg-[var(--surface-secondary)]'
                  : row.hasSuspectedUnitError
                    ? 'bg-[var(--warning-bg)]'
                    : 'bg-[var(--surface)]';

                return (
                  <tr key={row.financialYear} className={`transition-colors ${rowBg}`}>
                    <td
                      className={`sticky left-0 z-10 px-4 py-3 font-medium text-[var(--text-primary)] whitespace-nowrap ${stickyBg}`}
                    >
                      FY {row.financialYear}
                    </td>
                    <td className="px-3 py-3 font-mono-id text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
                      {row.filingId ?? '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-[var(--text-primary)] whitespace-nowrap">
                      {row.isMissing ? (
                        <span className="italic font-normal text-[var(--text-muted)]">Missing</span>
                      ) : (
                        formatScaled(revNorm, scale)
                      )}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-medium whitespace-nowrap ${
                        row.profitInr !== null && row.profitInr < 0
                          ? 'text-[var(--critical-text)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {row.isMissing ? (
                        <span className="italic font-normal text-[var(--text-muted)]">Missing</span>
                      ) : (
                        formatScaled(profNorm, scale)
                      )}
                    </td>
                    <td
                      className={`px-3 py-3 text-right whitespace-nowrap ${
                        row.profitMarginPct !== null && row.profitMarginPct < 0
                          ? 'text-[var(--critical-text)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {row.isMissing || row.profitMarginPct === null
                        ? '—'
                        : formatPct(row.profitMarginPct, 2, false)}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      {row.yoyGrowthStatus === 'computed' && row.yoyRevenueGrowthPct !== null ? (
                        <span
                          className={
                            row.yoyRevenueGrowthPct < 0
                              ? 'text-[var(--critical-text)]'
                              : 'text-[var(--text-secondary)]'
                          }
                        >
                          {formatPct(row.yoyRevenueGrowthPct, 1)}
                        </span>
                      ) : row.yoyGrowthStatus === 'missing_prev_year' &&
                        row.multiYearRevenueChangePct !== null ? (
                        <span
                          className="text-[var(--text-muted)]"
                          title={`FY ${row.priorAvailableYear} to FY ${row.financialYear} (${row.priorAvailableSpanYears}-year span)`}
                        >
                          N/A
                          <span className="ml-1 text-[10px]">
                            ({row.priorAvailableSpanYears}Y: {formatPct(row.multiYearRevenueChangePct, 0)})
                          </span>
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-[11px] text-[var(--text-secondary)]">
                      {row.isMissing ? (
                        <span className="italic text-[var(--text-muted)]">No Accounts filing</span>
                      ) : (
                        <>
                          <span>
                            {row.rawRevenue !== null ? formatIndianNumber(row.rawRevenue, 2) : '—'} /{' '}
                            {row.rawProfit !== null ? formatIndianNumber(row.rawProfit, 2) : '—'}{' '}
                            <strong className="font-medium text-[var(--text-primary)]">
                              {row.originalUnit}
                            </strong>
                          </span>
                          {row.originalVersion && (
                            <span className="mt-0.5 block text-[10px] text-[var(--text-muted)]">
                              Orig {row.originalVersion.filingId}:{' '}
                              {row.originalVersion.rawRevenue !== null
                                ? formatIndianNumber(row.originalVersion.rawRevenue, 2)
                                : '—'}{' '}
                              /{' '}
                              {row.originalVersion.rawProfit !== null
                                ? formatIndianNumber(row.originalVersion.rawProfit, 2)
                                : '—'}{' '}
                              {row.originalVersion.unit}
                            </span>
                          )}
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {row.isMissing && <Badge tone="warning">Missing FY</Badge>}
                      {!row.isMissing && row.hasSuspectedUnitError && (
                        <Badge tone="warning">Unit flag</Badge>
                      )}
                      {!row.isMissing && row.isRevised && <Badge tone="info">Revised</Badge>}
                      {!row.isMissing && !row.isRevised && !row.hasSuspectedUnitError && (
                        <span className="text-[11px] text-[var(--text-muted)]">Reported</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
