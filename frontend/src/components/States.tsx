import { AlertCircle, BookOpen, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

export function BookGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 md:grid-cols-4 lg:gap-x-7"
      role="status"
      aria-label="Loading books"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="flex flex-col">
          <div className="skeleton aspect-[2/3] w-full rounded-[3px_8px_8px_3px]" />
          <div className="skeleton mt-3.5 h-4 w-4/5 rounded" />
          <div className="skeleton mt-2 h-3.5 w-3/5 rounded" />
          <div className="skeleton mt-2 h-3 w-2/5 rounded" />
        </div>
      ))}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-md flex-col items-center rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] px-6 py-10 text-center shadow-sm"
    >
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </span>
      <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">{title}</h2>
      <p className="mt-2 text-sm text-[var(--ink-muted)]">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)]/70 px-6 py-12 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
        {icon || <BookOpen className="h-6 w-6" aria-hidden="true" />}
      </span>
      <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">{title}</h2>
      <p className="mt-2 text-sm text-[var(--ink-muted)]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
