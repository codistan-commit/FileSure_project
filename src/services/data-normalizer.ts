import {
  AccountsFieldsSchema,
  AnnualReturnFieldsSchema,
  BaseFilingSchema,
  DirectorEventFieldsSchema,
  IncorporationFieldsSchema,
  KNOWN_FILING_FORMS,
  LoanFieldsSchema,
  ShareAllotmentFieldsSchema,
} from '../schemas/filings-schema';
import type {
  FilingCategory,
  FinancialYearRow,
  MonetaryUnit,
  NormalizedFiling,
  TimelineEvent,
} from '../types/intelligence';
import {
  formatInrInteger,
  formatSmartInr,
  formatSourceMonetary,
  inrToCrores,
  inrToLakhs,
  normalizeToInr,
} from '../utils/currency';
import {
  formatDisplayDate,
  formatFinancialYearFromStart,
  parseFilingDate,
  parseFinancialYearStart,
} from '../utils/dates';
import {
  calculateProfitChangePct,
  calculateProfitMarginPct,
  calculateRevenueGrowthPct,
} from '../utils/financial-calculations';

export function getFilingCategory(form: string): FilingCategory {
  switch (form) {
    case 'Incorporation':
      return 'Formation';
    case 'Accounts':
      return 'Financials';
    case 'Annual return':
      return 'Compliance';
    case 'Share allotment':
      return 'Capital';
    case 'Loan registered':
    case 'Loan repaid':
      return 'Charges & Loans';
    case 'Director joined':
    case 'Director left':
      return 'Governance';
    default:
      return 'Other';
  }
}

function stableDomainSignature(f: NormalizedFiling): string {
  const payload = {
    form: f.form,
    normalizedDate: f.normalizedDate,
    financialYear: f.financialYear,
    unit: f.unit ?? null,
    revenueInr: f.revenueInr ?? null,
    profitInr: f.profitInr ?? null,
    shareholders: f.shareholders ?? null,
    capitalInr: f.capitalInr ?? null,
    shares: f.shares ?? null,
    raisedInr: f.raisedInr ?? null,
    lender: f.lender ?? null,
    amountInr: f.amountInr ?? null,
    directorName: f.directorName ?? null,
    directors: f.directors ? [...f.directors].sort() : null,
    isRevised: f.isRevised,
  };
  return JSON.stringify(payload);
}

