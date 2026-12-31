import { Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Theme } from '../../hooks/useTheme';

interface TopNavProps {
  companyName: string | null;
  theme: Theme;
  onToggleTheme: () => void;
  criticalCount: number;
}

const NAV_ITEMS = [
  { href: '#overview', id: 'overview', label: 'Overview' },
  { href: '#financials', id: 'financials', label: 'Financials' },
  { href: '#story', id: 'story', label: 'Story' },
  { href: '#integrity', id: 'integrity', label: 'Integrity' },
  { href: '#timeline', id: 'timeline', label: 'Timeline' },
  { href: '#filings', id: 'filings', label: 'Filings' },
];

export function TopNav({ companyName, theme, onToggleTheme, criticalCount }: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeId, setActiveId] = useState('overview');

  useEffect(() => {
    const sections = NAV_ITEMS.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: 0 },
    );

    for (const s of sections) observer.observe(s);
    return () => observer.disconnect();
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand & compact context */}
        <div className="flex min-w-0 items-center gap-3">
          <a
            href="#overview"
            className="flex shrink-0 items-center gap-2 hover:opacity-90 transition-opacity"
            aria-label="FileSure Company Intelligence Home"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--navy-brand)] text-[var(--surface)] text-xs font-bold tracking-tight">
              FS
            </span>
            <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              FileSure
            </span>
          </a>
          <span className="hidden h-4 w-px bg-[var(--border-strong)] sm:block" aria-hidden="true" />
          <span className="hidden min-w-0 truncate text-xs text-[var(--text-muted)] sm:block">
            <span className="font-medium text-[var(--text-secondary)]">Company Intelligence</span>
            {companyName ? <span> · {companyName}</span> : null}
          </span>
        </div>

        {/* Desktop navigation with active-section indicator */}
        <nav aria-label="Primary sections" className="hidden items-center gap-0.5 lg:flex">
          {NAV_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            return (
              <a
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'true' : undefined}
                className={`relative inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] transition-colors ${
                  isActive
                    ? 'font-semibold text-[var(--text-primary)] bg-[var(--surface-secondary)]'
                    : 'font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.label}
                {item.id === 'integrity' && criticalCount > 0 && (
                  <span
                    className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--critical-solid)] px-1 text-[10px] font-semibold text-white dark:text-slate-950 tabular-nums"
                    title={`${criticalCount} critical integrity flags`}
                  >
                    {criticalCount}
                  </span>
                )}
              </a>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer sm:h-8 sm:w-8"
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)] transition-colors lg:hidden cursor-pointer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation panel */}
      {mobileOpen && (
        <nav
          aria-label="Mobile sections"
          className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 lg:hidden"
        >
          <div className="grid grid-cols-2 gap-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeId === item.id;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex min-h-[40px] items-center justify-between rounded-md px-3 py-2 text-sm transition-colors ${
                    isActive
                      ? 'bg-[var(--surface-secondary)] font-semibold text-[var(--text-primary)]'
                      : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'integrity' && criticalCount > 0 && (
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--critical-solid)] px-1 text-[10px] font-semibold text-white dark:text-slate-950 tabular-nums">
                      {criticalCount}
                    </span>
                  )}
                </a>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
