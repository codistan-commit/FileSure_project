import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'critical';

interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
}

const TONE_STYLES: Record<BadgeTone, string> = {
  neutral:
    'bg-[var(--surface-secondary)] text-[var(--text-secondary)] border-[var(--border)]',
  info:
    'bg-[var(--info-bg)] text-[var(--info-text)] border-[var(--info-border)]',
  success:
    'bg-[var(--success-bg)] text-[var(--success-text)] border-[var(--success-border)]',
  warning:
    'bg-[var(--warning-bg)] text-[var(--warning-text)] border-[var(--warning-border)]',
  critical:
    'bg-[var(--critical-bg)] text-[var(--critical-text)] border-[var(--critical-border)]',
};

export function Badge({ children, tone = 'neutral', mono = false, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap ${
        mono ? 'font-mono-id' : ''
      } ${TONE_STYLES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
