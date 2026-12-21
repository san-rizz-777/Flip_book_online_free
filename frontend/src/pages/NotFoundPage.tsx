import { ArrowLeft, BookX } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('Page Not Found');

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
      <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
        <BookX className="h-8 w-8" aria-hidden="true" />
      </span>
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--ink-faint)]">
        Error 404
      </p>
      <h1 className="mt-2 font-display text-5xl font-semibold text-[var(--ink)]">
        Page missing from the shelf
      </h1>
      <p className="mt-3 text-sm text-[var(--ink-muted)]">
        The address you followed doesn’t lead to a page in The Reading Room.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-2.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back home
        </Link>
        <Link
          to="/browse"
          className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-6 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
        >
          Browse catalog
        </Link>
      </div>
    </div>
  );
}
