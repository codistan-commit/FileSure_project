import { DatasetRootSchema } from '../schemas/filings-schema';
import type { CompanyProfile, ProcessingResult } from '../types/intelligence';
import { detectAnomalies } from './anomaly-detector';
import { buildCompanyNarrative } from './company-story';
import {
  buildFinancialYearSeries,
  buildTimelineEvents,
  normalizeFilings,
} from './data-normalizer';

/**
 * Full deterministic processing pipeline from raw parsed object to verified
 * Company Intelligence state. Never throws on malformed or empty inputs.
 */
export function processCompanyDataset(input: unknown): ProcessingResult {
  if (input === null || input === undefined) {
    return {
      ok: false,
      error: {
        kind: 'empty',
        message: 'No dataset was provided.',
        details: 'The input source is empty or null.',
      },
    };
  }

  if (typeof input !== 'object' || Array.isArray(input)) {
    return {
      ok: false,
      error: {
        kind: 'invalid_structure',
        message: 'Dataset root must be a JSON object containing a "filings" array.',
      },
    };
  }

  const parsedRoot = DatasetRootSchema.safeParse(input);
  if (!parsedRoot.success) {
    return {
      ok: false,
      error: {
        kind: 'invalid_structure',
        message: 'The supplied JSON does not match the expected filings schema.',
        details: parsedRoot.error.issues
          .map((i) => `${i.path.join('.') || 'root'}: ${i.message}`)
          .join('; '),
      },
    };
  }

  const rootData = parsedRoot.data;
  const rawRootObj = input as Record<string, unknown>;

  if (rootData.filings.length === 0) {
    return {
      ok: false,
      error: {
        kind: 'empty',
        message: 'This company dataset contains zero filing records.',
        details: rootData.company ? `Company: ${rootData.company}` : undefined,
      },
    };
  }

  const norm = normalizeFilings(rootData.filings);
  const financialYears = buildFinancialYearSeries(norm.filings, norm.revisionGroups);
  const reportedFinancialYears = financialYears.filter((r) => !r.isMissing);

  const { anomalies, flaggedFilingIds } = detectAnomalies({
    norm,
    financialYears,
    companyName: rootData.company ?? null,
    rawRoot: rawRootObj,
  });

  // Mark flagged filings explicitly on their processing status (without overriding duplicate/superseded)
  for (const f of norm.filings) {
    if (
      flaggedFilingIds.has(f.id) &&
      !f.isDuplicate &&
      !f.isOriginalSuperseded
    ) {
      f.processingStatus = 'flagged_review';
      if (!f.reviewFlags.includes('Requires human review')) {
        f.reviewFlags.push('Requires human review');
      }
    }
  }

  const timelineEvents = buildTimelineEvents(norm.filings, flaggedFilingIds);

  const incFiling = norm.filings.find((f) => !f.isDuplicate && f.form === 'Incorporation');
  const activeAnnualReturns = norm.filings
    .filter((f) => !f.isDuplicate && f.form === 'Annual return' && f.shareholders !== null && f.shareholders !== undefined)
    .sort((a, b) => (b.financialYearStart ?? 0) - (a.financialYearStart ?? 0));

  const missingMasterFields = [
    'CIN / Registration Number',
    'Company Status',
    'Registered Office Address',
    'Industry / NIC Classification',
    'Original MCA Document URLs',
  ];

  const company: CompanyProfile = {
    name: rootData.company ?? null,
    datasetNote: rootData.note ?? null,
    incorporationDate: incFiling?.normalizedDate ?? null,
    incorporationFilingId: incFiling?.id ?? null,
    initialCapitalInr: incFiling?.capitalInr ?? null,
    latestFinancialYear:
      reportedFinancialYears[reportedFinancialYears.length - 1]?.financialYear ?? null,
    earliestFinancialYear: reportedFinancialYears[0]?.financialYear ?? null,
    reportedAccountsYearsCount: reportedFinancialYears.length,
    calendarSpanYearsCount: financialYears.length,
    missingFinancialYears: financialYears.filter((r) => r.isMissing).map((r) => r.financialYear),
    totalRawFilings: rootData.filings.length,
    uniqueFilingsCount: norm.filings.filter((f) => !f.isDuplicate).length,
    duplicateFilingsCount: norm.filings.filter((f) => f.isDuplicate).length,
    invalidFilingsCount: norm.invalidRecords.length,
    latestShareholders: activeAnnualReturns[0]?.shareholders ?? null,
    latestShareholdersYear: activeAnnualReturns[0]?.financialYear ?? null,
    missingMasterFields,
  };

  const narrative = buildCompanyNarrative({
    company,
    filings: norm.filings,
    financialYears,
    anomalies,
  });

  const anomalyCounts = {
    total: anomalies.length,
    critical: anomalies.filter((a) => a.severity === 'critical').length,
    warning: anomalies.filter((a) => a.severity === 'warning').length,
    info: anomalies.filter((a) => a.severity === 'info').length,
    requiresReview: anomalies.filter((a) => a.resolutionStatus === 'requires_human_review').length,
  };

  return {
    ok: true,
    company,
    filings: norm.filings,
    financialYears,
    reportedFinancialYears,
    timelineEvents,
    anomalies,
    narrative,
    unitBreakdown: norm.unitBreakdown,
    formBreakdown: norm.formBreakdown,
    anomalyCounts,
    invalidRecords: norm.invalidRecords,
  };
}

/**
 * Parses a raw JSON string safely and runs the intelligence pipeline.
 */
export function processCompanyJsonString(rawJson: string): ProcessingResult {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: {
        kind: 'empty',
        message: 'The JSON input is empty.',
      },
    };
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return processCompanyDataset(parsed);
  } catch (err) {
    return {
      ok: false,
      error: {
        kind: 'invalid_json',
        message: 'Failed to parse JSON dataset.',
        details: err instanceof Error ? err.message : 'Syntax error in JSON.',
      },
    };
  }
}
