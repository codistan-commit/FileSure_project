export type MonetaryUnit = 'rupees' | 'lakhs' | 'crores';

export type KnownFilingForm =
  | 'Incorporation'
  | 'Accounts'
  | 'Annual return'
  | 'Share allotment'
  | 'Loan registered'
  | 'Loan repaid'
  | 'Director joined'
  | 'Director left';

export type FilingCategory =
  | 'Formation'
  | 'Financials'
  | 'Compliance'
  | 'Capital'
  | 'Charges & Loans'
  | 'Governance'
  | 'Other';

export type DateFormatDetected =
  | 'ISO_YYYY_MM_DD'
  | 'DMY_SLASH'
  | 'DMY_DASH'
  | 'YMD_SLASH'
  | 'INVALID'
  | 'MISSING';

export type AnomalySeverity = 'critical' | 'warning' | 'info';

export type AnomalyCategory =
  | 'duplicate'
  | 'date_format'
  | 'missing_year'
  | 'unit_inconsistency'
  | 'suspected_unit_error'
  | 'revision'
  | 'chronology'
  | 'revenue_movement'
  | 'profit_movement'
  | 'missing_field'
  | 'unexpected_structure'
  | 'metadata_gap';

export type AnomalyResolutionStatus =
  | 'resolved_in_processing'
  | 'requires_human_review'
  | 'informational';

export type RecordProcessingStatus =
  | 'processed'
  | 'revised_selected'
  | 'superseded_original'
  | 'duplicate_excluded'
  | 'flagged_review'
  | 'invalid_record';

export interface RawFilingBase {
  id: string;
  form: string;
  filed: string | null;
  financial_year?: string | null;
  note?: string;
  [key: string]: unknown;
}

export interface NormalizedFiling {
  sourceIndex: number;
  id: string;
  form: string;
  isKnownForm: boolean;
  category: FilingCategory;
  rawFiled: string | null;
  normalizedDate: string | null; // ISO YYYY-MM-DD
  dateFormat: DateFormatDetected;
  dateIsValid: boolean;
  financialYear: string | null;
  financialYearStart: number | null;
  isRevised: boolean;
  isOriginalSuperseded: boolean;
  isDuplicate: boolean;
  duplicateOfIndex: number | null;
  processingStatus: RecordProcessingStatus;
  reviewFlags: string[];
  // Parsed domain-specific fields (when present and valid)
  unit?: MonetaryUnit;
  rawRevenue?: number | null;
  rawProfit?: number | null;
  revenueInr?: number | null;
  profitInr?: number | null;
  shareholders?: number | null;
  directors?: string[];
  capitalInr?: number | null;
  shares?: number | null;
  raisedInr?: number | null;
  lender?: string | null;
  amountInr?: number | null;
  directorName?: string | null;
  // Always keep raw source payload for full traceability
  raw: Record<string, unknown>;
  validationIssues: string[];
  // Human-readable metadata for UI
  summaryTitle: string;
  summaryDescription: string;
}

export interface FinancialYearRow {
  financialYear: string;
  startYear: number;
  isMissing: boolean;
  filingId: string | null;
  filedDate: string | null;
  originalUnit: MonetaryUnit | null;
  rawRevenue: number | null;
  rawProfit: number | null;
  revenueInr: number | null;
  profitInr: number | null;
  revenueLakhs: number | null;
  profitLakhs: number | null;
  revenueCrores: number | null;
  profitCrores: number | null;
  profitMarginPct: number | null;
  yoyRevenueGrowthPct: number | null;
  yoyGrowthStatus:
    | 'computed'
    | 'missing_year'
    | 'missing_prev_year'
    | 'prev_year_missing_value'
    | 'zero_base'
    | 'first_year';
  yoyGrowthNote: string | null;
  /** Multi-year comparison only when immediate previous year is missing */
  priorAvailableYear: string | null;
  priorAvailableSpanYears: number | null;
  multiYearRevenueChangePct: number | null;
  profitChangeInr: number | null;
  profitChangePct: number | null;
  isRevised: boolean;
  originalVersion?: {
    filingId: string;
    filedDate: string | null;
    unit: MonetaryUnit | null;
    rawRevenue: number | null;
    rawProfit: number | null;
    revenueInr: number | null;
    profitInr: number | null;
    profitMarginPct: number | null;
  } | null;
  hasSuspectedUnitError: boolean;
  suspectedUnitNote: string | null;
  /** Unverified sensitivity check value (ONLY shown when user explicitly toggles) */
  unverifiedIfCroresRevenueLakhs: number | null;
  unverifiedIfCroresProfitLakhs: number | null;
  hasAnnualReturn: boolean;
  shareholders: number | null;
  anomalyIds: string[];
}

