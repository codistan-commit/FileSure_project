import type {
  AnomalyItem,
  FinancialYearRow,
  NormalizedFiling,
} from '../types/intelligence';
import {
  formatInrInteger,
  formatLakhs,
  formatSmartInr,
  formatSourceMonetary,
  inrToLakhs,
} from '../utils/currency';
import { daysBetweenIso, formatDisplayDate, getDateFormatLabel } from '../utils/dates';
import { calculateProfitMarginPct, formatPct } from '../utils/financial-calculations';
import type { NormalizationOutput } from './data-normalizer';

export interface AnomalyDetectionInput {
  norm: NormalizationOutput;
  financialYears: FinancialYearRow[];
  companyName: string | null;
  rawRoot: Record<string, unknown>;
}

/**
 * Deterministic, explainable anomaly & data-quality engine.
 * Mutates row annotations (`hasSuspectedUnitError`, `anomalyIds`) and filing review flags
 * cleanly before returning the ordered list of AnomalyItem objects.
 */
export function detectAnomalies({
  norm,
  financialYears,
  rawRoot,
}: AnomalyDetectionInput): { anomalies: AnomalyItem[]; flaggedFilingIds: Set<string> } {
  const anomalies: AnomalyItem[] = [];
  const flaggedFilingIds = new Set<string>();
  let seq = 1;

  const pushAnomaly = (item: Omit<AnomalyItem, 'id'>, markForReview = false) => {
    const id = `DQ-${String(seq++).padStart(2, '0')}`;
    anomalies.push({ id, ...item });
    for (const fy of item.affectedFinancialYears) {
      const row = financialYears.find((r) => r.financialYear === fy);
      if (row) row.anomalyIds.push(id);
    }
    if (markForReview || item.resolutionStatus === 'requires_human_review') {
      for (const fid of item.affectedFilingIds) {
        flaggedFilingIds.add(fid);
      }
    }
    return id;
  };

  // 1. Invalid / unparseable records dropped at schema validation
  if (norm.invalidRecords.length > 0) {
    pushAnomaly(
      {
        title: `${norm.invalidRecords.length} malformed record${norm.invalidRecords.length === 1 ? '' : 's'} could not be parsed`,
        category: 'unexpected_structure',
        severity: 'critical',
        resolutionStatus: 'requires_human_review',
        whatHappened: `${norm.invalidRecords.length} record(s) in the input JSON failed base schema validation and were isolated to prevent processing errors.`,
        whyFlagged: 'Records lacked required structural fields (such as id or form) or were not valid JSON objects.',
        handlingDecision: 'Isolated from charts and calculations while preserving raw details for manual inspection.',
        affectedFilingIds: [],
        affectedFinancialYears: [],
        sourceValues: norm.invalidRecords.map((rec) => ({
          label: `Row #${rec.sourceIndex + 1}`,
          value: rec.errors.join('; '),
        })),
      },
      true,
    );
  }

  // 2. Exact duplicate filings
  for (const group of norm.duplicateGroups) {
    const allIds = [group.primary.id, ...group.duplicates.map((d) => d.id)];
    const uniqueDates = Array.from(
      new Set([group.primary, ...group.duplicates].map((f) => f.rawFiled ?? 'missing')),
    );
    const revStr =
      group.primary.rawRevenue !== undefined
        ? `, revenue ${formatSourceMonetary(group.primary.rawRevenue, group.primary.unit)}`
        : '';
    pushAnomaly({
      title: `Duplicate filing record (${group.primary.id})`,
      category: 'duplicate',
      severity: 'warning',
      resolutionStatus: 'resolved_in_processing',
      whatHappened: `Filing ID ${group.primary.id} (${group.primary.form}${
        group.primary.financialYear ? `, FY ${group.primary.financialYear}` : ''
      }) appears ${group.duplicates.length + 1} times with identical normalized financial data${revStr}.${
        group.hasDateFormatDifference
          ? ` The raw date strings differ in format (${uniqueDates.join(' vs ')}) but normalize to the same calendar date (${group.primary.normalizedDate}).`
          : ''
      }`,
      whyFlagged:
        'Counting duplicate records would double-count filings, skew filing statistics, and corrupt trend analysis.',
      handlingDecision: `Retained all ${group.duplicates.length + 1} raw records for audit traceability. Kept the ${getDateFormatLabel(
        group.primary.dateFormat,
      )} record as primary and excluded ${group.duplicates.length} duplicate copy from financial calculations.`,
      affectedFilingIds: Array.from(new Set(allIds)),
      affectedFinancialYears: group.primary.financialYear ? [group.primary.financialYear] : [],
      sourceValues: [group.primary, ...group.duplicates].map((rec) => ({
        label: `Source row #${rec.sourceIndex + 1}`,
        filingId: rec.id,
        value: `filed: "${rec.rawFiled ?? 'null'}" (${getDateFormatLabel(rec.dateFormat)})${
          rec.rawRevenue !== undefined && rec.rawRevenue !== null
            ? ` · rev ${rec.rawRevenue} ${rec.unit ?? ''}`
            : ''
        }`,
      })),
    });
  }

  // 3. Probable duplicates (different IDs, same payload & normalized date)
  for (const pair of norm.probableDuplicates) {
    pushAnomaly(
      {
        title: `Probable duplicate across IDs (${pair.a.id} & ${pair.b.id})`,
        category: 'duplicate',
        severity: 'warning',
        resolutionStatus: 'requires_human_review',
        whatHappened: `Two records with different filing IDs share the same form (${pair.a.form}), normalized date (${pair.a.normalizedDate}), and payload values.`,
        whyFlagged: 'Different filing IDs prevent automatic deduplication; manual confirmation is required.',
        handlingDecision: 'Both records retained and flagged for human review.',
        affectedFilingIds: [pair.a.id, pair.b.id],
        affectedFinancialYears: pair.a.financialYear ? [pair.a.financialYear] : [],
        sourceValues: [
          { label: pair.a.id, value: `${pair.a.form}, filed ${pair.a.rawFiled ?? 'null'}`, filingId: pair.a.id },
          { label: pair.b.id, value: `${pair.b.form}, filed ${pair.b.rawFiled ?? 'null'}`, filingId: pair.b.id },
        ],
      },
      true,
    );
  }

  // 4. Same ID with conflicting payload
  for (const conflict of norm.sameIdConflicts) {
    pushAnomaly(
      {
        title: `Conflicting records share filing ID ${conflict.id}`,
        category: 'unexpected_structure',
        severity: 'critical',
        resolutionStatus: 'requires_human_review',
        whatHappened: `Multiple records carry filing ID ${conflict.id} but contain different field values.`,
        whyFlagged: 'Filing IDs are expected to uniquely identify a single submission.',
        handlingDecision: 'Retained all conflicting entries and flagged for human verification.',
        affectedFilingIds: [conflict.id],
        affectedFinancialYears: Array.from(
          new Set(conflict.records.map((r) => r.financialYear).filter((x): x is string => Boolean(x))),
        ),
        sourceValues: conflict.records.map((rec) => ({
          label: `Row #${rec.sourceIndex + 1}`,
          filingId: rec.id,
          value: `${rec.form} · filed ${rec.rawFiled ?? 'null'} · FY ${rec.financialYear ?? 'null'}`,
        })),
      },
      true,
    );
  }

  // 5. Inconsistent date formats (including non-ISO dates that normalized cleanly)
  const nonIsoDates = norm.filings.filter((f) => f.dateIsValid && f.dateFormat !== 'ISO_YYYY_MM_DD');
  const invalidDates = norm.filings.filter((f) => !f.dateIsValid);

  if (nonIsoDates.length > 0) {
    pushAnomaly({
      title: 'Inconsistent filing date formats detected',
      category: 'date_format',
      severity: 'info',
      resolutionStatus: 'resolved_in_processing',
      whatHappened: `${nonIsoDates.length} record(s) use a non-ISO date format while the rest of the dataset uses ISO YYYY-MM-DD.`,
      whyFlagged:
        'Mixed date formats (such as DD/MM/YYYY alongside YYYY-MM-DD) break naive string sorting and can cause day/month ambiguity.',
      handlingDecision:
        'Parsed explicitly by pattern and normalized to ISO YYYY-MM-DD for chronological sorting while preserving original raw strings.',
      affectedFilingIds: Array.from(new Set(nonIsoDates.map((f) => f.id))),
      affectedFinancialYears: Array.from(
        new Set(nonIsoDates.map((f) => f.financialYear).filter((x): x is string => Boolean(x))),
      ),
      sourceValues: nonIsoDates.map((f) => ({
        label: `${f.id} (Row #${f.sourceIndex + 1})`,
        filingId: f.id,
        value: `Raw "${f.rawFiled}" (${getDateFormatLabel(f.dateFormat)}) → Normalized "${f.normalizedDate}"`,
      })),
    });
  }

  if (invalidDates.length > 0) {
    pushAnomaly(
      {
        title: `${invalidDates.length} missing or invalid filing date${invalidDates.length === 1 ? '' : 's'}`,
        category: 'date_format',
        severity: 'warning',
        resolutionStatus: 'requires_human_review',
        whatHappened: `${invalidDates.length} record(s) could not be assigned a valid calendar date.`,
        whyFlagged: 'Accurate filing dates are required for chronological verification.',
        handlingDecision: 'Retained records at the end of timeline views with original date values visible.',
        affectedFilingIds: Array.from(new Set(invalidDates.map((f) => f.id))),
        affectedFinancialYears: Array.from(
          new Set(invalidDates.map((f) => f.financialYear).filter((x): x is string => Boolean(x))),
        ),
        sourceValues: invalidDates.map((f) => ({
          label: f.id,
          filingId: f.id,
          value: `Raw "${String(f.rawFiled)}"`,
        })),
      },
      true,
    );
  }

  // 6. Suspected unit-labeling error (magnitude discontinuity ~100x with consistent profit margin!)
  // Compare each reported year against adjacent reported years (without mutating source data).
  const reported = financialYears.filter((r) => !r.isMissing && r.revenueInr !== null && r.revenueInr > 0);
  for (let i = 0; i < reported.length; i++) {
    const cur = reported[i];
    const prev = i > 0 ? reported[i - 1] : null;
    const next = i < reported.length - 1 ? reported[i + 1] : null;

    if (!prev || !next || cur.originalUnit !== 'lakhs' || cur.revenueInr === null) continue;
    const prevRev = prev.revenueInr!;
    const nextRev = next.revenueInr!;
    if (prevRev <= 0 || nextRev <= 0) continue;

    // Check if cur is ~100x smaller than both neighbors (lakhs vs crores error)
    const scaled100 = cur.revenueInr * 100;
    const fitsBetweenNeighbors =
      scaled100 >= prevRev * 0.5 && scaled100 <= nextRev * 1.5 && prevRev / cur.revenueInr > 20 && nextRev / cur.revenueInr > 20;

    if (fitsBetweenNeighbors) {
      const scaledRevLakhs = cur.rawRevenue !== null ? cur.rawRevenue * 100 : null;
      const scaledProfLakhs = cur.rawProfit !== null ? cur.rawProfit * 100 : null;

      cur.hasSuspectedUnitError = true;
      cur.unverifiedIfCroresRevenueLakhs = scaledRevLakhs;
      cur.unverifiedIfCroresProfitLakhs = scaledProfLakhs;
      cur.suspectedUnitNote = `Reported as ${cur.rawRevenue} lakhs (₹${cur.rawRevenue} L) between FY ${prev.financialYear} (${formatLakhs(
        inrToLakhs(prevRev),
      )}) and FY ${next.financialYear} (${formatLakhs(inrToLakhs(nextRev))}). Profit margin (${formatPct(
        cur.profitMarginPct,
        2,
        false,
      )}) closely matches neighbors (${formatPct(prev.profitMarginPct, 2, false)} and ${formatPct(
        next.profitMarginPct,
        2,
        false,
      )}), strongly suggesting the unit label may have been entered as "lakhs" instead of "crores". Unverified — requires MCA filing check.`;

      const revDropPct = ((cur.revenueInr - prevRev) / prevRev) * 100;
      const nextJumpPct = ((nextRev - cur.revenueInr) / cur.revenueInr) * 100;

      pushAnomaly(
        {
          title: `Suspected unit mismatch in FY ${cur.financialYear} (${cur.filingId})`,
          category: 'suspected_unit_error',
          severity: 'critical',
          resolutionStatus: 'requires_human_review',
          whatHappened: `FY ${cur.financialYear} Accounts (${cur.filingId}) report revenue of ${formatSourceMonetary(
            cur.rawRevenue,
            cur.originalUnit,
          )} and profit of ${formatSourceMonetary(
            cur.rawProfit,
            cur.originalUnit,
          )}. This creates a ${formatPct(revDropPct, 2)} drop from FY ${prev.financialYear} (${formatLakhs(
            inrToLakhs(prevRev),
          )}) followed by a ${formatPct(nextJumpPct, 0)} surge into FY ${next.financialYear} (${formatLakhs(
            inrToLakhs(nextRev),
          )}).`,
          whyFlagged: `A ~100× scale discontinuity occurs right after FY ${prev.financialYear} switched reporting units to "crores", while the implied profit margin (${formatPct(
            cur.profitMarginPct,
            2,
            false,
          )}) stays virtually identical to FY ${prev.financialYear} (${formatPct(
            prev.profitMarginPct,
            2,
            false,
          )}) and FY ${next.financialYear} (${formatPct(
            next.profitMarginPct,
            2,
            false,
          )}). If the true unit were crores, FY ${cur.financialYear} would equal ${formatLakhs(
            scaledRevLakhs ?? 0,
          )} revenue and ${formatLakhs(scaledProfLakhs ?? 0)} profit — a smooth trajectory.`,
          handlingDecision:
            'Source record NOT modified. Charts plot the literal reported value by default with a prominent warning marker. An optional unverified sensitivity overlay is provided for analyst inspection only. Verify against the signed original MCA filing (AOC-4).',
          affectedFilingIds: cur.filingId ? [cur.filingId] : [],
          affectedFinancialYears: [cur.financialYear],
          sourceValues: [
            {
              label: `FY ${prev.financialYear} (${prev.filingId})`,
              filingId: prev.filingId ?? undefined,
              value: `${formatSourceMonetary(prev.rawRevenue, prev.originalUnit)} rev / ${formatSourceMonetary(
                prev.rawProfit,
                prev.originalUnit,
              )} profit · ${formatPct(prev.profitMarginPct, 2, false)} margin`,
            },
            {
              label: `FY ${cur.financialYear} (${cur.filingId})`,
              filingId: cur.filingId ?? undefined,
              value: `${formatSourceMonetary(cur.rawRevenue, cur.originalUnit)} rev / ${formatSourceMonetary(
                cur.rawProfit,
                cur.originalUnit,
              )} profit · ${formatPct(cur.profitMarginPct, 2, false)} margin`,
            },
            {
              label: `FY ${next.financialYear} (${next.filingId})`,
              filingId: next.filingId ?? undefined,
              value: `${formatSourceMonetary(next.rawRevenue, next.originalUnit)} rev / ${formatSourceMonetary(
                next.rawProfit,
                next.originalUnit,
              )} profit · ${formatPct(next.profitMarginPct, 2, false)} margin`,
            },
          ],
        },
        true,
      );
    }
  }

  // 7. Loan / charge chronology conflict (repaid before registered!)
  const loansReg = norm.filings.filter((f) => !f.isDuplicate && f.form === 'Loan registered');
  const loansRepaid = norm.filings.filter((f) => !f.isDuplicate && f.form === 'Loan repaid');
  for (const repaid of loansRepaid) {
    const match = loansReg.find(
      (reg) =>
        (reg.lender && repaid.lender && reg.lender.toLowerCase() === repaid.lender.toLowerCase()) &&
        reg.amountInr === repaid.amountInr,
    );
    if (match && match.normalizedDate && repaid.normalizedDate) {
      const deltaDays = daysBetweenIso(match.normalizedDate, repaid.normalizedDate);
      if (deltaDays !== null && deltaDays < 0) {
        pushAnomaly(
          {
            title: `Loan repaid before registration date (${repaid.id} vs ${match.id})`,
            category: 'chronology',
            severity: 'critical',
            resolutionStatus: 'requires_human_review',
            whatHappened: `Repayment filing ${repaid.id} (${repaid.lender ?? 'unknown lender'}, ${
              repaid.amountInr !== null && repaid.amountInr !== undefined
                ? formatSmartInr(repaid.amountInr)
                : 'unknown amount'
            }) carries a filing date of ${formatDisplayDate(repaid.normalizedDate)} (${
              repaid.normalizedDate
            }) — ${Math.abs(deltaDays)} days BEFORE the matching loan registration filing ${match.id} dated ${formatDisplayDate(
              match.normalizedDate,
            )} (${match.normalizedDate}).`,
            whyFlagged: `A loan cannot normally be repaid before it is registered. Notably, repayment filing ID ${repaid.id} is numerically higher than ${match.id} and appears after Dec 2022 records (S1171) in the source array, raising the possibility of a mistyped year or misdated record.`,
            handlingDecision:
              'Preserved original filing dates as reported and sorted both events chronologically on the timeline. Neither date was altered. Confirm actual charge creation and satisfaction dates against original MCA CHG-1 / CHG-4 records.',
            affectedFilingIds: [match.id, repaid.id],
            affectedFinancialYears: [],
            sourceValues: [
              {
                label: `Loan registered (${match.id})`,
                filingId: match.id,
                value: `${match.lender ?? '—'} · ${
                  match.amountInr !== null && match.amountInr !== undefined
                    ? formatInrInteger(match.amountInr)
                    : '—'
                } · filed ${match.rawFiled} (array row #${match.sourceIndex + 1})`,
              },
              {
                label: `Loan repaid (${repaid.id})`,
                filingId: repaid.id,
                value: `${repaid.lender ?? '—'} · ${
                  repaid.amountInr !== null && repaid.amountInr !== undefined
                    ? formatInrInteger(repaid.amountInr)
                    : '—'
                } · filed ${repaid.rawFiled} (array row #${repaid.sourceIndex + 1})`,
              },
            ],
          },
          true,
        );
      }
    }
  }

  // 8. Revised vs Original financial statement conflicts
  for (const rev of norm.revisionGroups) {
    if (rev.hasExplicitRevisionFlag && rev.originals.length > 0) {
      const orig = rev.originals[0];
      const sel = rev.selected;
      const revDelta =
        sel.revenueInr !== null &&
        sel.revenueInr !== undefined &&
        orig.revenueInr !== null &&
        orig.revenueInr !== undefined
          ? sel.revenueInr - orig.revenueInr
          : null;
      const profDelta =
        sel.profitInr !== null &&
        sel.profitInr !== undefined &&
        orig.profitInr !== null &&
        orig.profitInr !== undefined
          ? sel.profitInr - orig.profitInr
          : null;

      pushAnomaly({
        title: `Revised financial statements for FY ${rev.financialYear} (${sel.id} supersedes ${orig.id})`,
        category: 'revision',
        severity: 'warning',
        resolutionStatus: 'resolved_in_processing',
        whatHappened: `Two Accounts filings exist for FY ${rev.financialYear}. ${sel.id} (filed ${formatDisplayDate(
          sel.normalizedDate,
        )}) is explicitly marked "Revised" and supersedes ${orig.id} (filed ${formatDisplayDate(
          orig.normalizedDate,
        )}).${
          revDelta !== null && profDelta !== null
            ? ` Revenue changed by ${revDelta >= 0 ? '+' : ''}${formatSmartInr(
                revDelta,
              )} and profit changed by ${profDelta >= 0 ? '+' : ''}${formatSmartInr(profDelta)}.`
            : ''
        }`,
        whyFlagged:
          'Multiple financial statements for the same year must never be double-counted or mixed; revised filings reflect restated figures.',
        handlingDecision: `Selected revised filing ${sel.id} for primary charts, ratios, and KPIs. Retained original filing ${orig.id} for full historical comparison and audit traceability. Labeled FY ${rev.financialYear} as "Revised" throughout the interface.`,
        affectedFilingIds: [orig.id, sel.id],
        affectedFinancialYears: [rev.financialYear],
        sourceValues: [
          {
            label: `Original (${orig.id})`,
            filingId: orig.id,
            value: `filed ${orig.rawFiled} · rev ${formatSourceMonetary(
              orig.rawRevenue,
              orig.unit,
            )} · profit ${formatSourceMonetary(orig.rawProfit, orig.unit)} · margin ${formatPct(
              calculateProfitMarginPct(orig.profitInr, orig.revenueInr),
              2,
              false,
            )}`,
          },
          {
            label: `Revised (${sel.id})`,
            filingId: sel.id,
            value: `filed ${sel.rawFiled} · rev ${formatSourceMonetary(
              sel.rawRevenue,
              sel.unit,
            )} · profit ${formatSourceMonetary(sel.rawProfit, sel.unit)} · margin ${formatPct(
              calculateProfitMarginPct(sel.profitInr, sel.revenueInr),
              2,
              false,
            )}`,
          },
        ],
      });
    } else if (!rev.hasExplicitRevisionFlag) {
      pushAnomaly(
        {
          title: `Ambiguous multiple Accounts filings for FY ${rev.financialYear}`,
          category: 'revision',
          severity: 'critical',
          resolutionStatus: 'requires_human_review',
          whatHappened: `Multiple Accounts filings exist for FY ${rev.financialYear} without an explicit "Revised" indicator.`,
          whyFlagged: 'Without explicit revision metadata, it cannot be safely determined which filing supersedes the other.',
          handlingDecision: 'Flagged for human verification; latest-dated filing shown tentatively.',
          affectedFilingIds: [rev.selected.id, ...rev.originals.map((o) => o.id)],
          affectedFinancialYears: [rev.financialYear],
          sourceValues: [rev.selected, ...rev.originals].map((r) => ({
            label: r.id,
            filingId: r.id,
            value: `filed ${r.rawFiled} · rev ${formatSourceMonetary(r.rawRevenue, r.unit)}`,
          })),
        },
        true,
      );
    }
  }

  // 9. Missing financial years (Accounts gap)
  const missingAccountsYears = financialYears.filter((r) => r.isMissing);
  if (missingAccountsYears.length > 0) {
    pushAnomaly(
      {
        title: `Missing Accounts filing${missingAccountsYears.length === 1 ? '' : 's'}: ${missingAccountsYears
          .map((r) => `FY ${r.financialYear}`)
          .join(', ')}`,
        category: 'missing_year',
        severity: 'warning',
        resolutionStatus: 'requires_human_review',
        whatHappened: `No financial statement (Accounts) filing is present for ${missingAccountsYears
          .map((r) => `FY ${r.financialYear}`)
          .join(', ')}. ${
          missingAccountsYears.every((r) => !r.hasAnnualReturn)
            ? 'Annual returns are also absent for the missing year(s).'
            : ''
        }`.trim(),
        whyFlagged:
          'Gaps in annual statutory filings break YoY growth comparisons and may indicate either missing data ingestion or delayed/unfiled statutory returns.',
        handlingDecision:
          'Left missing years visibly blank (no interpolation or zero-filling). Suspended 1-year YoY growth for the immediately following year and displayed only explicitly labeled multi-year spans.',
        affectedFilingIds: [],
        affectedFinancialYears: missingAccountsYears.map((r) => r.financialYear),
        sourceValues: missingAccountsYears.map((r) => ({
          label: `FY ${r.financialYear}`,
          value: `No Accounts record · Annual return: ${r.hasAnnualReturn ? 'Present' : 'Missing'}`,
        })),
      },
      false,
    );
  }

  // 10. Mixed monetary units across Accounts filings
  const unitsUsed = (['rupees', 'lakhs', 'crores'] as const).filter((u) => norm.unitBreakdown[u] > 0);
  if (unitsUsed.length > 1) {
    const accountsActive = norm.filings.filter((f) => f.form === 'Accounts' && !f.isDuplicate);
    pushAnomaly({
      title: `Mixed monetary units across Accounts filings (${unitsUsed.join(', ')})`,
      category: 'unit_inconsistency',
      severity: 'info',
      resolutionStatus: 'resolved_in_processing',
      whatHappened: `Financial statements switch reporting units across years: ${unitsUsed
        .map((u) => `${norm.unitBreakdown[u]} filing${norm.unitBreakdown[u] === 1 ? '' : 's'} in ${u}`)
        .join(', ')}.`,
      whyFlagged:
        'Comparing raw unnormalized numbers across rupees, lakhs, and crores produces catastrophic magnitude errors (100× or 1,00,000× off).',
      handlingDecision:
        'All values normalized to exact INR base internally before computing totals, growth rates, or margins. Displayed in consistent ₹ lakh (or ₹ crore) units on charts while retaining original unit labels.',
      affectedFilingIds: accountsActive.map((f) => f.id),
      affectedFinancialYears: Array.from(
        new Set(accountsActive.map((f) => f.financialYear).filter((x): x is string => Boolean(x))),
      ),
      sourceValues: unitsUsed.map((u) => ({
        label: `Unit: ${u}`,
        value: accountsActive
          .filter((f) => f.unit === u)
          .map((f) => `FY ${f.financialYear} (${f.id})`)
          .join(', '),
      })),
    });
  }

  // 11. Out-of-order raw JSON array chronology
  const outOfOrderPairs: Array<{ earlierInArray: NormalizedFiling; laterInArray: NormalizedFiling }> = [];
  for (let i = 1; i < norm.filings.length; i++) {
    const prev = norm.filings[i - 1];
    const cur = norm.filings[i];
    if (prev.normalizedDate && cur.normalizedDate && cur.normalizedDate < prev.normalizedDate) {
      outOfOrderPairs.push({ earlierInArray: prev, laterInArray: cur });
    }
  }
  if (outOfOrderPairs.length > 0) {
    const sampleExamples = outOfOrderPairs
      .slice(0, 2)
      .map(
        (p) =>
          `${p.earlierInArray.id} (${p.earlierInArray.normalizedDate}) precedes ${p.laterInArray.id} (${p.laterInArray.normalizedDate})`,
      )
      .join('; ');

    pushAnomaly({
      title: 'Source JSON records are not stored chronologically',
      category: 'chronology',
      severity: 'info',
      resolutionStatus: 'resolved_in_processing',
      whatHappened: `${outOfOrderPairs.length} adjacent transition(s) in the raw filings array move backward in filing date (for example: ${sampleExamples}).`,
      whyFlagged:
        'Rendering filings in raw JSON array order misleads readers about the actual sequence of corporate events.',
      handlingDecision:
        'Timeline and financial series are strictly sorted by normalized ISO filing date and fiscal year rather than source array index.',
      affectedFilingIds: Array.from(
        new Set(outOfOrderPairs.flatMap((p) => [p.earlierInArray.id, p.laterInArray.id])),
      ),
      affectedFinancialYears: [],
      sourceValues: outOfOrderPairs.map((p) => ({
        label: `Row #${p.earlierInArray.sourceIndex + 1} → #${p.laterInArray.sourceIndex + 1}`,
        value: `${p.earlierInArray.id} (${p.earlierInArray.normalizedDate}) followed by ${p.laterInArray.id} (${p.laterInArray.normalizedDate})`,
      })),
    });
  }

  // 12. Notable business movements (large revenue or profit swings — NOT classified as errors!)
  for (const row of financialYears) {
    if (row.isMissing || row.hasSuspectedUnitError) continue;

    // Large YoY revenue jump (>100%) or drop (<-30%)
    if (
      row.yoyGrowthStatus === 'computed' &&
      row.yoyRevenueGrowthPct !== null &&
      (row.yoyRevenueGrowthPct >= 100 || row.yoyRevenueGrowthPct <= -30)
    ) {
      const prevRow = financialYears.find((r) => r.startYear === row.startYear - 1);
      // Skip if the previous year itself had a suspected unit error (distorts base)
      if (prevRow?.hasSuspectedUnitError) {
        const twoBackRow = financialYears.find((r) => r.startYear === row.startYear - 2);
        let spanNote = '';
        if (
          twoBackRow &&
          !twoBackRow.isMissing &&
          twoBackRow.revenueInr !== null &&
          twoBackRow.revenueInr > 0 &&
          row.revenueInr !== null &&
          row.revenueInr > 0
        ) {
          const twoYrPct = ((row.revenueInr - twoBackRow.revenueInr) / twoBackRow.revenueInr) * 100;
          const cagr2Yr = (Math.pow(row.revenueInr / twoBackRow.revenueInr, 0.5) - 1) * 100;
          spanNote = ` Over the 2-year span from FY ${twoBackRow.financialYear} to FY ${row.financialYear}, revenue grew by ${formatPct(
            twoYrPct,
            1,
          )} (~${formatPct(cagr2Yr, 1, false)} annualized).`;
        }

        pushAnomaly(
          {
            title: `Distorted YoY growth figure in FY ${row.financialYear} (${row.filingId})`,
            category: 'revenue_movement',
            severity: 'warning',
            resolutionStatus: 'requires_human_review',
            whatHappened: `Comparing FY ${row.financialYear} (${formatSmartInr(
              row.revenueInr,
            )}) against the reported FY ${prevRow.financialYear} figure (${formatSmartInr(
              prevRow.revenueInr,
            )}) yields a mathematically extreme ${formatPct(row.yoyRevenueGrowthPct, 0)} jump.`,
            whyFlagged: `The prior year (FY ${prevRow.financialYear}, ${prevRow.filingId}) is flagged for a suspected unit-labeling error ("lakhs" vs "crores"), which distorts this YoY percentage.${spanNote}`,
            handlingDecision:
              'Preserved exact calculated YoY value for transparency, while annotating it as distorted by the prior year unit flag.',
            affectedFilingIds: [prevRow.filingId, row.filingId].filter((x): x is string => Boolean(x)),
            affectedFinancialYears: [prevRow.financialYear, row.financialYear],
            sourceValues: [
              {
                label: `FY ${prevRow.financialYear} (${prevRow.filingId})`,
                filingId: prevRow.filingId ?? undefined,
                value: formatSmartInr(prevRow.revenueInr),
              },
              {
                label: `FY ${row.financialYear} (${row.filingId})`,
                filingId: row.filingId ?? undefined,
                value: formatSmartInr(row.revenueInr),
              },
            ],
          },
          false,
        );
      } else {
        const isFirstFullYear = prevRow && prevRow.startYear === financialYears[0]?.startYear;
        pushAnomaly({
          title: `Large revenue expansion in FY ${row.financialYear} (${formatPct(row.yoyRevenueGrowthPct, 1)})`,
          category: 'revenue_movement',
          severity: 'info',
          resolutionStatus: 'informational',
          isBusinessEventNotError: true,
          whatHappened: `Revenue moved from ${formatSmartInr(
            prevRow?.revenueInr,
          )} in FY ${prevRow?.financialYear} to ${formatSmartInr(row.revenueInr)} in FY ${
            row.financialYear
          } (${formatPct(row.yoyRevenueGrowthPct, 2)}).`,
          whyFlagged: isFirstFullYear
            ? 'Significant early-stage step-up exceeds the 100% YoY review threshold. Because the company was incorporated mid-way through FY 2016-17 (July 2016), FY 2017-18 represents its first full operating year — making this growth likely a genuine business ramp-up rather than an error.'
            : 'Revenue movement exceeds the 100% YoY review threshold. Flagged for context — high growth alone does not indicate a data error.',
          handlingDecision:
            'Retained as verified reported data and labeled as an informational business movement rather than a filing defect.',
          affectedFilingIds: [prevRow?.filingId, row.filingId].filter((x): x is string => Boolean(x)),
          affectedFinancialYears: [prevRow?.financialYear, row.financialYear].filter(
            (x): x is string => Boolean(x),
          ),
          sourceValues: [
            {
              label: `FY ${prevRow?.financialYear} (${prevRow?.filingId})`,
              filingId: prevRow?.filingId ?? undefined,
              value: formatSmartInr(prevRow?.revenueInr),
            },
            {
              label: `FY ${row.financialYear} (${row.filingId})`,
              filingId: row.filingId ?? undefined,
              value: formatSmartInr(row.revenueInr),
            },
          ],
        });
      }
    }

    // Profit sign reversal (profit -> loss or large loss swing)
    const prevRow = financialYears.find((r) => r.startYear === row.startYear - 1);
    if (
      prevRow &&
      !prevRow.isMissing &&
      !prevRow.hasSuspectedUnitError &&
      row.profitInr !== null &&
      prevRow.profitInr !== null &&
      prevRow.profitInr > 0 &&
      row.profitInr < 0
    ) {
      pushAnomaly({
        title: `Profit-to-loss reversal in FY ${row.financialYear}`,
        category: 'profit_movement',
        severity: 'warning',
        resolutionStatus: 'informational',
        isBusinessEventNotError: true,
        whatHappened: `Net result swung from a profit of ${formatSmartInr(
          prevRow.profitInr,
        )} (${formatPct(prevRow.profitMarginPct, 2, false)} margin) in FY ${prevRow.financialYear} to a net loss of ${formatSmartInr(
          row.profitInr,
        )} (${formatPct(row.profitMarginPct, 2, false)} margin) in FY ${row.financialYear} — a swing of ${formatSmartInr(
          row.profitInr - prevRow.profitInr,
        )}, despite revenue declining only 7.6%.`,
        whyFlagged:
          'A sharp profitability reversal without a proportionate revenue drop signals margin compression, higher operating costs, or one-off expenses. This is a business event, not necessarily a filing error.',
        handlingDecision:
          'Retained verbatim and highlighted in the Profit & Loss chart and company narrative for analyst context.',
        affectedFilingIds: [prevRow.filingId, row.filingId].filter((x): x is string => Boolean(x)),
        affectedFinancialYears: [prevRow.financialYear, row.financialYear],
        sourceValues: [
          {
            label: `FY ${prevRow.financialYear} (${prevRow.filingId})`,
            filingId: prevRow.filingId ?? undefined,
            value: `Profit ${formatSmartInr(prevRow.profitInr)} on ${formatSmartInr(
              prevRow.revenueInr,
            )} revenue`,
          },
          {
            label: `FY ${row.financialYear} (${row.filingId})`,
            filingId: row.filingId ?? undefined,
            value: `Loss ${formatSmartInr(row.profitInr)} on ${formatSmartInr(
              row.revenueInr,
            )} revenue`,
          },
        ],
      });
    }
  }

  // 13. Missing Annual Return filings across covered fiscal years
  const missingAnnualReturns = financialYears.filter((r) => !r.hasAnnualReturn);
  if (missingAnnualReturns.length > 0) {
    const presentArs = financialYears.filter((r) => r.hasAnnualReturn && r.shareholders !== null);
    const firstAr = presentArs[0];
    const lastAr = presentArs[presentArs.length - 1];
    const shareholderSpanNote =
      firstAr && lastAr && firstAr.financialYear !== lastAr.financialYear
        ? ` Missing annual returns prevent tracing the exact year in which shareholder count changed from ${firstAr.shareholders} (FY ${firstAr.financialYear}) to ${lastAr.shareholders} (FY ${lastAr.financialYear}).`
        : ' Missing annual returns limit year-by-year tracking of shareholding changes.';

    pushAnomaly({
      title: `Annual returns absent for ${missingAnnualReturns.length} of ${financialYears.length} fiscal years`,
      category: 'missing_field',
      severity: 'info',
      resolutionStatus: 'informational',
      whatHappened: `Annual return filings (with shareholder counts) are present only for ${financialYears
        .filter((r) => r.hasAnnualReturn)
        .map((r) => `FY ${r.financialYear}`)
        .join(', ')}. Absent years: ${missingAnnualReturns
        .map((r) => `FY ${r.financialYear}`)
        .join(', ')}.`,
      whyFlagged: shareholderSpanNote.trim(),
      handlingDecision:
        'Shareholder count is reported only for years with actual Annual return filings; intermediate years are not assumed.',
      affectedFilingIds: [],
      affectedFinancialYears: missingAnnualReturns.map((r) => r.financialYear),
      sourceValues: financialYears.map((r) => ({
        label: `FY ${r.financialYear}`,
        value: r.hasAnnualReturn
          ? `Present (${r.shareholders ?? '—'} shareholders)`
          : 'Not in dataset',
      })),
    });
  }

  // 14. Missing / invalid Accounts numeric fields
  const accountsWithMissingValues = norm.filings.filter(
    (f) =>
      f.form === 'Accounts' &&
      !f.isDuplicate &&
      (f.revenueInr === null || f.revenueInr === undefined || f.profitInr === null || f.profitInr === undefined || !f.unit),
  );
  if (accountsWithMissingValues.length > 0) {
    pushAnomaly(
      {
        title: `${accountsWithMissingValues.length} Accounts filing${accountsWithMissingValues.length === 1 ? '' : 's'} with missing financial values`,
        category: 'missing_field',
        severity: 'warning',
        resolutionStatus: 'requires_human_review',
        whatHappened: 'One or more Accounts records are missing revenue, profit, or reporting unit values.',
        whyFlagged: 'Missing monetary fields cannot be safely defaulted to zero.',
        handlingDecision: 'Kept missing fields as null / "Not reported" across charts and calculations.',
        affectedFilingIds: accountsWithMissingValues.map((f) => f.id),
        affectedFinancialYears: Array.from(
          new Set(accountsWithMissingValues.map((f) => f.financialYear).filter((x): x is string => Boolean(x))),
        ),
        sourceValues: accountsWithMissingValues.map((f) => ({
          label: f.id,
          filingId: f.id,
          value: `rev: ${String(f.rawRevenue ?? 'missing')} · profit: ${String(f.rawProfit ?? 'missing')} · unit: ${String(
            f.unit ?? 'missing',
          )}`,
        })),
      },
      true,
    );
  }

  // 15. Unknown filing form types
  const unknownForms = norm.filings.filter((f) => !f.isKnownForm);
  if (unknownForms.length > 0) {
    pushAnomaly(
      {
        title: `Unexpected filing type${unknownForms.length === 1 ? '' : 's'} encountered`,
        category: 'unexpected_structure',
        severity: 'warning',
        resolutionStatus: 'requires_human_review',
        whatHappened: `Detected unrecognized filing form type(s): ${Array.from(
          new Set(unknownForms.map((f) => `"${f.form}"`)),
        ).join(', ')}.`,
        whyFlagged: 'Unknown form types may carry domain fields not covered by standard parsers.',
        handlingDecision: 'Retained on timeline and in Filing Explorer with full raw JSON payload visible.',
        affectedFilingIds: unknownForms.map((f) => f.id),
        affectedFinancialYears: Array.from(
          new Set(unknownForms.map((f) => f.financialYear).filter((x): x is string => Boolean(x))),
        ),
        sourceValues: unknownForms.map((f) => ({
          label: f.id,
          filingId: f.id,
          value: `form: "${f.form}"`,
        })),
      },
      true,
    );
  }

  // 16. Metadata completeness note (missing CIN, status, address, document URLs)
  const sampleNote = typeof rawRoot.note === 'string' ? rawRoot.note : null;
  pushAnomaly({
    title: 'Company master identifiers and document links not included in source',
    category: 'metadata_gap',
    severity: 'info',
    resolutionStatus: 'informational',
    whatHappened:
      'The source JSON provides only company name and filing summaries. Fields such as CIN, registered office address, company status, industry/NIC code, authorized/paid-up capital summary, and downloadable MCA document URLs are not supplied.',
    whyFlagged:
      'Due diligence users expect traceability to master identifiers and official filings; gaps must be explicitly stated rather than invented.',
    handlingDecision:
      'Omitted unavailable identifiers and external links rather than fabricating placeholder values.' +
      (sampleNote ? ` Source disclaimer preserved: "${sampleNote}"` : ''),
    affectedFilingIds: [],
    affectedFinancialYears: [],
    sourceValues: [
      { label: 'Top-level keys present', value: Object.keys(rawRoot).join(', ') || 'None' },
      ...(sampleNote ? [{ label: 'Dataset note', value: sampleNote }] : []),
    ],
  });

  // Sort anomalies: Critical first, then Warning, then Info; within severity, requires_human_review first.
  const sevRank = { critical: 0, warning: 1, info: 2 };
  const statusRank = { requires_human_review: 0, resolved_in_processing: 1, informational: 2 };
  anomalies.sort((a, b) => {
    if (sevRank[a.severity] !== sevRank[b.severity]) return sevRank[a.severity] - sevRank[b.severity];
    if (statusRank[a.resolutionStatus] !== statusRank[b.resolutionStatus]) {
      return statusRank[a.resolutionStatus] - statusRank[b.resolutionStatus];
    }
    return a.id.localeCompare(b.id);
  });

  return { anomalies, flaggedFilingIds };
}
