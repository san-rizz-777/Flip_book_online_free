import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, Compass, Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchHome } from '../api/library';
import { BookCover } from '../components/BookCard';
import { BookshelfRow } from '../components/BookshelfRow';
import { BookGridSkeleton, EmptyState, ErrorState } from '../components/States';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { getAllReadingProgress } from '../lib/storage';
import type { HomePayload, ReadingProgress } from '../types/library';

export function HomePage() {
  useDocumentTitle();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [data, setData] = useState<HomePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [recentReads, setRecentReads] = useState<ReadingProgress[]>(() =>
    getAllReadingProgress().slice(0, 4),
  );

  useEffect(() => {
    setRecentReads(getAllReadingProgress().slice(0, 4));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchHome(controller.signal)
      .then((payload) => {
        setData(payload);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message || 'Unable to load library shelves.');
        setLoading(false);
      });

    return () => controller.abort();
  }, [reloadTick]);

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/browse?q=${encodeURIComponent(q)}` : '/browse');
  };

  const hasAnyBooks =
    data && (data.featured.length > 0 || data.recent.length > 0 || data.categories.length > 0);

  return (
    <div>
      {/* Warm editorial hero */}
      <section className="relative overflow-hidden border-b border-[var(--border)] bg-[var(--bg-elevated)]/70">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[var(--accent)]/5 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-[var(--brass)]/10 blur-3xl" />

        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.22em] text-[var(--accent)]">
              Open Reading Room
            </p>
            <h1 className="font-display text-5xl font-semibold leading-[1.06] tracking-tight text-[var(--ink)] sm:text-6xl">
              Pull a book from the shelf and turn the page.
            </h1>
            <p className="mt-5 max-w-xl font-serif-read text-lg leading-relaxed text-[var(--ink-muted)]">
              A quiet digital library where every volume opens in a tactile page-flip reader.
              Search by title, author, or tag, bookmark your place, and read freely—no account
              needed.
            </p>

            <form
              onSubmit={handleSearch}
              className="mt-8 flex max-w-lg flex-col gap-2.5 sm:flex-row"
              role="search"
              aria-label="Search library books"
            >
              <label htmlFor="home-search" className="sr-only">
                Search by title, author, or tag
              </label>
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]"
                  aria-hidden="true"
                />
                <input
                  id="home-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, author, or tag…"
                  className="w-full rounded-full border border-[var(--border-strong)] bg-[var(--bg)] py-3 pl-10 pr-4 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[var(--accent-hover)]"
              >
                Explore
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>

            <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-[var(--ink-faint)]">
              <Link
                to="/browse"
                className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--accent)]"
              >
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                Browse full catalog
              </Link>
              <span aria-hidden="true">·</span>
              <span>Saves progress privately in your browser</span>
            </div>
          </div>

          {/* Decorative fanned stack from featured books */}
          <div className="hidden lg:col-span-5 lg:block">
            {data && data.featured.length > 0 ? (
              <div className="relative mx-auto flex h-[340px] max-w-sm items-center justify-center">
                {data.featured.slice(0, 3).map((book, index) => {
                  const transforms = [
                    '-rotate-8 -translate-x-16 translate-y-4 z-10 scale-90',
                    'rotate-7 translate-x-16 translate-y-5 z-10 scale-90',
                    'rotate-0 -translate-y-1 z-20',
                  ];
                  const order = index === 0 ? 2 : index === 1 ? 0 : 1;
                  return (
                    <Link
                      key={book.id}
                      to={`/books/${book.slug}`}
                      aria-label={`Read ${book.title}`}
                      className={`absolute w-44 transition-transform duration-300 hover:z-30 hover:scale-105 ${transforms[order]}`}
                    >
                      <BookCover
                        title={book.title}
                        author={book.author}
                        coverUrl={book.cover_url}
                      />
                    </Link>
                  );
                })}
              </div>
            ) : (
              <div className="mx-auto flex h-[300px] max-w-xs items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/60 p-8 text-center">
                <div>
                  <BookOpen className="mx-auto h-10 w-10 text-[var(--ink-faint)]" aria-hidden="true" />
                  <p className="mt-3 font-display text-2xl text-[var(--ink)]">Curated Editions</p>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    Realistic page-flip reading on desktop and mobile.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Continue reading strip (browser localStorage) */}
      {recentReads.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">
              Continue Reading
            </h2>
            <Link
              to="/bookmarks"
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              View bookmarks
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentReads.map((item) => {
              const pct =
                item.totalPages > 0 ? Math.min(100, Math.round((item.page / item.totalPages) * 100)) : 0;
              return (
                <Link
                  key={item.slug}
                  to={`/read/${item.slug}`}
                  className="group flex items-center gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3 shadow-sm transition-all hover:border-[var(--border-strong)] hover:shadow-md"
                >
                  <div className="w-12 shrink-0">
                    <BookCover
                      title={item.title}
                      author={item.author}
                      coverUrl={item.cover_url}
                      className="rounded-[2px_4px_4px_2px]"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-serif-read text-sm font-medium text-[var(--ink)] group-hover:text-[var(--accent)]">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-[var(--ink-muted)]">{item.author}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="h-full rounded-full bg-[var(--accent)] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="shrink-0 text-[11px] font-medium text-[var(--ink-faint)]">
                        p. {item.page}
                        {item.totalPages ? `/${item.totalPages}` : ''}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Main shelves */}
      {loading && (
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="skeleton mb-6 h-9 w-56 rounded" />
          <BookGridSkeleton count={8} />
        </div>
      )}

      {!loading && error && (
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <ErrorState
            title="Could not reach the shelves"
            message={error}
            onRetry={() => setReloadTick((t) => t + 1)}
          />
        </div>
      )}

      {!loading && !error && !hasAnyBooks && (
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <EmptyState
            title="The shelves are currently empty"
            description="No books have been published yet. Administrators can upload PDFs from the Admin panel."
            action={
              <Link
                to="/admin"
                className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Go to Admin
              </Link>
            }
          />
        </div>
      )}

      {!loading && !error && data && hasAnyBooks && (
        <>
          <BookshelfRow
            title="Featured Selections"
            subtitle="Hand-picked volumes from the reading room desk."
            books={data.featured}
            viewAllTo="/browse?featured=true"
            viewAllLabel="See featured"
          />

          <BookshelfRow
            title="Recently Added"
            subtitle="The newest editions placed onto the shelves."
            books={data.recent}
            viewAllTo="/browse?ordering=-published_at"
            viewAllLabel="Browse newest"
          />

          {data.categories.map((category) => (
            <BookshelfRow
              key={category.id}
              title={category.name}
              subtitle={category.description || `${category.book_count} books available`}
              books={category.books}
              viewAllTo={`/browse?category=${encodeURIComponent(category.slug)}`}
              viewAllLabel={`View all ${category.book_count}`}
            />
          ))}
        </>
      )}
    </div>
  );
}