function buildHumanSummary(f: Omit<NormalizedFiling, 'summaryTitle' | 'summaryDescription'>): {
  summaryTitle: string;
  summaryDescription: string;
} {
  const fyLabel = f.financialYear ? `FY ${f.financialYear}` : null;
  switch (f.form) {
    case 'Incorporation': {
      const cap =
        f.capitalInr !== null && f.capitalInr !== undefined
          ? ` with initial capital of ${formatInrInteger(f.capitalInr)}`
          : '';
      const dirs =
        f.directors && f.directors.length > 0
          ? ` Initial directors: ${f.directors.join(', ')}.`
          : '';
      return {
        summaryTitle: 'Company incorporated',
        summaryDescription: `Incorporation recorded${cap}.${dirs}`.trim(),
      };
    }
    case 'Accounts': {
      const rev =
        f.revenueInr !== null && f.revenueInr !== undefined
          ? formatSmartInr(f.revenueInr)
          : 'missing revenue';
      const prof =
        f.profitInr !== null && f.profitInr !== undefined
          ? formatSmartInr(f.profitInr)
          : 'missing profit';
      const tag = f.isRevised ? ' (Revised)' : '';
      return {
        summaryTitle: `${fyLabel ?? 'Financial'} accounts filed${tag}`,
        summaryDescription: `Reported revenue ${rev} and ${
          f.profitInr !== null && f.profitInr !== undefined && f.profitInr < 0
            ? `net loss ${prof}`
            : `net profit ${prof}`
        } (source unit: ${f.unit ?? 'unspecified'}).`,
      };
    }
    case 'Annual return': {
      const sh =
        f.shareholders !== null && f.shareholders !== undefined
          ? `${f.shareholders} shareholder${f.shareholders === 1 ? '' : 's'} reported.`
          : 'Shareholder count not reported.';
      return {
        summaryTitle: `${fyLabel ?? ''} annual return filed`.trim(),
        summaryDescription: sh,
      };
    }
    case 'Share allotment': {
      const parts: string[] = [];
      if (f.shares !== null && f.shares !== undefined) {
        parts.push(`${new Intl.NumberFormat('en-IN').format(f.shares)} shares allotted`);
      }
      if (f.raisedInr !== null && f.raisedInr !== undefined) {
        parts.push(`raising ${formatSmartInr(f.raisedInr)}`);
      }
      return {
        summaryTitle: 'Share allotment recorded',
        summaryDescription:
          parts.length > 0
            ? `${parts.join(', ')}. Face value and share premium split not specified in source.`
            : 'Share allotment filing recorded without detailed quantities.',
      };
    }
    case 'Loan registered': {
      const lender = f.lender ?? 'unspecified lender';
      const amt =
        f.amountInr !== null && f.amountInr !== undefined
          ? formatSmartInr(f.amountInr)
          : 'unspecified amount';
      return {
        summaryTitle: `Loan registered — ${lender}`,
        summaryDescription: `Loan charge of ${amt} registered with ${lender}.`,
      };
    }
    case 'Loan repaid': {
      const lender = f.lender ?? 'unspecified lender';
      const amt =
        f.amountInr !== null && f.amountInr !== undefined
          ? formatSmartInr(f.amountInr)
          : 'unspecified amount';
      return {
        summaryTitle: `Loan repaid — ${lender}`,
        summaryDescription: `Repayment of ${amt} recorded for lender ${lender}.`,
      };
    }
    case 'Director joined':
      return {
        summaryTitle: `Director appointed — ${f.directorName ?? 'Name unavailable'}`,
        summaryDescription: f.directorName
          ? `${f.directorName} recorded as joining the board.`
          : 'Director appointment filing recorded without a name.',
      };
    case 'Director left':
      return {
        summaryTitle: `Director resigned / ceased — ${f.directorName ?? 'Name unavailable'}`,
        summaryDescription: f.directorName
          ? `${f.directorName} recorded as leaving the board.`
          : 'Director cessation filing recorded without a name.',
      };
    default:
      return {
        summaryTitle: `Filing recorded (${f.form})`,
        summaryDescription: `Unrecognized filing form type "${f.form}" preserved from source data for manual review.`,
      };
  }
}

export interface NormalizationOutput {
  filings: NormalizedFiling[];
  invalidRecords: Array<{ sourceIndex: number; raw: unknown; errors: string[] }>;
  duplicateGroups: Array<{
    primary: NormalizedFiling;
    duplicates: NormalizedFiling[];
    hasDateFormatDifference: boolean;
  }>;
  probableDuplicates: Array<{ a: NormalizedFiling; b: NormalizedFiling }>;
  sameIdConflicts: Array<{ id: string; records: NormalizedFiling[] }>;
  unitBreakdown: Record<MonetaryUnit, number>;
  formBreakdown: Array<{ form: string; count: number; uniqueCount: number }>;
  revisionGroups: Array<{
    financialYear: string;
    selected: NormalizedFiling;
    originals: NormalizedFiling[];
    hasExplicitRevisionFlag: boolean;
  }>;
}

