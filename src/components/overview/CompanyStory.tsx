import { CheckCircle2, UserCheck, UserMinus } from 'lucide-react';
import type { ProcessedCompanyData } from '../../types/intelligence';
import { formatDisplayDate } from '../../utils/dates';
import { SectionHeader } from '../shared/SectionHeader';

interface CompanyStoryProps {
  data: ProcessedCompanyData;
}

const MILESTONE_DOT: Record<string, string> = {
  neutral: 'bg-[var(--accent)]',
  positive: 'bg-[var(--success-solid)]',
  caution: 'bg-[var(--warning-solid)]',
  critical: 'bg-[var(--critical-solid)]',
};

export function CompanyStory({ data }: CompanyStoryProps) {
  const { narrative } = data;

  return (
    <section id="story" className="border-t border-[var(--border)] py-10 sm:py-12">
      <SectionHeader
        eyebrow="Company Story"
        title="Key milestones & recorded governance"
        description="Deterministic narrative assembled strictly from verified filing records."
      />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
        {/* Left: Calm editorial milestone spine (no heavy box wrapper) */}
        <div className="lg:col-span-7">
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Milestone Progression
          </h3>
          <ol className="relative mt-4 space-y-5 border-l border-[var(--border-strong)] pl-5">
            {narrative.milestones.map((m) => (
              <li key={`${m.label}-${m.year}`} className="relative">
                <span
                  className={`absolute -left-[24.5px] top-1.5 h-2 w-2 rounded-full ring-4 ring-[var(--bg)] ${
                    MILESTONE_DOT[m.tone] ?? MILESTONE_DOT.neutral
                  }`}
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                    {m.year}
                  </span>
                  <span className="text-sm font-semibold text-[var(--text-primary)]">{m.label}</span>
                  {m.filingIds.length > 0 && (
                    <span className="font-mono-id text-[11px] text-[var(--text-muted)]">
                      ({m.filingIds.join(', ')})
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                  {m.detail}
                </p>
              </li>
            ))}
          </ol>
        </div>

        {/* Right: Single clean surface grouping takeaways & board roster (no 3-card stack!) */}
        <div className="space-y-7 lg:col-span-5">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Verified Takeaways
            </h3>
            <ul className="mt-3 divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
              {narrative.keyObservations.map((obs) => (
                <li
                  key={obs}
                  className="flex items-start gap-2.5 py-2.5 text-[13px] leading-relaxed text-[var(--text-secondary)]"
                >
                  <CheckCircle2
                    className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                    aria-hidden="true"
                  />
                  <span>{obs}</span>
                </li>
              ))}
            </ul>
          </div>

          {(narrative.currentDirectors.length > 0 || narrative.formerDirectors.length > 0) && (
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Recorded Board Roster
                </h3>
                <span className="text-[11px] text-[var(--text-muted)]">From filings only</span>
              </div>

              <ul className="mt-3 divide-y divide-[var(--border)] border-t border-b border-[var(--border)]">
                {narrative.currentDirectors.map((d) => (
                  <li key={d.name} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <UserCheck
                        className="h-3.5 w-3.5 shrink-0 text-[var(--success-solid)]"
                        aria-hidden="true"
                      />
                      <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                        {d.name}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
                      Since {d.joinedDate ? formatDisplayDate(d.joinedDate) : '—'} ·{' '}
                      <span className="font-mono-id">{d.filingId}</span>
                    </span>
                  </li>
                ))}

                {narrative.formerDirectors.map((d) => (
                  <li key={d.name} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <UserMinus
                        className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                      <span className="truncate text-[13px] text-[var(--text-secondary)]">
                        {d.name}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
                      Exited {d.leftDate ? formatDisplayDate(d.leftDate) : '—'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {narrative.dataCaveats.length > 0 && (
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              <strong className="font-semibold text-[var(--text-secondary)]">
                Before concluding:
              </strong>{' '}
              Review the{' '}
              <a href="#integrity" className="font-medium text-[var(--accent)] hover:underline">
                {data.anomalyCounts.requiresReview} items requiring manual verification
              </a>{' '}
              in the Data Integrity audit below.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
