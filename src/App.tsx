import { useMemo } from 'react';
import { DataIntegritySection } from './components/data-quality/DataIntegritySection';
import { FilingExplorer } from './components/filings/FilingExplorer';
import { ErrorState } from './components/layout/ErrorState';
import { TopNav } from './components/layout/TopNav';
import { FinancialPerformance } from './components/financials/FinancialPerformance';
import { CompanyOverview } from './components/overview/CompanyOverview';
import { CompanyStory } from './components/overview/CompanyStory';
import { CorporateTimeline } from './components/timeline/CorporateTimeline';
import rawDataset from './data/filings.json';
import { useTheme } from './hooks/useTheme';
import { processCompanyDataset } from './services/data-loader';

export function App() {
  const { theme, toggleTheme } = useTheme();
  const result = useMemo(() => processCompanyDataset(rawDataset), []);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)] transition-colors duration-150">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-[var(--navy-brand)] focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-[var(--surface)]"
      >
        Skip to main content
      </a>
      <TopNav
        companyName={result.ok ? result.company.name : null}
        theme={theme}
        onToggleTheme={toggleTheme}
        criticalCount={result.ok ? result.anomalyCounts.critical : 0}
      />

      {!result.ok ? (
        <ErrorState error={result.error} />
      ) : (
        <main id="main-content" className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <CompanyOverview data={result} />
          <FinancialPerformance data={result} />
          <CompanyStory data={result} />
          <DataIntegritySection data={result} />
          <CorporateTimeline data={result} />
          <FilingExplorer data={result} />
        </main>
      )}

      <footer className="mt-10 border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-[1160px] flex-col gap-2 px-4 py-6 text-xs text-[var(--text-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <span className="font-semibold text-[var(--text-primary)]">FileSure Company Intelligence</span>
            <span className="mx-2 text-[var(--border-strong)]">·</span>
            <span>Deterministic audit engine</span>
          </div>
          <div className="sm:text-right">
            Not in source JSON: CIN, status, registered address, NIC code, external MCA links.
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