export function normalizeFilings(rawFilings: unknown[]): NormalizationOutput {
  const filings: NormalizedFiling[] = [];
  const invalidRecords: Array<{ sourceIndex: number; raw: unknown; errors: string[] }> = [];

  for (let i = 0; i < rawFilings.length; i++) {
    const rawEntry = rawFilings[i];
    if (typeof rawEntry !== 'object' || rawEntry === null || Array.isArray(rawEntry)) {
      invalidRecords.push({
        sourceIndex: i,
        raw: rawEntry,
        errors: ['Record is not a JSON object.'],
      });
      continue;
    }

    const baseParsed = BaseFilingSchema.safeParse(rawEntry);
    if (!baseParsed.success) {
      invalidRecords.push({
        sourceIndex: i,
        raw: rawEntry,
        errors: baseParsed.error.issues.map((iss) => `${iss.path.join('.') || 'record'}: ${iss.message}`),
      });
      continue;
    }

    const base = baseParsed.data;
    const rawObj = rawEntry as Record<string, unknown>;
    const validationIssues: string[] = [];
    const parsedDate = parseFilingDate(base.filed ?? null);
    if (!parsedDate.isValid) {
      validationIssues.push(
        parsedDate.format === 'MISSING'
          ? 'Missing filing date.'
          : `Unparseable filing date: "${String(base.filed)}".`,
      );
    }

    const fyRaw = typeof base.financial_year === 'string' ? base.financial_year.trim() : null;
    const fyStart = parseFinancialYearStart(fyRaw);
    if (fyRaw && fyStart === null) {
      validationIssues.push(`Unexpected financial year format: "${fyRaw}".`);
    }

    const isKnownForm = KNOWN_FILING_FORMS.has(base.form);
    if (!isKnownForm) {
      validationIssues.push(`Unknown filing form type: "${base.form}".`);
    }

    const noteText = typeof base.note === 'string' ? base.note : '';
    const isRevised = /\brevised\b/i.test(noteText);

    const baseRecord: Omit<NormalizedFiling, 'summaryTitle' | 'summaryDescription'> = {
      sourceIndex: i,
      id: base.id,
      form: base.form,
      isKnownForm,
      category: getFilingCategory(base.form),
      rawFiled: base.filed ?? null,
      normalizedDate: parsedDate.normalizedDate,
      dateFormat: parsedDate.format,
      dateIsValid: parsedDate.isValid,
      financialYear: fyRaw,
      financialYearStart: fyStart,
      isRevised,
      isOriginalSuperseded: false,
      isDuplicate: false,
      duplicateOfIndex: null,
      processingStatus: 'processed',
      reviewFlags: [],
      raw: rawObj,
      validationIssues,
    };

    // Parse domain fields safely
    if (base.form === 'Accounts') {
      const acctParsed = AccountsFieldsSchema.safeParse(rawObj);
      if (acctParsed.success) {
        const { unit, revenue, profit } = acctParsed.data;
        baseRecord.unit = unit;
        baseRecord.rawRevenue = revenue;
        baseRecord.rawProfit = profit;
        baseRecord.revenueInr = normalizeToInr(revenue, unit);
        baseRecord.profitInr = normalizeToInr(profit, unit);
      } else {
        // Capture whatever valid subfields exist without crashing
        const maybeUnit = rawObj.unit;
        if (maybeUnit === 'rupees' || maybeUnit === 'lakhs' || maybeUnit === 'crores') {
          baseRecord.unit = maybeUnit;
        }
        const maybeRev = rawObj.revenue;
        if (typeof maybeRev === 'number' && Number.isFinite(maybeRev)) {
          baseRecord.rawRevenue = maybeRev;
          if (baseRecord.unit) baseRecord.revenueInr = normalizeToInr(maybeRev, baseRecord.unit);
        } else {
          baseRecord.rawRevenue = null;
          baseRecord.revenueInr = null;
        }
        const maybeProf = rawObj.profit;
        if (typeof maybeProf === 'number' && Number.isFinite(maybeProf)) {
          baseRecord.rawProfit = maybeProf;
          if (baseRecord.unit) baseRecord.profitInr = normalizeToInr(maybeProf, baseRecord.unit);
        } else {
          baseRecord.rawProfit = null;
          baseRecord.profitInr = null;
        }
        validationIssues.push(
          ...acctParsed.error.issues.map(
            (iss) => `Accounts field "${iss.path.join('.') || 'unknown'}": ${iss.message}`,
          ),
        );
      }
      if (!fyRaw) {
        validationIssues.push('Accounts filing is missing financial_year.');
      }
    } else if (base.form === 'Incorporation') {
      const parsed = IncorporationFieldsSchema.safeParse(rawObj);
      if (parsed.success) {
        baseRecord.directors = parsed.data.directors;
        baseRecord.capitalInr = parsed.data.capital_inr ?? null;
      } else {
        validationIssues.push('Incorporation fields did not match expected types.');
      }
    } else if (base.form === 'Annual return') {
      const parsed = AnnualReturnFieldsSchema.safeParse(rawObj);
      if (parsed.success) {
        baseRecord.shareholders = parsed.data.shareholders ?? null;
      } else {
        validationIssues.push('Annual return shareholders field is invalid.');
      }
    } else if (base.form === 'Share allotment') {
      const parsed = ShareAllotmentFieldsSchema.safeParse(rawObj);
      if (parsed.success) {
        baseRecord.shares = parsed.data.shares ?? null;
        baseRecord.raisedInr = parsed.data.raised_inr ?? null;
      } else {
        validationIssues.push('Share allotment fields did not match expected types.');
      }
    } else if (base.form === 'Loan registered' || base.form === 'Loan repaid') {
      const parsed = LoanFieldsSchema.safeParse(rawObj);
      if (parsed.success) {
        baseRecord.lender = parsed.data.lender ?? null;
        baseRecord.amountInr = parsed.data.amount_inr ?? null;
      } else {
        validationIssues.push('Loan filing fields did not match expected types.');
      }
    } else if (base.form === 'Director joined' || base.form === 'Director left') {
      const parsed = DirectorEventFieldsSchema.safeParse(rawObj);
      if (parsed.success) {
        baseRecord.directorName = parsed.data.name ?? null;
      } else {
        validationIssues.push('Director event name field is invalid.');
      }
    }

    const summary = buildHumanSummary(baseRecord);
    filings.push({
      ...baseRecord,
      ...summary,
    });
  }

  // Exact duplicate detection: group by ID + normalized signature
  const duplicateGroups: NormalizationOutput['duplicateGroups'] = [];
  const sameIdConflicts: NormalizationOutput['sameIdConflicts'] = [];
  const byId = new Map<string, NormalizedFiling[]>();
  for (const f of filings) {
    const list = byId.get(f.id) ?? [];
    list.push(f);
    byId.set(f.id, list);
  }

  for (const [id, group] of byId.entries()) {
    if (group.length < 2) continue;
    const bySig = new Map<string, NormalizedFiling[]>();
    for (const item of group) {
      const sig = stableDomainSignature(item);
      const list = bySig.get(sig) ?? [];
      list.push(item);
      bySig.set(sig, list);
    }

    for (const identicalGroup of bySig.values()) {
      if (identicalGroup.length < 2) continue;
      // Prefer ISO date format record as canonical primary when duplicates differ only in raw date format
      const sorted = [...identicalGroup].sort((a, b) => {
        const aIso = a.dateFormat === 'ISO_YYYY_MM_DD' ? 0 : 1;
        const bIso = b.dateFormat === 'ISO_YYYY_MM_DD' ? 0 : 1;
        if (aIso !== bIso) return aIso - bIso;
        return a.sourceIndex - b.sourceIndex;
      });
      const primary = sorted[0];
      const duplicates = sorted.slice(1);
      const uniqueRawDates = new Set(identicalGroup.map((x) => x.rawFiled ?? ''));
      for (const dup of duplicates) {
        dup.isDuplicate = true;
        dup.duplicateOfIndex = primary.sourceIndex;
        dup.processingStatus = 'duplicate_excluded';
        dup.reviewFlags.push('Duplicate filing excluded from calculations');
      }
      duplicateGroups.push({
        primary,
        duplicates,
        hasDateFormatDifference: uniqueRawDates.size > 1,
      });
    }

    if (bySig.size > 1) {
      const uniqueNonDup = Array.from(bySig.values()).map((g) => g[0]);
      sameIdConflicts.push({ id, records: uniqueNonDup });
      for (const rec of uniqueNonDup) {
        rec.processingStatus = 'flagged_review';
        rec.reviewFlags.push('Conflicting records share this filing ID');
      }
    }
  }

  // Probable duplicate detection (different ID, identical form + normalized date + FY + payload)
  const probableDuplicates: NormalizationOutput['probableDuplicates'] = [];
  const activeRecords = filings.filter((f) => !f.isDuplicate);
  const byContentSig = new Map<string, NormalizedFiling[]>();
  for (const f of activeRecords) {
    if (!f.normalizedDate) continue;
    const sig = stableDomainSignature(f);
    const list = byContentSig.get(sig) ?? [];
    list.push(f);
    byContentSig.set(sig, list);
  }
  for (const group of byContentSig.values()) {
    if (group.length < 2) continue;
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        if (group[i].id !== group[j].id) {
          probableDuplicates.push({ a: group[i], b: group[j] });
        }
      }
    }
  }

  // Revised filing detection for Accounts grouped by FY
  const accountsByFy = new Map<string, NormalizedFiling[]>();
  for (const f of activeRecords) {
    if (f.form !== 'Accounts' || !f.financialYear) continue;
    const list = accountsByFy.get(f.financialYear) ?? [];
    list.push(f);
    accountsByFy.set(f.financialYear, list);
  }

  const revisionGroups: NormalizationOutput['revisionGroups'] = [];
  for (const [fy, group] of accountsByFy.entries()) {
    if (group.length < 2) continue;
    const explicitlyRevised = group.filter((g) => g.isRevised);
    const nonRevised = group.filter((g) => !g.isRevised);

    if (explicitlyRevised.length === 1 && nonRevised.length >= 1) {
      const selected = explicitlyRevised[0];
      selected.processingStatus = 'revised_selected';
      selected.reviewFlags.push('Revised filing selected as primary');
      for (const orig of nonRevised) {
        orig.isOriginalSuperseded = true;
        orig.processingStatus = 'superseded_original';
        orig.reviewFlags.push('Superseded by revised filing');
      }
      revisionGroups.push({
        financialYear: fy,
        selected,
        originals: nonRevised,
        hasExplicitRevisionFlag: true,
      });
    } else {
      // Do NOT guess silently when revision status is ambiguous!
      const sortedByDate = [...group].sort((a, b) =>
        (b.normalizedDate ?? '').localeCompare(a.normalizedDate ?? ''),
      );
      for (const rec of group) {
        rec.processingStatus = 'flagged_review';
        rec.reviewFlags.push('Multiple Accounts filings for same FY without clear revision tag');
      }
      revisionGroups.push({
        financialYear: fy,
        selected: sortedByDate[0],
        originals: sortedByDate.slice(1),
        hasExplicitRevisionFlag: false,
      });
    }
  }

  // Unit & form breakdown
  const unitBreakdown: Record<MonetaryUnit, number> = {
    rupees: 0,
    lakhs: 0,
    crores: 0,
  };
  const formMap = new Map<string, { count: number; uniqueCount: number }>();

  for (const f of filings) {
    const existing = formMap.get(f.form) ?? { count: 0, uniqueCount: 0 };
    existing.count += 1;
    if (!f.isDuplicate) existing.uniqueCount += 1;
    formMap.set(f.form, existing);

    if (f.form === 'Accounts' && !f.isDuplicate && f.unit) {
      unitBreakdown[f.unit] += 1;
    }
  }

  const formBreakdown = Array.from(formMap.entries())
    .map(([form, stats]) => ({ form, ...stats }))
    .sort((a, b) => b.count - a.count);

  return {
    filings,
    invalidRecords,
    duplicateGroups,
    probableDuplicates,
    sameIdConflicts,
    unitBreakdown,
    formBreakdown,
    revisionGroups,
  };
}