export interface AnomalyItem {
  id: string;
  title: string;
  category: AnomalyCategory;
  severity: AnomalySeverity;
  resolutionStatus: AnomalyResolutionStatus;
  whatHappened: string;
  whyFlagged: string;
  handlingDecision: string;
  affectedFilingIds: string[];
  affectedFinancialYears: string[];
  sourceValues: Array<{ label: string; value: string; filingId?: string }>;
  isBusinessEventNotError?: boolean;
}

export interface TimelineEvent {
  id: string;
  sourceIndex: number;
  year: string;
  normalizedDate: string | null;
  displayDate: string;
  title: string;
  explanation: string;
  category: FilingCategory;
  filingId: string;
  form: string;
  financialYear: string | null;
  badges: Array<{ label: string; tone: 'neutral' | 'info' | 'warning' | 'critical' | 'success' }>;
  filing: NormalizedFiling;
}

export interface StoryMilestone {
  label: string;
  year: string;
  detail: string;
  filingIds: string[];
  tone: 'neutral' | 'positive' | 'caution' | 'critical';
}

export interface CompanyNarrative {
  executiveSummary: string;
  keyObservations: string[];
  dataCaveats: string[];
  milestones: StoryMilestone[];
  currentDirectors: Array<{ name: string; joinedDate: string | null; filingId: string }>;
  formerDirectors: Array<{
    name: string;
    joinedDate: string | null;
    leftDate: string | null;
    filingIds: string[];
  }>;
}

export interface CompanyProfile {
  name: string | null;
  datasetNote: string | null;
  incorporationDate: string | null;
  incorporationFilingId: string | null;
  initialCapitalInr: number | null;
  latestFinancialYear: string | null;
  earliestFinancialYear: string | null;
  reportedAccountsYearsCount: number;
  calendarSpanYearsCount: number;
  missingFinancialYears: string[];
  totalRawFilings: number;
  uniqueFilingsCount: number;
  duplicateFilingsCount: number;
  invalidFilingsCount: number;
  latestShareholders: number | null;
  latestShareholdersYear: string | null;
  /** Fields explicitly absent in source JSON so UI shows transparent status */
  missingMasterFields: string[];
}

export interface DatasetLoadError {
  kind: 'empty' | 'invalid_json' | 'invalid_structure';
  message: string;
  details?: string;
}

export interface ProcessedCompanyData {
  ok: true;
  company: CompanyProfile;
  filings: NormalizedFiling[];
  financialYears: FinancialYearRow[];
  reportedFinancialYears: FinancialYearRow[];
  timelineEvents: TimelineEvent[];
  anomalies: AnomalyItem[];
  narrative: CompanyNarrative;
  unitBreakdown: Record<MonetaryUnit, number>;
  formBreakdown: Array<{ form: string; count: number; uniqueCount: number }>;
  anomalyCounts: {
    total: number;
    critical: number;
    warning: number;
    info: number;
    requiresReview: number;
  };
  invalidRecords: Array<{ sourceIndex: number; raw: unknown; errors: string[] }>;
}

export type ProcessingResult =
  | ProcessedCompanyData
  | { ok: false; error: DatasetLoadError };
