import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

interface JsonInspectorProps {
  data: Record<string, unknown>;
  title?: string;
}

export function JsonInspector({ data, title = 'Original source JSON record' }: JsonInspectorProps) {
  const [copied, setCopied] = useState(false);
  const formatted = JSON.stringify(data, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="max-w-full overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-1.5">
        <span className="truncate text-[11px] font-medium text-[var(--text-secondary)]">
          {title}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          aria-label="Copy source JSON"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-[var(--success-solid)]" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy JSON
            </>
          )}
        </button>
      </div>
      <pre className="font-mono-id max-h-64 overflow-x-auto whitespace-pre-wrap break-words p-3 text-[12px] leading-5 text-[var(--text-primary)]">
        {formatted}
      </pre>
    </div>
  );
}
