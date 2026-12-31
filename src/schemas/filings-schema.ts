import { z } from 'zod';

export const MonetaryUnitSchema = z.enum(['rupees', 'lakhs', 'crores']);

export const DatasetRootSchema = z.object({
  company: z.string().trim().min(1).nullable().optional(),
  note: z.string().optional(),
  filings: z.array(z.unknown()),
});

export const BaseFilingSchema = z
  .object({
    id: z.string().trim().min(1, 'Missing filing id'),
    form: z.string().trim().min(1, 'Missing filing form type'),
    filed: z.string().nullable().optional(),
    financial_year: z.string().nullable().optional(),
    note: z.string().optional(),
  })
  .passthrough();

export const AccountsFieldsSchema = z.object({
  unit: MonetaryUnitSchema,
  revenue: z.number().finite(),
  profit: z.number().finite(),
});

export const IncorporationFieldsSchema = z.object({
  directors: z.array(z.string().trim().min(1)).optional(),
  capital_inr: z.number().finite().nonnegative().optional(),
});

export const AnnualReturnFieldsSchema = z.object({
  shareholders: z.number().int().nonnegative().optional(),
});

export const ShareAllotmentFieldsSchema = z.object({
  shares: z.number().int().nonnegative().optional(),
  raised_inr: z.number().finite().nonnegative().optional(),
});

export const LoanFieldsSchema = z.object({
  lender: z.string().trim().min(1).optional(),
  amount_inr: z.number().finite().nonnegative().optional(),
});

export const DirectorEventFieldsSchema = z.object({
  name: z.string().trim().min(1).optional(),
});

export const KNOWN_FILING_FORMS = new Set<string>([
  'Incorporation',
  'Accounts',
  'Annual return',
  'Share allotment',
  'Loan registered',
  'Loan repaid',
  'Director joined',
  'Director left',
]);
