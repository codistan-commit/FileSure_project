import { ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import type {
  NormalizedFiling,
  ProcessedCompanyData,
  RecordProcessingStatus,
} from '../../types/intelligence';
import { formatDisplayDate, getDateFormatLabel } from '../../utils/dates';
import { Badge, type BadgeTone } from '../shared/Badge';
import { JsonInspector } from '../shared/JsonInspector';
import { SectionHeader } from '../shared/SectionHeader';

interface FilingExplorerProps {
  data: ProcessedCompanyData;
}

const STATUS_DISPLAY: Record<RecordProcessingStatus, { label: string; tone: BadgeTone }> = {
  processed: { label: 'Processed', tone: 'success' },
  revised_selected: { label: 'Revised (selected)', tone: 'info' },
  superseded_original: { label: 'Original (superseded)', tone: 'neutral' },
  duplicate_excluded: { label: 'Duplicate (excluded)', tone: 'warning' },
  flagged_review: { label: 'Needs review', tone: 'critical' },
  invalid_record: { label: 'Invalid', tone: 'critical' },
};

export function FilingExplorer({ data }: FilingExplorerProps) {
  const [search, setSearch] = useState('');
  const [formFilter, setFormFilter] = useState('all');
  const [fyFilter, setFyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | RecordProcessingStatus>('all');
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(50);

  const uniqueForms = useMemo(
    () => Array.from(new Set(data.filings.map((f) => f.form))).sort(),
    [data.filings],
  );

  const uniqueFys = useMemo(() => {
    const fys = Array.from(
      new Set(data.filings.map((f) => f.financialYear).filter((x): x is string => Boolean(x))),
    ).sort();
    return fys;
  }, [data.filings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...data.filings]
      .sort((a, b) => {
        const da = a.normalizedDate ?? '9999-99-99';
        const db = b.normalizedDate ?? '9999-99-99';
        if (da !== db) return db.localeCompare(da); // Newest first in Filing Explorer
        return b.sourceIndex - a.sourceIndex;
      })
      .filter((f) => {
        if (formFilter !== 'all' && f.form !== formFilter) return false;
        if (fyFilter === 'none' && f.financialYear !== null) return false;
        if (fyFilter !== 'all' && fyFilter !== 'none' && f.financialYear !== fyFilter) return false;
        if (statusFilter !== 'all' && f.processingStatus !== statusFilter) return false;
        if (q) {
          const haystack = [
            f.id,
            f.form,
            f.financialYear ?? '',
            f.rawFiled ?? '',
            f.summaryTitle,
            f.summaryDescription,
            f.lender ?? '',
            f.directorName ?? '',
            JSON.stringify(f.raw),
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });
  }, [data.filings, search, formFilter, fyFilter, statusFilter]);

  const hasActiveFilters =
    search.trim() !== '' || formFilter !== 'all' || fyFilter !== 'all' || statusFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setFormFilter('all');
    setFyFilter('all');
    setStatusFilter('all');
    setVisibleLimit(50);
  };

  const visibleRows = useMemo(
    () => filtered.slice(0, visibleLimit),
    [filtered, visibleLimit],
  );

  return (
    <section id="filings" className="border-t border-[var(--border)] py-10 sm:py-12">
      <SectionHeader
        eyebrow="Filing Explorer"
        title="Searchable source filing register"
        description="Every record from the source dataset — including duplicates and superseded originals — preserved for audit traceability."
      />

      {/* Search & filter controls */}
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
        <div className="relative lg:col-span-5">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, form, director, lender, FY..."
            aria-label="Search filings"
            className="h-9 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20"
          />
        </div>

        <select
          value={formFilter}
          onChange={(e) => setFormFilter(e.target.value)}
          aria-label="Filter by filing type"
          className="h-9 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--text-primary)] lg:col-span-2"
        >
          <option value="all">All filing types</option>
          {uniqueForms.map((form) => (
            <option key={form} value={form}>
              {form}
            </option>
          ))}
        </select>

        <select
          value={fyFilter}
          onChange={(e) => setFyFilter(e.target.value)}
          aria-label="Filter by financial year"
          className="h-9 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--text-primary)] lg:col-span-2"
        >
          <option value="all">All financial years</option>
          <option value="none">Event-based (no FY)</option>
          {uniqueFys.map((fy) => (
            <option key={fy} value={fy}>
              FY {fy}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | RecordProcessingStatus)}
          aria-label="Filter by processing status"
          className="h-9 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--text-primary)] lg:col-span-3"
        >
          <option value="all">All statuses</option>
          <option value="processed">Processed</option>
          <option value="revised_selected">Revised (selected)</option>
          <option value="superseded_original">Original (superseded)</option>
          <option value="duplicate_excluded">Duplicate (excluded)</option>
          <option value="flagged_review">Needs review</option>
        </select>
      </div>

      {/* Results count bar */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span className="tabular-nums">
          Showing <strong className="font-medium text-[var(--text-primary)]">{filtered.length}</strong> of{' '}
          {data.filings.length} raw records (newest first)
          <span className="ml-2 md:hidden">· Swipe table →</span>
        </span>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline cursor-pointer"
          >
            <X className="h-3 w-3" />
            Clear filters
          </button>
        )}
      </div>

      {/* Compact table */}
      <div className="fs-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-secondary)] text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                <th className="w-8 px-3 py-2.5" aria-label="Expand row" />
                <th className="sticky left-0 z-10 bg-[var(--surface-secondary)] px-3 py-2.5">Filing ID</th>
                <th className="px-3 py-2.5">Type</th>
                <th className="px-3 py-2.5">Filed Date</th>
                <th className="px-3 py-2.5">FY</th>
                <th className="px-3 py-2.5">Description</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-[var(--text-muted)]">
                    No filing records match your search and filter criteria.
                  </td>
                </tr>
              ) : (
                visibleRows.map((f: NormalizedFiling) => {
                  const isOpen = expandedRow === f.sourceIndex;
                  const statusMeta = STATUS_DISPLAY[f.processingStatus];
                  return (
                    <Fragment key={`${f.sourceIndex}-${f.id}`}>
                      <tr
                        onClick={() => setExpandedRow(isOpen ? null : f.sourceIndex)}
                        className={`cursor-pointer transition-colors ${
                          isOpen
                            ? 'bg-[var(--accent-soft)]/50'
                            : 'hover:bg-[var(--surface-hover)]/60'
                        }`}
                      >
                        <td className="px-3 py-3 text-[var(--text-muted)]">
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            aria-label={`${isOpen ? 'Collapse' : 'Expand'} filing ${f.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedRow(isOpen ? null : f.sourceIndex);
                            }}
                            className="flex items-center justify-center"
                          >
                            {isOpen ? (
                              <ChevronDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </td>
                        <td
                          className={`sticky left-0 z-10 px-3 py-3 font-mono-id font-medium text-[var(--text-primary)] whitespace-nowrap ${
                            isOpen ? 'bg-[var(--accent-soft)]' : 'bg-[var(--surface)]'
                          }`}
                        >
                          {f.id}
                          <span className="ml-1.5 text-[10px] font-normal text-[var(--text-muted)]">
                            #{f.sourceIndex + 1}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-medium text-[var(--text-primary)] whitespace-nowrap">
                          {f.form}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                          {f.normalizedDate ? formatDisplayDate(f.normalizedDate) : f.rawFiled ?? '—'}
                          {f.dateFormat !== 'ISO_YYYY_MM_DD' && f.dateIsValid && (
                            <span
                              className="ml-1.5 text-[10px] text-[var(--warning-text)]"
                              title={`Raw date "${f.rawFiled}" (${getDateFormatLabel(f.dateFormat)})`}
                            >
                              (raw: {f.rawFiled})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                          {f.financialYear ? `FY ${f.financialYear}` : '—'}
                        </td>
                        <td className="px-3 py-3 text-[var(--text-secondary)] max-w-[300px]">
                          <span className="line-clamp-2">{f.summaryDescription}</span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                        </td>
                      </tr>

                      {isOpen && (
                        <tr className="bg-[var(--surface-secondary)]/35">
                          <td colSpan={7} className="px-4 py-4 sm:px-6">
                            <div className="space-y-3">
                              {f.reviewFlags.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {f.reviewFlags.map((flag) => (
                                    <Badge key={flag} tone="warning">
                                      {flag}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                              {f.validationIssues.length > 0 && (
                                <div className="rounded-md border border-[var(--critical-border)] bg-[var(--critical-bg)] px-3 py-2 text-xs text-[var(--critical-text)]">
                                  <strong>Validation notes:</strong> {f.validationIssues.join(' · ')}
                                </div>
                              )}
                              <JsonInspector
                                data={f.raw}
                                title={`Raw JSON record — ${f.id} (source array index #${f.sourceIndex + 1})`}
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > visibleLimit && (
          <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface-secondary)]/40 px-4 py-2.5 text-xs">
            <span className="text-[var(--text-muted)] tabular-nums">
              Showing {visibleRows.length} of {filtered.length} matching records
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 50)}
                className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                Show 50 more
              </button>
              <button
                type="button"
                onClick={() => setVisibleLimit(filtered.length)}
                className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Show all
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