/**
 * Builds chronologically ordered FinancialYearRow[] spanning from the earliest
 * to the latest reported financial year, explicitly preserving missing years as gaps.
 */
export function buildFinancialYearSeries(
  filings: NormalizedFiling[],
  revisionGroups: NormalizationOutput['revisionGroups'],
): FinancialYearRow[] {
  const active = filings.filter((f) => !f.isDuplicate);

  // Map annual return shareholder counts by FY
  const annualReturnsByFy = new Map<string, { shareholders: number | null }>();
  for (const f of active) {
    if (f.form === 'Annual return' && f.financialYear) {
      annualReturnsByFy.set(f.financialYear, { shareholders: f.shareholders ?? null });
    }
  }

  // Map selected accounts by FY (excluding superseded originals)
  const selectedAccountsByFy = new Map<string, NormalizedFiling>();
  for (const f of active) {
    if (f.form === 'Accounts' && f.financialYear && !f.isOriginalSuperseded) {
      if (!selectedAccountsByFy.has(f.financialYear)) {
        selectedAccountsByFy.set(f.financialYear, f);
      } else {
        // Keep the one explicitly marked revised if collision
        const prev = selectedAccountsByFy.get(f.financialYear)!;
        if (f.isRevised && !prev.isRevised) {
          selectedAccountsByFy.set(f.financialYear, f);
        }
      }
    }
  }

  const revisionByFy = new Map(revisionGroups.map((r) => [r.financialYear, r]));

  const fyStarts = new Set<number>();
  for (const fy of selectedAccountsByFy.keys()) {
    const start = parseFinancialYearStart(fy);
    if (start !== null) fyStarts.add(start);
  }
  for (const fy of annualReturnsByFy.keys()) {
    const start = parseFinancialYearStart(fy);
    if (start !== null) fyStarts.add(start);
  }

  if (fyStarts.size === 0) return [];

  const minYear = Math.min(...fyStarts);
  const maxYear = Math.max(...fyStarts);

  const rows: FinancialYearRow[] = [];
  for (let yr = minYear; yr <= maxYear; yr++) {
    const fy = formatFinancialYearFromStart(yr);
    const acct = selectedAccountsByFy.get(fy);
    const ar = annualReturnsByFy.get(fy);
    const revGroup = revisionByFy.get(fy);

    if (!acct) {
      rows.push({
        financialYear: fy,
        startYear: yr,
        isMissing: true,
        filingId: null,
        filedDate: null,
        originalUnit: null,
        rawRevenue: null,
        rawProfit: null,
        revenueInr: null,
        profitInr: null,
        revenueLakhs: null,
        profitLakhs: null,
        revenueCrores: null,
        profitCrores: null,
        profitMarginPct: null,
        yoyRevenueGrowthPct: null,
        yoyGrowthStatus: 'missing_year',
        yoyGrowthNote: `No Accounts filing available for FY ${fy}.`,
        priorAvailableYear: null,
        priorAvailableSpanYears: null,
        multiYearRevenueChangePct: null,
        profitChangeInr: null,
        profitChangePct: null,
        isRevised: false,
        originalVersion: null,
        hasSuspectedUnitError: false,
        suspectedUnitNote: null,
        unverifiedIfCroresRevenueLakhs: null,
        unverifiedIfCroresProfitLakhs: null,
        hasAnnualReturn: Boolean(ar),
        shareholders: ar?.shareholders ?? null,
        anomalyIds: [],
      });
      continue;
    }

    const revInr = acct.revenueInr ?? null;
    const profInr = acct.profitInr ?? null;
    const orig = revGroup?.originals[0];

    rows.push({
      financialYear: fy,
      startYear: yr,
      isMissing: false,
      filingId: acct.id,
      filedDate: acct.normalizedDate,
      originalUnit: acct.unit ?? null,
      rawRevenue: acct.rawRevenue ?? null,
      rawProfit: acct.rawProfit ?? null,
      revenueInr: revInr,
      profitInr: profInr,
      revenueLakhs: revInr !== null ? inrToLakhs(revInr) : null,
      profitLakhs: profInr !== null ? inrToLakhs(profInr) : null,
      revenueCrores: revInr !== null ? inrToCrores(revInr) : null,
      profitCrores: profInr !== null ? inrToCrores(profInr) : null,
      profitMarginPct: calculateProfitMarginPct(profInr, revInr),
      yoyRevenueGrowthPct: null,
      yoyGrowthStatus: 'first_year',
      yoyGrowthNote: null,
      priorAvailableYear: null,
      priorAvailableSpanYears: null,
      multiYearRevenueChangePct: null,
      profitChangeInr: null,
      profitChangePct: null,
      isRevised: acct.isRevised,
      originalVersion: orig
        ? {
            filingId: orig.id,
            filedDate: orig.normalizedDate,
            unit: orig.unit ?? null,
            rawRevenue: orig.rawRevenue ?? null,
            rawProfit: orig.rawProfit ?? null,
            revenueInr: orig.revenueInr ?? null,
            profitInr: orig.profitInr ?? null,
            profitMarginPct: calculateProfitMarginPct(orig.profitInr ?? null, orig.revenueInr ?? null),
          }
        : null,
      hasSuspectedUnitError: false,
      suspectedUnitNote: null,
      unverifiedIfCroresRevenueLakhs: null,
      unverifiedIfCroresProfitLakhs: null,
      hasAnnualReturn: Boolean(ar),
      shareholders: ar?.shareholders ?? null,
      anomalyIds: [],
    });
  }

  // Compute YoY revenue growth, multi-year span changes, and profit swings
  let lastReportedIdx: number | null = null;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.isMissing) continue;

    if (lastReportedIdx === null) {
      row.yoyGrowthStatus = 'first_year';
      row.yoyGrowthNote = 'Earliest reported financial year in dataset.';
      lastReportedIdx = i;
      continue;
    }

    const immediatePrev = i > 0 ? rows[i - 1] : null;
    if (immediatePrev && immediatePrev.isMissing) {
      row.yoyGrowthStatus = 'missing_prev_year';
      row.yoyGrowthNote = `FY ${immediatePrev.financialYear} Accounts filing is missing, so 1-year YoY growth cannot be computed.`;
      const prevAvail = rows[lastReportedIdx];
      row.priorAvailableYear = prevAvail.financialYear;
      row.priorAvailableSpanYears = row.startYear - prevAvail.startYear;
      row.multiYearRevenueChangePct = calculateRevenueGrowthPct(row.revenueInr, prevAvail.revenueInr);
    } else if (immediatePrev && immediatePrev.revenueInr === null) {
      row.yoyGrowthStatus = 'prev_year_missing_value';
      row.yoyGrowthNote = `Previous year (FY ${immediatePrev.financialYear}) revenue is missing.`;
    } else if (immediatePrev && immediatePrev.revenueInr === 0) {
      row.yoyGrowthStatus = 'zero_base';
      row.yoyGrowthNote = `Previous year (FY ${immediatePrev.financialYear}) revenue is zero; percentage growth is undefined.`;
    } else if (immediatePrev) {
      row.yoyRevenueGrowthPct = calculateRevenueGrowthPct(row.revenueInr, immediatePrev.revenueInr);
      row.yoyGrowthStatus = row.yoyRevenueGrowthPct !== null ? 'computed' : 'prev_year_missing_value';
      row.priorAvailableYear = immediatePrev.financialYear;
      row.priorAvailableSpanYears = 1;
    }

    // Profit change vs immediate previous reported year
    if (
      immediatePrev &&
      !immediatePrev.isMissing &&
      row.profitInr !== null &&
      immediatePrev.profitInr !== null
    ) {
      row.profitChangeInr = row.profitInr - immediatePrev.profitInr;
      row.profitChangePct = calculateProfitChangePct(row.profitInr, immediatePrev.profitInr);
    }

    lastReportedIdx = i;
  }

  return rows;
}

