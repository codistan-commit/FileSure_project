import { describe, expect, it } from 'vitest';
import realDataset from '../data/filings.json';
import { processCompanyDataset, processCompanyJsonString } from '../services/data-loader';
import { formatSmartInr, inrToCrores, inrToLakhs, normalizeToInr } from '../utils/currency';
import { parseFilingDate, parseFinancialYearStart } from '../utils/dates';
import {
  calculateCagrPct,
  calculateProfitMarginPct,
  calculateRevenueGrowthPct,
} from '../utils/financial-calculations';

describe('Currency normalization', () => {
  it('normalizes rupees, lakhs, and crores cleanly without floating-point drift', () => {
    expect(normalizeToInr(1_840_000, 'rupees')).toBe(1_840_000);
    expect(normalizeToInr(-310_000, 'rupees')).toBe(-310_000);
    expect(normalizeToInr(96.4, 'lakhs')).toBe(9_640_000);
    expect(normalizeToInr(6.38, 'crores')).toBe(63_800_000);
    expect(normalizeToInr(0.54, 'crores')).toBe(5_400_000);
    expect(inrToLakhs(normalizeToInr(6.38, 'crores'))).toBe(638);
    expect(inrToCrores(normalizeToInr(1124.6, 'lakhs'))).toBe(11.246);
  });

  it('formats Indian scales legibly', () => {
    expect(formatSmartInr(112_460_000)).toBe('₹11.25 Cr');
    expect(formatSmartInr(9_640_000)).toBe('₹96.40 L');
    expect(formatSmartInr(-2_260_000)).toBe('−₹22.60 L');
    expect(formatSmartInr(null)).toBe('Not reported');
  });
});

describe('Date parsing & FY helpers', () => {
  it('parses ISO and DD/MM/YYYY formats consistently', () => {
    expect(parseFilingDate('2019-10-29')).toEqual({
      normalizedDate: '2019-10-29',
      format: 'ISO_YYYY_MM_DD',
      isValid: true,
    });
    expect(parseFilingDate('29/10/2019')).toEqual({
      normalizedDate: '2019-10-29',
      format: 'DMY_SLASH',
      isValid: true,
    });
  });

  it('rejects invalid calendar dates and missing values', () => {
    expect(parseFilingDate('2023-02-30').isValid).toBe(false);
    expect(parseFilingDate('not-a-date').isValid).toBe(false);
    expect(parseFilingDate(null)).toEqual({
      normalizedDate: null,
      format: 'MISSING',
      isValid: false,
    });
  });

  it('validates Indian fiscal year strings', () => {
    expect(parseFinancialYearStart('2016-17')).toBe(2016);
    expect(parseFinancialYearStart('2024-25')).toBe(2024);
    expect(parseFinancialYearStart('2020-23')).toBeNull();
    expect(parseFinancialYearStart('2020')).toBeNull();
  });
});

describe('Financial calculations', () => {
  it('computes YoY growth, margins, and CAGR accurately', () => {
    expect(calculateRevenueGrowthPct(96.4, 18.4)).toBeCloseTo(423.913, 2);
    expect(calculateRevenueGrowthPct(198.3, 214.7)).toBeCloseTo(-7.6386, 2);
    expect(calculateProfitMarginPct(102.3, 1124.6)).toBeCloseTo(9.0966, 2);
    expect(calculateProfitMarginPct(-22.6, 198.3)).toBeCloseTo(-11.3969, 2);
    expect(calculateCagrPct(18.4, 1124.6, 8)).toBeCloseTo(67.22, 1);
  });

  it('returns null on zero or missing denominators', () => {
    expect(calculateRevenueGrowthPct(100, 0)).toBeNull();
    expect(calculateRevenueGrowthPct(100, null)).toBeNull();
    expect(calculateProfitMarginPct(10, 0)).toBeNull();
    expect(calculateProfitMarginPct(null, 100)).toBeNull();
    expect(calculateCagrPct(0, 100, 5)).toBeNull();
  });
});

