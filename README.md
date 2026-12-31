<<<<<<< HEAD
# FileSure Company Intelligence

**Understand a company's journey, financial performance and filing history in one place.**

Built for the FileSure internship take-home challenge, this application transforms raw corporate filing records (`filings.json`) into a clear, explainable, traceable executive intelligence briefing suitable for Chartered Accountants, lawyers, business owners, and financial analysts.

## Features

- **Executive Company Overview** — Company identity, incorporation metadata, verified financial window, deterministic executive summary, and four focused headline KPIs.
- **Normalized Financial Performance** — Four separate, interactive charts (Revenue, Profit & Loss, YoY Revenue Growth %, Profit Margin %) with consistent unit normalization (`₹ Lakh` / `₹ Crore`), year filters, CVD-safe colors, and full source-to-normalized auditability.
- **Company Story & Milestones** — Plain-English narrative, verified milestones, inferred board roster, and explicit verification caveats synthesized deterministically from source records.
- **Explainable Data Integrity Engine** — Severity-tiered (`Critical`, `Warning`, `Informational`) audit report distinguishing processing issues, suspected filing mistakes, missing years, and legitimate business movements.
- **Chronological Corporate Timeline** — Events grouped by normalized calendar year (correcting out-of-order raw JSON arrays) with expandable original JSON inspection.
- **Searchable Filing Explorer** — Filter by filing type, financial year, processing status, or free-text search across every raw record (including duplicates and superseded originals).
- **Light / Dark Theme Switcher** — Option A (*Deep Navy + Slate + Muted Blue*) design system with WCAG 2.2 AA checked text contrast and light mode as default.

## Dataset Findings (`Tarangini Packaging Private Limited`)

Every record in `src/data/filings.json` (downloaded from `https://careers.filesure.in/public/data/filings.json`) was inspected before implementation:

| Finding | Filing ID(s) | Severity | Handling Decision |
| --- | --- | --- | --- |
| **Suspected unit mismatch** — FY 2023-24 reported in `lakhs` (`8.91` / `0.77`) between FY 2022-23 (`6.38 Cr`) and FY 2024-25 (`1,124.6 L`), while margin stays consistent (`8.46%` → `8.64%` → `9.10%`). | `S1239` | Critical | Source record preserved unaltered. Plotted as reported with warning highlight and an opt-in unverified sensitivity overlay. |
| **Loan repaid before registration** — Repayment dated `2019-06-30` (204 days before registration `2020-01-20`), despite higher filing ID and later JSON position. | `S1102`, `S1190` | Critical | Dates preserved verbatim; sorted chronologically on timeline and flagged for MCA CHG-1 / CHG-4 verification. |
| **Duplicate filing + mixed date format** — `S1081` appears twice (`29/10/2019` vs `2019-10-29`) with identical FY 2018-19 figures. | `S1081` | Warning / Info | Both raw records preserved for audit; ISO record selected as primary and duplicate copy excluded from calculations. |
| **Revised financial statements** — FY 2021-22 has original (`S1166`) and explicitly marked `"Revised"` (`S1171`). | `S1166`, `S1171` | Warning | `S1171` selected as primary; `S1166` retained for comparison and auditability. |
| **Missing financial year** — No Accounts or Annual return for FY 2020-21. | — | Warning | Left visibly blank (no interpolation or zero-filling). FY 2021-22 1-year YoY suspended; 2-year span explicitly labeled. |
| **Mixed reporting units** — Accounts use `rupees` (1), `lakhs` (7 unique), and `crores` (1). | Various | Info | Normalized to exact INR internally before all comparisons and ratios. |
| **Profit-to-loss reversal** — FY 2019-20 swung from `+₹18.20 L` profit to `−₹22.60 L` loss (`−11.4%` margin). | `S1081`, `S1129` | Warning (Business) | Labeled clearly as a business movement rather than a filing error. |
| **Early revenue ramp-up** — FY 2017-18 grew `+423.9%` vs partial first year FY 2016-17. | `S1014`, `S1042` | Info (Business) | Contextualized as first full operating year post July 2016 incorporation. |
| **Out-of-order raw JSON array** | `S1129`, `S1130`, `S1131`, `S1190` | Info | Timeline strictly sorted by normalized ISO date. |
| **Missing master metadata & annual returns** — Absent CIN, status, address, document URLs, and 6/9 annual returns. | — | Info | Explicitly disclosed instead of inventing placeholders or fake links. |

