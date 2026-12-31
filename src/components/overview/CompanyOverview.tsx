import { ArrowUpRight, Info } from 'lucide-react';
import type { ProcessedCompanyData } from '../../types/intelligence';
import { formatLakhs, formatSmartInr, inrToLakhs } from '../../utils/currency';
import { formatDisplayDate } from '../../utils/dates';
import { formatPct } from '../../utils/financial-calculations';

interface CompanyOverviewProps {
  data: ProcessedCompanyData;
}

export function CompanyOverview({ data }: CompanyOverviewProps) {
  const { company, reportedFinancialYears, narrative, anomalyCounts } = data;
  const latest = reportedFinancialYears[reportedFinancialYears.length - 1] ?? null;

  const isLatestLoss =
    latest !== null && latest.profitInr !== null && latest.profitInr < 0;

  return (
    <section id="overview" className="pt-7 pb-10 sm:pt-10 sm:pb-12">
      {/* Quiet, transparent sample dataset note */}
      {company.datasetNote && (
        <p className="mb-4 inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Sample dataset: {company.datasetNote} Figures reflect exact supplied filing records.
          </span>
        </p>
      )}

      {/* Company Identity — clean, uncrowded editorial header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-[34px] sm:leading-[1.12]">
            {company.name ?? 'Unnamed Company'}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-[var(--text-secondary)] tabular-nums">
            <span>
              Inc.{' '}
              <strong className="font-medium text-[var(--text-primary)]">
                {company.incorporationDate ? formatDisplayDate(company.incorporationDate) : 'N/A'}
              </strong>
            </span>
            <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
            <span>
              {company.earliestFinancialYear && company.latestFinancialYear
                ? `FY ${company.earliestFinancialYear}–${company.latestFinancialYear.slice(2)}`
                : 'No FYs'}
            </span>
            <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
            <span>
              {company.reportedAccountsYearsCount} of {company.calendarSpanYearsCount} yrs reported
              {company.missingFinancialYears.length > 0 && (
                <span className="text-[var(--warning-text)]">
                  {' '}
                  (FY {company.missingFinancialYears.join(', ')} missing)
                </span>
              )}
            </span>
            <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
            <span>{company.uniqueFilingsCount} unique filings</span>
            {company.latestShareholders !== null && (
              <>
                <span className="text-[var(--border-strong)]" aria-hidden="true">·</span>
                <span>
                  {company.latestShareholders} shareholders (FY {company.latestShareholdersYear})
                </span>
              </>
            )}
          </p>
        </div>

        <a
          href="#filings"
          className="inline-flex w-fit shrink-0 items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
        >
          View source register ({company.totalRawFilings})
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Executive Briefing — high-contrast readability, zero box clutter */}
      <div className="mt-6 max-w-[74ch] border-l-2 border-[var(--navy-brand)] pl-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[var(--text-muted)]">
          Executive Summary
        </p>
        <p className="mt-1.5 text-[15px] leading-[1.65] text-[var(--text-primary)]">
          {narrative.executiveSummary}
        </p>
      </div>

      {/* 4 Headline Metrics — restrained hairline grid, reconciled with ₹ Lakh chart base */}
      <div className="mt-8 grid grid-cols-1 overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)] sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-[var(--border)]">
        {/* Metric 1: Latest Reported Revenue */}
        <div className="flex flex-col justify-between border-b border-[var(--border)] p-5 sm:border-r lg:border-b-0 lg:border-r-0">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Revenue {latest ? `(FY ${latest.financialYear})` : ''}
            </span>
            {latest?.filingId && (
              <span className="font-mono-id text-[11px] text-[var(--text-muted)]">
                {latest.filingId}
              </span>
            )}
          </div>
          <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.02em] text-[var(--text-primary)] tabular-nums">
            {latest && latest.revenueInr !== null ? formatSmartInr(latest.revenueInr) : 'Not reported'}
          </p>
          <p className="mt-2.5 text-xs text-[var(--text-muted)] tabular-nums">
            {latest && latest.revenueInr !== null ? (
              <>
                {formatLakhs(inrToLakhs(latest.revenueInr), 2)}
                {latest.isRevised ? ' · Revised' : ''}
              </>
            ) : (
              'No Accounts filing available'
            )}
          </p>
        </div>

        {/* Metric 2: Latest Reported Profit / Loss */}
        <div className="flex flex-col justify-between border-b border-[var(--border)] p-5 lg:border-b-0">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {isLatestLoss ? 'Net Loss' : 'Net Profit'}{' '}
              {latest ? `(FY ${latest.financialYear})` : ''}
            </span>
            {latest?.filingId && (
              <span className="font-mono-id text-[11px] text-[var(--text-muted)]">
                {latest.filingId}
              </span>
            )}
          </div>
          <p
            className={`mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums ${
              isLatestLoss ? 'text-[var(--critical-text)]' : 'text-[var(--text-primary)]'
            }`}
          >
            {latest && latest.profitInr !== null ? formatSmartInr(latest.profitInr) : 'Not reported'}
          </p>
          <p className="mt-2.5 text-xs text-[var(--text-muted)] tabular-nums">
            {latest && latest.profitInr !== null ? (
              <>
                {formatLakhs(inrToLakhs(latest.profitInr), 2)}
                {latest.isRevised ? ' · Revised' : ''}
              </>
            ) : (
              'No Accounts filing available'
            )}
          </p>
        </div>

        {/* Metric 3: Latest Profit Margin */}
        <div className="flex flex-col justify-between border-b border-[var(--border)] p-5 sm:border-b-0 sm:border-r lg:border-r-0">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Profit Margin {latest ? `(FY ${latest.financialYear})` : ''}
          </span>
          <p
            className={`mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.02em] tabular-nums ${
              latest && latest.profitMarginPct !== null && latest.profitMarginPct < 0
                ? 'text-[var(--critical-text)]'
                : 'text-[var(--text-primary)]'
            }`}
          >
            {latest && latest.profitMarginPct !== null
              ? formatPct(latest.profitMarginPct, 2, false)
              : 'N/A'}
          </p>
          <p className="mt-2.5 text-xs text-[var(--text-muted)]">
            {latest ? 'Profit ÷ Revenue × 100' : 'Insufficient data'}
          </p>
        </div>

        {/* Metric 4: Data-Quality Attention */}
        <a
          href="#integrity"
          className="group flex flex-col justify-between p-5 hover:bg-[var(--surface-secondary)]/60 transition-colors"
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Audit Findings
            </span>
            <span className="text-[11px] font-medium text-[var(--accent)] group-hover:underline">
              Review →
            </span>
          </div>
          <p className="mt-2.5 text-[28px] font-semibold leading-none tracking-[-0.02em] text-[var(--text-primary)] tabular-nums">
            {anomalyCounts.total}
          </p>
          <p className="mt-2.5 text-xs tabular-nums">
            <span className="font-semibold text-[var(--critical-text)]">
              {anomalyCounts.critical} critical
            </span>
            <span className="mx-1.5 text-[var(--border-strong)]">·</span>
            <span className="text-[var(--warning-text)]">{anomalyCounts.warning} warning</span>
            <span className="mx-1.5 text-[var(--border-strong)]">·</span>
            <span className="text-[var(--text-muted)]">{anomalyCounts.info} info</span>
          </p>
        </a>
      </div>
    </section>
  );
}