describe('Real dataset: Tarangini Packaging Private Limited', () => {
  const result = processCompanyDataset(realDataset);

  it('processes successfully with expected filing counts', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.company.name).toBe('Tarangini Packaging Private Limited');
    expect(result.company.totalRawFilings).toBe(19);
    expect(result.company.uniqueFilingsCount).toBe(18);
    expect(result.company.duplicateFilingsCount).toBe(1);
    expect(result.company.incorporationDate).toBe('2016-07-11');
    expect(result.company.latestFinancialYear).toBe('2024-25');
    expect(result.company.missingFinancialYears).toEqual(['2020-21']);
  });

  it('excludes duplicate S1081 while normalizing both raw dates to 2019-10-29', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const s1081s = result.filings.filter((f) => f.id === 'S1081');
    expect(s1081s).toHaveLength(2);
    expect(s1081s.every((f) => f.normalizedDate === '2019-10-29')).toBe(true);
    expect(s1081s.filter((f) => f.isDuplicate)).toHaveLength(1);
    expect(s1081s.filter((f) => !f.isDuplicate)).toHaveLength(1);
    // Kept primary should be the ISO-formatted record
    const primary = s1081s.find((f) => !f.isDuplicate);
    expect(primary?.rawFiled).toBe('2019-10-29');
  });

  it('keeps FY 2020-21 visibly missing and suspends FY 2021-22 1-year YoY', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const fy20 = result.financialYears.find((r) => r.financialYear === '2020-21');
    expect(fy20?.isMissing).toBe(true);
    expect(fy20?.revenueInr).toBeNull();
    expect(fy20?.profitInr).toBeNull();

    const fy21 = result.financialYears.find((r) => r.financialYear === '2021-22');
    expect(fy21?.yoyGrowthStatus).toBe('missing_prev_year');
    expect(fy21?.yoyRevenueGrowthPct).toBeNull();
    expect(fy21?.priorAvailableYear).toBe('2019-20');
    expect(fy21?.priorAvailableSpanYears).toBe(2);
  });

  it('selects revised S1171 for FY 2021-22 and preserves original S1166', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const fy21 = result.financialYears.find((r) => r.financialYear === '2021-22');
    expect(fy21?.filingId).toBe('S1171');
    expect(fy21?.isRevised).toBe(true);
    expect(fy21?.revenueLakhs).toBe(412.9);
    expect(fy21?.profitLakhs).toBe(29.8);
    expect(fy21?.profitMarginPct).toBeCloseTo((29.8 / 412.9) * 100, 4);
    expect(fy21?.originalVersion?.filingId).toBe('S1166');
    expect(fy21?.originalVersion?.revenueInr).toBe(40_290_000);
  });

  it('normalizes FY 2022-23 crores accurately and computes YoY vs revised FY 2021-22', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const fy22 = result.financialYears.find((r) => r.financialYear === '2022-23');
    expect(fy22?.originalUnit).toBe('crores');
    expect(fy22?.revenueLakhs).toBe(638);
    expect(fy22?.profitLakhs).toBe(54);
    expect(fy22?.yoyRevenueGrowthPct).toBeCloseTo(((638 - 412.9) / 412.9) * 100, 3);
  });

  it('preserves literal FY 2023-24 values while flagging critical suspected unit error', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const fy23 = result.financialYears.find((r) => r.financialYear === '2023-24');
    expect(fy23?.revenueLakhs).toBe(8.91);
    expect(fy23?.profitLakhs).toBe(0.77);
    expect(fy23?.hasSuspectedUnitError).toBe(true);
    expect(fy23?.unverifiedIfCroresRevenueLakhs).toBe(891);
    expect(fy23?.profitMarginPct).toBeCloseTo((0.77 / 8.91) * 100, 4);

    const unitAnomaly = result.anomalies.find((a) => a.category === 'suspected_unit_error');
    expect(unitAnomaly).toBeDefined();
    expect(unitAnomaly?.severity).toBe('critical');
    expect(unitAnomaly?.affectedFilingIds).toContain('S1239');
  });

  it('flags loan repaid before loan registered (S1190 vs S1102)', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const loanConflict = result.anomalies.find(
      (a) => a.category === 'chronology' && a.severity === 'critical',
    );
    expect(loanConflict).toBeDefined();
    expect(loanConflict?.affectedFilingIds).toEqual(expect.arrayContaining(['S1102', 'S1190']));
  });

  it('sorts timeline events strictly by normalized ISO date', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const dates = result.timelineEvents
      .map((e) => e.normalizedDate)
      .filter((d): d is string => d !== null);
    for (let i = 1; i < dates.length; i++) {
      expect(dates[i] >= dates[i - 1]).toBe(true);
    }
    // Verify S1190 (2019-06-30) precedes S1102 (2020-01-20) on chronological timeline
    const idx1190 = result.timelineEvents.findIndex((e) => e.filingId === 'S1190');
    const idx1102 = result.timelineEvents.findIndex((e) => e.filingId === 'S1102');
    expect(idx1190).toBeLessThan(idx1102);
  });
});