> **Source dataset note:** The source JSON states `"This company and every figure are made up."`

## Architecture

```text
src/
  components/
    layout/          # TopNav (responsive + theme toggle), ErrorState
    overview/        # CompanyOverview (KPIs + briefing), CompanyStory (milestones + directors)
    financials/      # FinancialPerformance (4 Recharts charts + normalized audit table)
    data-quality/    # DataIntegritySection (filterable, expandable audit report)
    timeline/        # CorporateTimeline (grouped by normalized year)
    filings/         # FilingExplorer (search, filters, expandable raw JSON)
    shared/          # Badge, SectionHeader, JsonInspector
  services/
    data-loader.ts       # Safe JSON parsing & full pipeline orchestration
    data-normalizer.ts   # Validation, normalization, deduplication, revision handling
    anomaly-detector.ts  # Deterministic explainable data-quality engine
    company-story.ts     # Factual narrative & milestone synthesis
  schemas/
    filings-schema.ts    # Runtime Zod validation schemas
  utils/
    currency.ts          # Exact INR normalization & Indian scale formatting
    dates.ts             # Multi-format date parsing & FY utilities
    financial-calculations.ts  # Growth, margin, CAGR with safe denominator handling
  hooks/
    useTheme.ts          # Persisted light/dark theme hook
  types/
    intelligence.ts      # Strict TypeScript domain interfaces
  data/
    filings.json         # Original unmodified source dataset
  tests/
    engine.test.ts       # Unit & integration tests (Vitest)
```

## Setup & Commands

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run unit & dataset verification tests
npm test

# Type-check and build for production
npm run build

# Preview production build
npm run preview
```

## Design System Decisions

Three palettes were evaluated against WCAG 2.2 AA requirements:
1. **Option A — Deep Navy + Slate + Muted Blue** *(Selected)* — High institutional authority for Indian corporate due diligence (`#0F172A` on `#FFFFFF` = 17.9:1, `#475569` = 7.58:1, `#1E40AF` = 8.72:1; dark mode `#F1F5F9` on `#111827` = 16.2:1).
2. **Option B — Charcoal + Cool Grey + Teal** — Strong modern fintech aesthetic, slightly less legal/registry-oriented.
3. **Option C — Midnight Blue + Warm Neutral + Restrained Indigo** — Refined editorial tone, though closer to startup aesthetics than MCA research tools.

Chart series use a 5-color CVD-safe palette pairing deep blue (`#1E40AF`), teal (`#0F766E`), vermilion (`#C2410C`), violet (`#6D28D9`), and slate (`#64748B`) with distinct markers/dashed overlays for unverified comparisons.

## Known Limitations

- The application loads the bundled snapshot `src/data/filings.json` locally so it works offline without CORS or external availability risks.
- No CIN, company status, registered address, NIC code, or MCA document URLs exist in the source dataset, so they are intentionally omitted rather than invented.
- Share allotment (`S1077`) does not disclose face value vs share premium, so total paid-up capital after allotment is not guessed.
- An unverified sensitivity overlay is provided *only* as an opt-in chart toggle for FY 2023-24 (`S1239`) and never replaces the literal reported source data.

## Deployment

Ready for static deployment on Vercel, Netlify, or Cloudflare Pages (`npm run build` outputs to `dist/`).
=======
# FileSure_project
An AI-assisted corporate intelligence platform that transforms company filings into clear financial insights, corporate timelines, and explainable data-quality reports.
>>>>>>> e0c11eb472e77690c9f4325a934cc8301114c6f0