/**
 * Builds chronologically sorted timeline events from normalized filings.
 * Sorts by normalized ISO date (NOT raw JSON array order!).
 */
export function buildTimelineEvents(
  filings: NormalizedFiling[],
  flaggedIds: Set<string>,
): TimelineEvent[] {
  const ordered = [...filings].sort((a, b) => {
    const da = a.normalizedDate ?? '9999-99-99';
    const db = b.normalizedDate ?? '9999-99-99';
    if (da !== db) return da.localeCompare(db);
    // Secondary deterministic sort by filing ID
    return a.id.localeCompare(b.id) || a.sourceIndex - b.sourceIndex;
  });

  return ordered.map((f) => {
    const badges: TimelineEvent['badges'] = [];
    if (f.isDuplicate) {
      badges.push({ label: 'Duplicate (excluded)', tone: 'warning' });
    } else if (f.isRevised) {
      badges.push({ label: 'Revised', tone: 'info' });
    } else if (f.isOriginalSuperseded) {
      badges.push({ label: 'Superseded', tone: 'neutral' });
    }
    if (f.dateFormat !== 'ISO_YYYY_MM_DD' && f.dateIsValid) {
      badges.push({ label: 'Date normalized', tone: 'warning' });
    }
    if (f.form === 'Accounts' && f.unit) {
      badges.push({ label: `Unit: ${f.unit}`, tone: f.unit === 'lakhs' ? 'neutral' : 'info' });
    }
    if (flaggedIds.has(f.id) && !f.isDuplicate && !f.isOriginalSuperseded) {
      badges.push({ label: 'Needs review', tone: 'critical' });
    }

    let explanation = f.summaryDescription;
    if (f.form === 'Accounts' && f.rawRevenue !== undefined && f.rawProfit !== undefined) {
      const origRev = formatSourceMonetary(f.rawRevenue, f.unit);
      const origProf = formatSourceMonetary(f.rawProfit, f.unit);
      explanation = `${f.summaryDescription} Source values: revenue ${origRev}, profit ${origProf}.`;
    }

    return {
      id: `evt-${f.sourceIndex}-${f.id}`,
      sourceIndex: f.sourceIndex,
      year: f.normalizedDate ? f.normalizedDate.slice(0, 4) : 'Unknown year',
      normalizedDate: f.normalizedDate,
      displayDate: f.normalizedDate
        ? formatDisplayDate(f.normalizedDate)
        : f.rawFiled ?? 'Date unavailable',
      title: f.summaryTitle,
      explanation,
      category: f.category,
      filingId: f.id,
      form: f.form,
      financialYear: f.financialYear,
      badges,
      filing: f,
    };
  });
}