describe('Edge cases & invalid inputs', () => {
  it('handles empty and malformed JSON strings gracefully', () => {
    const emptyRes = processCompanyJsonString('   ');
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) expect(emptyRes.error.kind).toBe('empty');

    const badJsonRes = processCompanyJsonString('{ invalid json');
    expect(badJsonRes.ok).toBe(false);
    if (!badJsonRes.ok) expect(badJsonRes.error.kind).toBe('invalid_json');
  });

  it('handles empty filings array gracefully', () => {
    const res = processCompanyDataset({ company: 'Empty Co', filings: [] });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.kind).toBe('empty');
  });

  it('isolates malformed records, handles unknown forms, zero revenue, and missing values', () => {
    const res = processCompanyDataset({
      filings: [
        'not-an-object',
        { id: 'X1', form: 'Accounts', filed: '2024-05-01', financial_year: '2023-24', unit: 'lakhs', revenue: 0, profit: -5 },
        { id: 'X2', form: 'Accounts', filed: '2025-05-01', financial_year: '2024-25', unit: 'lakhs' },
        { id: 'X3', form: 'Custom Regulatory Notice', filed: 'bad-date', financial_year: null },
      ],
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.invalidRecords).toHaveLength(1);
    const fy23 = res.financialYears.find((r) => r.financialYear === '2023-24');
    expect(fy23?.profitMarginPct).toBeNull(); // division by zero safe

    const fy24 = res.financialYears.find((r) => r.financialYear === '2024-25');
    expect(fy24?.revenueInr).toBeNull(); // missing kept null, never zero
    expect(fy24?.yoyGrowthStatus).toBe('zero_base');

    expect(res.anomalies.some((a) => a.category === 'unexpected_structure')).toBe(true);
    expect(res.anomalies.some((a) => a.category === 'missing_field')).toBe(true);
  });

  it('reconciles every fiscal year row of Tarangini Packaging against independent calculations', () => {
    const res = processCompanyDataset(realDataset);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const expected: Array<{
      fy: string;
      id: string | null;
      revInr: number | null;
      profInr: number | null;
      margin: number | null;
      yoy: number | null;
    }> = [
      { fy: '2016-17', id: 'S1014', revInr: 1_840_000, profInr: -310_000, margin: (-310_000 / 1_840_000) * 100, yoy: null },
      { fy: '2017-18', id: 'S1042', revInr: 9_640_000, profInr: 410_000, margin: (4.1 / 96.4) * 100, yoy: ((9_640_000 - 1_840_000) / 1_840_000) * 100 },
      { fy: '2018-19', id: 'S1081', revInr: 21_470_000, profInr: 1_820_000, margin: (18.2 / 214.7) * 100, yoy: ((21_470_000 - 9_640_000) / 9_640_000) * 100 },
      { fy: '2019-20', id: 'S1129', revInr: 19_830_000, profInr: -2_260_000, margin: (-22.6 / 198.3) * 100, yoy: ((19_830_000 - 21_470_000) / 21_470_000) * 100 },
      { fy: '2020-21', id: null, revInr: null, profInr: null, margin: null, yoy: null },
      { fy: '2021-22', id: 'S1171', revInr: 41_290_000, profInr: 2_980_000, margin: (29.8 / 412.9) * 100, yoy: null },
      { fy: '2022-23', id: 'S1204', revInr: 63_800_000, profInr: 5_400_000, margin: (0.54 / 6.38) * 100, yoy: ((63_800_000 - 41_290_000) / 41_290_000) * 100 },
      { fy: '2023-24', id: 'S1239', revInr: 891_000, profInr: 77_000, margin: (0.77 / 8.91) * 100, yoy: ((891_000 - 63_800_000) / 63_800_000) * 100 },
      { fy: '2024-25', id: 'S1266', revInr: 112_460_000, profInr: 10_230_000, margin: (102.3 / 1124.6) * 100, yoy: ((112_460_000 - 891_000) / 891_000) * 100 },
    ];

    expect(res.financialYears).toHaveLength(expected.length);
    for (let i = 0; i < expected.length; i++) {
      const exp = expected[i];
      const act = res.financialYears[i];
      expect(act.financialYear).toBe(exp.fy);
      expect(act.filingId).toBe(exp.id);
      expect(act.revenueInr).toBe(exp.revInr);
      expect(act.profitInr).toBe(exp.profInr);
      if (exp.margin === null) expect(act.profitMarginPct).toBeNull();
      else expect(act.profitMarginPct).toBeCloseTo(exp.margin, 6);
      if (exp.yoy === null) expect(act.yoyRevenueGrowthPct).toBeNull();
      else expect(act.yoyRevenueGrowthPct).toBeCloseTo(exp.yoy, 6);
    }
  });

  it('generates dynamic anomaly text without hardcoded dataset-specific strings or external speculation', () => {
    const synthetic = processCompanyDataset({
      company: 'Acme Synthetic Pvt Ltd',
      filings: [
        { id: 'A1', form: 'Accounts', filed: '2022-10-15', financial_year: '2021-22', unit: 'crores', revenue: 5.0, profit: 0.5 },
        { id: 'A2', form: 'Accounts', filed: '2021-10-15', financial_year: '2020-21', unit: 'crores', revenue: 4.0, profit: -0.2 },
        { id: 'A3', form: 'Accounts', filed: '2023-10-15', financial_year: '2022-23', unit: 'lakhs', revenue: 6.0, profit: 0.6 },
        { id: 'A4', form: 'Accounts', filed: '2024-10-15', financial_year: '2023-24', unit: 'lakhs', revenue: 700, profit: 70 },
      ],
    });
    expect(synthetic.ok).toBe(true);
    if (!synthetic.ok) return;

    const allText = synthetic.anomalies
      .map((a) => `${a.whatHappened} ${a.whyFlagged}`)
      .join(' ');
    expect(allText).not.toContain('S1129');
    expect(allText).not.toContain('S1190');
    expect(allText).not.toContain('COVID-19');
    expect(allText).toContain('A1 (2022-10-15) precedes A2 (2021-10-15)');
    expect(allText).toContain('FY 2021-22 to FY 2023-24');
  });

  it('handles long filing histories (250 records) and zero-Accounts companies cleanly', () => {
    const manyFilings = Array.from({ length: 250 }, (_, idx) => ({
      id: `L${1000 + idx}`,
      form: 'Share allotment',
      filed: `2020-${String((idx % 12) + 1).padStart(2, '0')}-${String((idx % 28) + 1).padStart(2, '0')}`,
      financial_year: null,
      shares: 100 + idx,
      raised_inr: 10_000,
    }));

    const res = processCompanyDataset({ company: null, filings: manyFilings });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.company.name).toBeNull();
    expect(res.company.totalRawFilings).toBe(250);
    expect(res.financialYears).toHaveLength(0);
    expect(res.timelineEvents).toHaveLength(250);
  });
});
