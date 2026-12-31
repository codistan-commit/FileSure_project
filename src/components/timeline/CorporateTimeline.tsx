import { ChevronDown, ChevronUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FilingCategory, ProcessedCompanyData, TimelineEvent } from '../../types/intelligence';
import { Badge } from '../shared/Badge';
import { JsonInspector } from '../shared/JsonInspector';
import { SectionHeader } from '../shared/SectionHeader';

interface CorporateTimelineProps {
  data: ProcessedCompanyData;
}

const CATEGORIES: Array<'All' | FilingCategory> = [
  'All',
  'Formation',
  'Financials',
  'Compliance',
  'Capital',
  'Charges & Loans',
  'Governance',
];

export function CorporateTimeline({ data }: CorporateTimelineProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | FilingCategory>('All');
  const [includeExcluded, setIncludeExcluded] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filteredEvents = useMemo(() => {
    return data.timelineEvents.filter((evt) => {
      if (!includeExcluded && (evt.filing.isDuplicate || evt.filing.isOriginalSuperseded)) {
        return false;
      }
      if (selectedCategory !== 'All' && evt.category !== selectedCategory) return false;
      return true;
    });
  }, [data.timelineEvents, selectedCategory, includeExcluded]);

  // Group events by normalized calendar year
  const grouped = useMemo(() => {
    const map = new Map<string, TimelineEvent[]>();
    for (const evt of filteredEvents) {
      const list = map.get(evt.year) ?? [];
      list.push(evt);
      map.set(evt.year, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredEvents]);

  return (
    <section id="timeline" className="border-t border-[var(--border)] py-10 sm:py-12">
      <SectionHeader
        eyebrow="Corporate Timeline"
        title="Chronological filing history"
        description="Sorted by normalized ISO filing date rather than raw JSON array order. Select any entry to inspect its source record."
        actions={
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeExcluded}
              onChange={(e) => setIncludeExcluded(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[var(--accent)]"
            />
            Include duplicates &amp; superseded originals
          </label>
        }
      />

      {/* Category filter strip — quiet underline/pill tabs */}
      <div
        className="mb-6 flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-3"
        role="group"
        aria-label="Filter timeline by category"
      >
        {CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--surface-secondary)] text-[var(--text-primary)] ring-1 ring-inset ring-[var(--border-strong)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {grouped.length === 0 ? (
        <div className="py-10 text-center text-sm text-[var(--text-muted)]">
          No timeline events match the selected filter.
        </div>
      ) : (
        <div className="space-y-8">
          {grouped.map(([year, events]) => (
            <div key={year} className="grid grid-cols-1 gap-2 md:grid-cols-12 md:gap-6">
              {/* Year rail */}
              <div className="md:col-span-2 md:pt-2.5">
                <div className="flex items-baseline gap-2 md:flex-col md:gap-0.5">
                  <span className="text-lg font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {year}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {events.length} record{events.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>

              {/* Clean hairline list — far calmer than stacked cards */}
              <div className="divide-y divide-[var(--border)] border-t border-b border-[var(--border)] md:col-span-10">
                {events.map((evt) => {
                  const isOpen = expandedId === evt.id;
                  // Surface only high-signal status badges inline (avoid 5-6 badge pileup)
                  const signalBadges = evt.badges.filter(
                    (b) =>
                      b.label === 'Duplicate (excluded)' ||
                      b.label === 'Revised' ||
                      b.label === 'Superseded' ||
                      b.label === 'Needs review',
                  );

                  return (
                    <article key={evt.id}>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : evt.id)}
                        aria-expanded={isOpen}
                        className="flex w-full items-start justify-between gap-4 py-3 text-left hover:bg-[var(--surface-secondary)]/50 transition-colors cursor-pointer px-1 sm:px-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--text-muted)]">
                            <span className="font-medium tabular-nums">{evt.displayDate}</span>
                            <span aria-hidden="true">·</span>
                            <span>{evt.category}</span>
                            <span className="font-mono-id">{evt.filingId}</span>
                            {signalBadges.map((b) => (
                              <Badge key={`${evt.id}-${b.label}`} tone={b.tone}>
                                {b.label}
                              </Badge>
                            ))}
                          </div>
                          <h3 className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                            {evt.title}
                          </h3>
                          <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                            {evt.explanation}
                          </p>
                        </div>
                        <span className="mt-1.5 shrink-0 text-[var(--text-muted)]">
                          {isOpen ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="space-y-3 bg-[var(--surface-secondary)]/40 px-3 py-3.5 sm:px-4">
                          <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                            <div>
                              <dt className="text-[var(--text-muted)]">Form</dt>
                              <dd className="mt-0.5 font-medium text-[var(--text-primary)]">
                                {evt.form}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[var(--text-muted)]">Raw filed date</dt>
                              <dd className="mt-0.5 font-mono-id text-[var(--text-primary)]">
                                {evt.filing.rawFiled ?? 'null'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[var(--text-muted)]">Normalized ISO</dt>
                              <dd className="mt-0.5 font-mono-id text-[var(--text-primary)]">
                                {evt.normalizedDate ?? 'Invalid'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[var(--text-muted)]">JSON position</dt>
                              <dd className="mt-0.5 font-mono-id text-[var(--text-primary)] tabular-nums">
                                Row #{evt.sourceIndex + 1}
                              </dd>
                            </div>
                          </dl>
                          <JsonInspector
                            data={evt.filing.raw}
                            title={`Source record — ${evt.filingId} (row #${evt.sourceIndex + 1})`}
                          />
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
