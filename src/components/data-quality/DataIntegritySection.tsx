import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  AnomalyItem,
  AnomalyResolutionStatus,
  AnomalySeverity,
  ProcessedCompanyData,
} from '../../types/intelligence';
import { Badge } from '../shared/Badge';
import { SectionHeader } from '../shared/SectionHeader';

interface DataIntegritySectionProps {
  data: ProcessedCompanyData;
}

const SEVERITY_META: Record<
  AnomalySeverity,
  { label: string; tone: 'critical' | 'warning' | 'info'; icon: typeof AlertOctagon }
> = {
  critical: { label: 'Critical', tone: 'critical', icon: AlertOctagon },
  warning: { label: 'Warning', tone: 'warning', icon: AlertTriangle },
  info: { label: 'Info', tone: 'info', icon: Info },
};

const RESOLUTION_META: Record<
  AnomalyResolutionStatus,
  { label: string; tone: 'warning' | 'success' | 'neutral'; icon: typeof Clock }
> = {
  requires_human_review: {
    label: 'Needs review',
    tone: 'warning',
    icon: Clock,
  },
  resolved_in_processing: {
    label: 'Resolved',
    tone: 'success',
    icon: CheckCircle2,
  },
  informational: {
    label: 'Context',
    tone: 'neutral',
    icon: Info,
  },
};

export function DataIntegritySection({ data }: DataIntegritySectionProps) {
  const { anomalies, anomalyCounts } = data;
  const [severityFilter, setSeverityFilter] = useState<'all' | AnomalySeverity>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'review' | 'resolved'>('all');
  // Expand critical items by default for instant audit visibility
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(anomalies.filter((a) => a.severity === 'critical').map((a) => a.id)),
  );

  const toggleItem = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filtered = useMemo(() => {
    return anomalies.filter((item) => {
      if (severityFilter !== 'all' && item.severity !== severityFilter) return false;
      if (statusFilter === 'review' && item.resolutionStatus !== 'requires_human_review') {
        return false;
      }
      if (statusFilter === 'resolved' && item.resolutionStatus !== 'resolved_in_processing') {
        return false;
      }
      return true;
    });
  }, [anomalies, severityFilter, statusFilter]);

  const expandAll = () => setExpandedIds(new Set(filtered.map((a) => a.id)));
  const collapseAll = () => setExpandedIds(new Set());

  return (
    <section id="integrity" className="border-t border-[var(--border)] py-10 sm:py-12">
      <SectionHeader
        eyebrow="Data Integrity"
        title="Explainable anomaly & quality audit"
        description="Checks run deterministically without altering source records. Processing defects, suspected mistakes, missing years, and legitimate business movements are clearly separated."
        actions={
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={expandAll}
              className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              Expand all
            </button>
            <span className="text-[var(--border-strong)]" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={collapseAll}
              className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Collapse all
            </button>
          </div>
        }
      />

      {/* Flat border-bottom filter strip (avoids nested box soup) */}
      <div className="mb-4 flex flex-col gap-3 border-b border-[var(--border)] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter anomalies by severity"
        >
          {(
            [
              { id: 'all', label: `All (${anomalyCounts.total})` },
              { id: 'critical', label: `Critical (${anomalyCounts.critical})` },
              { id: 'warning', label: `Warning (${anomalyCounts.warning})` },
              { id: 'info', label: `Info (${anomalyCounts.info})` },
            ] as const
          ).map((opt) => {
            const active = severityFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSeverityFilter(opt.id)}
                className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer tabular-nums ${
                  active
                    ? 'bg-[var(--surface-secondary)] text-[var(--text-primary)] ring-1 ring-inset ring-[var(--border-strong)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'review' | 'resolved')}
          aria-label="Filter anomalies by resolution status"
          className="h-8 w-fit rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All statuses</option>
          <option value="review">Needs human review ({anomalyCounts.requiresReview})</option>
          <option value="resolved">Resolved in processing</option>
        </select>
      </div>

      {/* Findings list — single hairline accordion container */}
      {filtered.length === 0 ? (
        <div className="py-10 text-center text-sm text-[var(--text-muted)]">
          No data-quality findings match the selected filters.
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
          {filtered.map((item: AnomalyItem) => {
            const isOpen = expandedIds.has(item.id);
            const sev = SEVERITY_META[item.severity];
            const res = RESOLUTION_META[item.resolutionStatus];
            const SevIcon = sev.icon;
            const ResIcon = res.icon;

            return (
              <article
                key={item.id}
                className={
                  item.severity === 'critical'
                    ? 'border-l-[3px] border-l-[var(--critical-solid)]'
                    : ''
                }
              >
                <button
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left hover:bg-[var(--surface-hover)]/50 transition-colors cursor-pointer sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <Badge tone={sev.tone}>
                        <SevIcon className="h-3 w-3" />
                        {sev.label}
                      </Badge>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                        <ResIcon className="h-3 w-3" aria-hidden="true" />
                        {res.label}
                      </span>
                      {item.isBusinessEventNotError && (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          · Business event (not an error)
                        </span>
                      )}
                      <span className="font-mono-id text-[11px] text-[var(--text-muted)]">
                        {item.id}
                      </span>
                    </div>

                    <h3 className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </h3>

                    {(item.affectedFilingIds.length > 0 || item.affectedFinancialYears.length > 0) && (
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {item.affectedFilingIds.length > 0 && (
                          <span className="font-mono-id">
                            {item.affectedFilingIds.slice(0, 6).join(', ')}
                            {item.affectedFilingIds.length > 6
                              ? ` +${item.affectedFilingIds.length - 6}`
                              : ''}
                          </span>
                        )}
                        {item.affectedFilingIds.length > 0 && item.affectedFinancialYears.length > 0 && (
                          <span className="mx-1.5">·</span>
                        )}
                        {item.affectedFinancialYears.length > 0 && (
                          <span>
                            FY {item.affectedFinancialYears.slice(0, 4).join(', ')}
                            {item.affectedFinancialYears.length > 4
                              ? ` +${item.affectedFinancialYears.length - 4}`
                              : ''}
                          </span>
                        )}
                      </p>
                    )}
                  </div>

                  <span className="mt-1 shrink-0 text-[var(--text-muted)]">
                    {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </span>
                </button>

                {isOpen && (
                  <div className="border-t border-[var(--border)] bg-[var(--surface-secondary)]/35 px-4 py-4 sm:px-5">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                          What happened
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-primary)]">
                          {item.whatHappened}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                          Why flagged
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {item.whyFlagged}
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                          Handling decision
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {item.handlingDecision}
                        </p>
                      </div>
                    </div>

                    {item.sourceValues.length > 0 && (
                      <dl className="mt-4 divide-y divide-[var(--border)] border-t border-[var(--border)] text-xs">
                        {item.sourceValues.map((sv, idx) => (
                          <div
                            key={`${sv.label}-${idx}`}
                            className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                          >
                            <dt className="shrink-0 font-medium text-[var(--text-primary)]">
                              {sv.label}
                            </dt>
                            <dd className="font-mono-id break-words text-[11px] text-[var(--text-secondary)] sm:text-right">
                              {sv.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
