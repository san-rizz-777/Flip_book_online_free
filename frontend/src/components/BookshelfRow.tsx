import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { BookCard as BookCardType } from '../types/library';
import { BookCard } from './BookCard';

interface BookshelfRowProps {
  title: string;
  subtitle?: string;
  books: BookCardType[];
  viewAllTo?: string;
  viewAllLabel?: string;
  showLedge?: boolean;
}

export function BookshelfRow({
  title,
  subtitle,
  books,
  viewAllTo,
  viewAllLabel = 'View all',
  showLedge = true,
}: BookshelfRowProps) {
  if (books.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border)] pb-3">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-[2.1rem]">
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-sm text-[var(--ink-muted)]">{subtitle}</p>}
        </div>
        {viewAllTo && (
          <Link
            to={viewAllTo}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent)] transition-colors hover:text-[var(--accent-hover)]"
          >
            {viewAllLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 md:grid-cols-4 lg:gap-x-7">
        {books.map((book) => (
          <BookCard key={book.id} book={book} />
        ))}
      </div>

      {showLedge && <div className="shelf-ledge mt-8 hidden sm:block" aria-hidden="true" />}
    </section>
  );
}
