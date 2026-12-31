import { AlertOctagon, FileWarning } from 'lucide-react';
import type { DatasetLoadError } from '../../types/intelligence';

interface ErrorStateProps {
  error: DatasetLoadError;
}

export function ErrorState({ error }: ErrorStateProps) {
  const isEmpty = error.kind === 'empty';
  const Icon = isEmpty ? FileWarning : AlertOctagon;

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <div
        className={`mb-4 flex h-12 w-12 items-center justify-center rounded-full border ${
          isEmpty
            ? 'border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning-text)]'
            : 'border-[var(--critical-border)] bg-[var(--critical-bg)] text-[var(--critical-text)]'
        }`}
      >
        <Icon className="h-6 w-6" />
      </div>
      <h1 className="text-lg font-semibold text-[var(--text-primary)]">
        {isEmpty ? 'No filing records available' : 'Unable to process company dataset'}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{error.message}</p>
      {error.details && (
        <p className="font-mono-id mt-3 rounded-md border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          {error.details}
        </p>
      )}
    </main>
  );
}
