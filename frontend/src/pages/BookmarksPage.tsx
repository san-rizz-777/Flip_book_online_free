import { useEffect, useState } from 'react';
import { Bookmark, BookOpen, Compass, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BookCover } from '../components/BookCard';
import { EmptyState } from '../components/States';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import {
  getAllPageBookmarks,
  getAllReadingProgress,
  getBookBookmarks,
  removeBookBookmark,
  removePageBookmark,
  removeReadingProgress,
  type BookmarkedPagesGroup,
} from '../lib/storage';
import type { BookBookmark, ReadingProgress } from '../types/library';

export function BookmarksPage() {
  useDocumentTitle('Your Bookmarks');
  const [books, setBooks] = useState<BookBookmark[]>(() => getBookBookmarks());
  const [pageGroups, setPageGroups] = useState<BookmarkedPagesGroup[]>(() => getAllPageBookmarks());
  const [progress, setProgress] = useState<ReadingProgress[]>(() => getAllReadingProgress());

  useEffect(() => {
    const sync = () => {
      setBooks(getBookBookmarks());
      setPageGroups(getAllPageBookmarks());
      setProgress(getAllReadingProgress());
    };
    window.addEventListener('readingroom:bookmarks-changed', sync);
    return () => window.removeEventListener('readingroom:bookmarks-changed', sync);
  }, []);

  const titleBySlug = new Map<string, string>();
  for (const b of books) titleBySlug.set(b.slug, b.title);
  for (const p of progress) titleBySlug.set(p.slug, p.title);

  const hasNothing = books.length === 0 && pageGroups.length === 0 && progress.length === 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 border-b border-[var(--border)] pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
          Personal Shelf
        </p>
        <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight text-[var(--ink)] sm:text-5xl">
          Bookmarks & Progress
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          Saved privately in this browser—no account required. Clearing site data removes these
          items.
        </p>
      </div>

      {hasNothing ? (
        <EmptyState
          icon={<Bookmark className="h-6 w-6" />}
          title="Nothing saved yet"
          description="Bookmark books you want to return to, or mark individual pages inside the flip reader."
          action={
            <Link
              to="/browse"
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              Browse books
            </Link>
          }
        />
      ) : (
        <div className="space-y-12">
          {books.length > 0 && (
            <section>
              <h2 className="mb-5 font-display text-3xl font-semibold text-[var(--ink)]">
                Saved Books ({books.length})
              </h2>
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
                {books.map((book) => (
                  <div key={book.slug} className="group flex flex-col">
                    <Link to={`/books/${book.slug}`}>
                      <BookCover
                        title={book.title}
                        author={book.author}
                        coverUrl={book.cover_url}
                      />
                    </Link>
                    <Link
                      to={`/books/${book.slug}`}
                      className="mt-3 font-serif-read text-base font-medium text-[var(--ink)] hover:text-[var(--accent)] line-clamp-2"
                    >
                      {book.title}
                    </Link>
                    <p className="text-xs text-[var(--ink-muted)]">{book.author}</p>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <Link
                        to={`/read/${book.slug}`}
                        className="font-medium text-[var(--accent)] hover:underline"
                      >
                        Read now
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeBookBookmark(book.slug)}
                        className="inline-flex items-center gap-1 text-[var(--ink-faint)] hover:text-[var(--accent)]"
                        aria-label={`Remove ${book.title} from bookmarks`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {pageGroups.length > 0 && (
            <section>
              <h2 className="mb-4 font-display text-3xl font-semibold text-[var(--ink)]">
                Bookmarked Pages
              </h2>
              <div className="space-y-4">
                {pageGroups.map((group) => (
                  <div
                    key={group.slug}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5"
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <Link
                        to={`/books/${group.slug}`}
                        className="font-serif-read text-lg font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                      >
                        {titleBySlug.get(group.slug) || group.slug}
                      </Link>
                      <span className="text-xs text-[var(--ink-faint)]">
                        {group.pages.length} saved page{group.pages.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {group.pages.map((entry) => (
                        <div
                          key={entry.page}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-subtle)] pl-3.5 pr-1.5 py-1 text-xs"
                        >
                          <Link
                            to={`/read/${group.slug}?page=${entry.page}`}
                            className="inline-flex items-center gap-1 font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                          >
                            <BookOpen className="h-3 w-3" aria-hidden="true" />
                            Page {entry.page}
                          </Link>
                          <button
                            type="button"
                            onClick={() => removePageBookmark(group.slug, entry.page)}
                            aria-label={`Remove page ${entry.page} bookmark`}
                            className="rounded-full p-1 text-[var(--ink-faint)] hover:bg-[var(--bg-elevated)] hover:text-[var(--accent)]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {progress.length > 0 && (
            <section>
              <h2 className="mb-4 font-display text-3xl font-semibold text-[var(--ink)]">
                Reading Progress
              </h2>
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
                {progress.map((item) => {
                  const pct =
                    item.totalPages > 0
                      ? Math.min(100, Math.round((item.page / item.totalPages) * 100))
                      : 0;
                  return (
                    <div
                      key={item.slug}
                      className="flex flex-wrap items-center justify-between gap-4 p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/read/${item.slug}`}
                          className="font-serif-read text-base font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                        >
                          {item.title}
                        </Link>
                        <p className="text-xs text-[var(--ink-muted)]">
                          {item.author} · Last read page {item.page}
                          {item.totalPages ? ` of ${item.totalPages} (${pct}%)` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <Link
                          to={`/read/${item.slug}`}
                          className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
                        >
                          Resume
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            removeReadingProgress(item.slug);
                            setProgress(getAllReadingProgress());
                          }}
                          className="text-xs text-[var(--ink-faint)] hover:text-[var(--accent)]"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
