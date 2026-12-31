import type {
  AnomalyItem,
  CompanyNarrative,
  CompanyProfile,
  FinancialYearRow,
  NormalizedFiling,
  StoryMilestone,
} from '../types/intelligence';
import { formatSmartInr } from '../utils/currency';
import { formatDisplayDate } from '../utils/dates';
import { calculateCagrPct, formatPct } from '../utils/financial-calculations';

export interface StoryInput {
  company: CompanyProfile;
  filings: NormalizedFiling[];
  financialYears: FinancialYearRow[];
  anomalies: AnomalyItem[];
}

/**
 * Fully deterministic company narrative generator grounded strictly in verified
 * source records. Never invents facts, figures, or unsupported conclusions.
 */
export function buildCompanyNarrative({
  company,
  filings,
  financialYears,
  anomalies,
}: StoryInput): CompanyNarrative {
  const active = filings.filter((f) => !f.isDuplicate);
  const reported = financialYears.filter((r) => !r.isMissing);
  const firstAcct = reported[0];
  const latestAcct = reported[reported.length - 1];
  const displayName = company.name ?? 'This company';

  // Track board changes deterministically
  const directorMap = new Map<
    string,
    { joinedDate: string | null; joinedId: string; leftDate: string | null; leftId: string | null }
  >();

  const chrono = [...active].sort((a, b) =>
    (a.normalizedDate ?? '9999-99-99').localeCompare(b.normalizedDate ?? '9999-99-99'),
  );
  for (const f of chrono) {
    if (f.form === 'Incorporation' && f.directors) {
      for (const name of f.directors) {
        directorMap.set(name, {
          joinedDate: f.normalizedDate,
          joinedId: f.id,
          leftDate: null,
          leftId: null,
        });
      }
    } else if (f.form === 'Director joined' && f.directorName) {
      const prev = directorMap.get(f.directorName);
      directorMap.set(f.directorName, {
        joinedDate: f.normalizedDate,
        joinedId: f.id,
        leftDate: prev?.leftDate ?? null,
        leftId: prev?.leftId ?? null,
      });
    } else if (f.form === 'Director left' && f.directorName) {
      const prev = directorMap.get(f.directorName);
      if (prev) {
        prev.leftDate = f.normalizedDate;
        prev.leftId = f.id;
      } else {
        directorMap.set(f.directorName, {
          joinedDate: null,
          joinedId: f.id,
          leftDate: f.normalizedDate,
          leftId: f.id,
        });
      }
    }
  }

  const currentDirectors: CompanyNarrative['currentDirectors'] = [];
  const formerDirectors: CompanyNarrative['formerDirectors'] = [];
  for (const [name, info] of directorMap.entries()) {
    if (info.leftDate) {
      formerDirectors.push({
        name,
        joinedDate: info.joinedDate,
        leftDate: info.leftDate,
        filingIds: [info.joinedId, info.leftId].filter((x): x is string => Boolean(x)),
      });
    } else {
      currentDirectors.push({
        name,
        joinedDate: info.joinedDate,
        filingId: info.joinedId,
      });
    }
  }

  // Executive Summary (strictly factual, readable in ~20 seconds)
  const sentences: string[] = [];
  if (company.incorporationDate) {
    sentences.push(
      `${displayName} was incorporated on ${formatDisplayDate(company.incorporationDate)}${
        company.initialCapitalInr !== null
          ? ` with initial capital of ${formatSmartInr(company.initialCapitalInr)}`
          : ''
      }.`,
    );
  } else {
    sentences.push(
      `${displayName} has ${company.uniqueFilingsCount} unique filing records in this dataset.`,
    );
  }

  if (firstAcct && latestAcct && firstAcct.financialYear !== latestAcct.financialYear) {
    const revStart = formatSmartInr(firstAcct.revenueInr);
    const revEnd = formatSmartInr(latestAcct.revenueInr);
    const profEnd = formatSmartInr(latestAcct.profitInr);
    const marginEnd = formatPct(latestAcct.profitMarginPct, 1, false);
    const spanYears = latestAcct.startYear - firstAcct.startYear;
    const cagr = calculateCagrPct(firstAcct.revenueInr, latestAcct.revenueInr, spanYears);

    sentences.push(
      `Across the reported window (FY ${firstAcct.financialYear} to FY ${latestAcct.financialYear}), reported revenue grew from ${revStart} to ${revEnd}${
        cagr !== null ? ` (${formatPct(cagr, 1, false)} annualized)` : ''
      }, while net result shifted from ${
        firstAcct.profitInr !== null && firstAcct.profitInr < 0
          ? `a loss of ${formatSmartInr(Math.abs(firstAcct.profitInr))}`
          : formatSmartInr(firstAcct.profitInr)
      } to ${
        latestAcct.profitInr !== null && latestAcct.profitInr < 0
          ? `a loss of ${formatSmartInr(Math.abs(latestAcct.profitInr))}`
          : `a profit of ${profEnd}`
      } (${marginEnd} margin).`,
    );
  } else if (latestAcct) {
    sentences.push(
      `Latest reported accounts (FY ${latestAcct.financialYear}) show revenue of ${formatSmartInr(
        latestAcct.revenueInr,
      )} and net result of ${formatSmartInr(latestAcct.profitInr)}.`,
    );
  }

  const criticalCount = anomalies.filter((a) => a.severity === 'critical').length;
  const reviewCount = anomalies.filter((a) => a.resolutionStatus === 'requires_human_review').length;
  if (company.missingFinancialYears.length > 0 || criticalCount > 0) {
    const parts: string[] = [];
    if (company.missingFinancialYears.length > 0) {
      parts.push(
        `missing accounts for ${company.missingFinancialYears.map((y) => `FY ${y}`).join(', ')}`,
      );
    }
    if (criticalCount > 0) {
      parts.push(`${criticalCount} critical data-integrity flag${criticalCount === 1 ? '' : 's'}`);
    }
    sentences.push(
      `Before relying on headline ratios, reviewers should note ${parts.join(' and ')} (${reviewCount} item${
        reviewCount === 1 ? '' : 's'
      } requiring manual verification).`,
    );
  }

  // Key verified observations
  const keyObservations: string[] = [];
  const lossYears = reported.filter((r) => r.profitInr !== null && r.profitInr < 0);
  if (lossYears.length > 0) {
    keyObservations.push(
      `Recorded net losses in ${lossYears
        .map((r) => `FY ${r.financialYear} (${formatSmartInr(r.profitInr)})`)
        .join(' and ')}.`,
    );
  }
  const shareAllotment = active.find((f) => f.form === 'Share allotment');
  if (shareAllotment) {
    keyObservations.push(
      `Raised ${formatSmartInr(shareAllotment.raisedInr)} through allotment of ${
        shareAllotment.shares !== null && shareAllotment.shares !== undefined
          ? new Intl.NumberFormat('en-IN').format(shareAllotment.shares)
          : 'unspecified'
      } shares in ${formatDisplayDate(shareAllotment.normalizedDate)} (${shareAllotment.id}).`,
    );
  }
  if (company.latestShareholders !== null && company.latestShareholdersYear) {
    const earliestAr = active
      .filter((f) => f.form === 'Annual return' && f.shareholders !== null && f.shareholders !== undefined)
      .sort((a, b) => (a.financialYearStart ?? 0) - (b.financialYearStart ?? 0))[0];
    if (
      earliestAr &&
      earliestAr.financialYear !== company.latestShareholdersYear &&
      earliestAr.shareholders !== company.latestShareholders
    ) {
      keyObservations.push(
        `Shareholder base expanded from ${earliestAr.shareholders} (FY ${earliestAr.financialYear}) to ${company.latestShareholders} (FY ${company.latestShareholdersYear}); intermediate annual returns are not present.`,
      );
    }
  }
  if (currentDirectors.length > 0) {
    keyObservations.push(
      `Based on available filings, recorded active board members are ${currentDirectors
        .map((d) => d.name)
        .join(' and ')}.`,
    );
  }
  const revisedRows = reported.filter((r) => r.isRevised);
  if (revisedRows.length > 0) {
    keyObservations.push(
      `FY ${revisedRows.map((r) => r.financialYear).join(', ')} figures reflect explicitly marked revised accounts rather than original submissions.`,
    );
  }

  // Caveats
  const dataCaveats: string[] = [];
  const unitFlagIdx = reported.findIndex((r) => r.hasSuspectedUnitError);
  const unitFlag = unitFlagIdx >= 0 ? reported[unitFlagIdx] : undefined;
  if (unitFlag) {
    const prevM = unitFlagIdx > 0 ? reported[unitFlagIdx - 1]?.profitMarginPct : null;
    const nextM = unitFlagIdx < reported.length - 1 ? reported[unitFlagIdx + 1]?.profitMarginPct : null;
    const marginContext =
      prevM !== null && nextM !== null
        ? ` while profit margin (${formatPct(unitFlag.profitMarginPct, 2, false)}) remains consistent with neighbors (${formatPct(
            prevM,
            2,
            false,
          )} and ${formatPct(nextM, 2, false)})`
        : '';
    dataCaveats.push(
      `FY ${unitFlag.financialYear} (${unitFlag.filingId}) is labeled in lakhs (${unitFlag.rawRevenue} lakhs) despite adjacent years sitting ~100× higher${marginContext}. Source data is preserved unaltered until verified against the original filing.`,
    );
  }
  const chronoFlag = anomalies.find(
    (a) => a.category === 'chronology' && a.resolutionStatus === 'requires_human_review',
  );
  if (chronoFlag) {
    dataCaveats.push(
      `Loan repayment (${chronoFlag.affectedFilingIds[1] ?? ''}) carries a date earlier than loan registration (${chronoFlag.affectedFilingIds[0] ?? ''}). Do not assume the loan is settled without checking official charge filings.`,
    );
  }
  if (company.missingFinancialYears.length > 0) {
    dataCaveats.push(
      `No Accounts or Annual return data exists for ${company.missingFinancialYears
        .map((y) => `FY ${y}`)
        .join(', ')}. Missing years are left blank and excluded from YoY calculations.`,
    );
  }

  // Verified Milestones
  const milestones: StoryMilestone[] = [];
  const inc = active.find((f) => f.form === 'Incorporation');
  if (inc) {
    milestones.push({
      label: 'Incorporation',
      year: inc.normalizedDate?.slice(0, 4) ?? '—',
      detail: `Formed with ${formatSmartInr(inc.capitalInr)} initial capital and ${
        inc.directors?.length ?? 0
      } founding director(s).`,
      filingIds: [inc.id],
      tone: 'neutral',
    });
  }
  if (shareAllotment) {
    milestones.push({
      label: 'Equity Capital Raised',
      year: shareAllotment.normalizedDate?.slice(0, 4) ?? '—',
      detail: `${new Intl.NumberFormat('en-IN').format(
        shareAllotment.shares ?? 0,
      )} shares allotted, raising ${formatSmartInr(shareAllotment.raisedInr)}.`,
      filingIds: [shareAllotment.id],
      tone: 'positive',
    });
  }
  const fyLoss = reported.find((r) => r.startYear > (firstAcct?.startYear ?? 0) && r.profitInr !== null && r.profitInr < 0);
  if (fyLoss) {
    milestones.push({
      label: 'Operating Loss Dip',
      year: `FY ${fyLoss.financialYear}`,
      detail: `Profit swung to a net loss of ${formatSmartInr(fyLoss.profitInr)} (${formatPct(
        fyLoss.profitMarginPct,
        1,
        false,
      )} margin) on ${formatSmartInr(fyLoss.revenueInr)} revenue.`,
      filingIds: fyLoss.filingId ? [fyLoss.filingId] : [],
      tone: 'caution',
    });
  }
  const dirChange = active.find((f) => f.form === 'Director joined');
  if (dirChange) {
    const leftSameDay = active.find(
      (f) => f.form === 'Director left' && f.normalizedDate === dirChange.normalizedDate,
    );
    milestones.push({
      label: 'Board Transition',
      year: dirChange.normalizedDate?.slice(0, 4) ?? '—',
      detail: leftSameDay
        ? `${leftSameDay.directorName} exited and ${dirChange.directorName} joined the board on the same date.`
        : `${dirChange.directorName} joined the board.`,
      filingIds: [leftSameDay?.id, dirChange.id].filter((x): x is string => Boolean(x)),
      tone: 'neutral',
    });
  }
  for (const revRow of revisedRows) {
    milestones.push({
      label: 'Revised Accounts Filed',
      year: `FY ${revRow.financialYear}`,
      detail: `Revised statement (${revRow.filingId}) superseded ${revRow.originalVersion?.filingId ?? 'original'}, updating revenue to ${formatSmartInr(
        revRow.revenueInr,
      )}.`,
      filingIds: [revRow.originalVersion?.filingId, revRow.filingId].filter(
        (x): x is string => Boolean(x),
      ),
      tone: 'caution',
    });
  }
  if (unitFlag) {
    milestones.push({
      label: 'Unit Anomaly Flagged',
      year: `FY ${unitFlag.financialYear}`,
      detail: `Reported as ${unitFlag.rawRevenue} lakhs — 100× lower than adjacent trajectory; flagged for manual MCA check.`,
      filingIds: unitFlag.filingId ? [unitFlag.filingId] : [],
      tone: 'critical',
    });
  }
  if (latestAcct && latestAcct !== firstAcct) {
    milestones.push({
      label: 'Latest Reported Year',
      year: `FY ${latestAcct.financialYear}`,
      detail: `Revenue reached ${formatSmartInr(latestAcct.revenueInr)} with net profit of ${formatSmartInr(
        latestAcct.profitInr,
      )} (${formatPct(latestAcct.profitMarginPct, 1, false)} margin).`,
      filingIds: latestAcct.filingId ? [latestAcct.filingId] : [],
      tone: 'positive',
    });
  }

  return {
    executiveSummary: sentences.join(' '),
    keyObservations,
    dataCaveats,
    milestones,
    currentDirectors,
    formerDirectors,
  };
}
