import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { fetchBooks, fetchCategories, fetchTags } from '../api/library';
import { BookCard } from '../components/BookCard';
import { BookGridSkeleton, EmptyState, ErrorState } from '../components/States';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { BookCard as BookCardType, Category, PaginatedResponse, Tag } from '../types/library';

const SORT_OPTIONS = [
  { value: '-published_at', label: 'Newest first' },
  { value: 'published_at', label: 'Oldest first' },
  { value: 'title', label: 'Title (A–Z)' },
  { value: '-title', label: 'Title (Z–A)' },
  { value: '-views_count', label: 'Most viewed' },
  { value: '-page_count', label: 'Longest first' },
  { value: 'page_count', label: 'Shortest first' },
];

const PAGE_SIZE = 12;

export function BrowsePage() {
  useDocumentTitle('Browse Catalog');
  const [searchParams, setSearchParams] = useSearchParams();

  const query = searchParams.get('q') || '';
  const selectedCategory = searchParams.get('category') || '';
  const selectedTag = searchParams.get('tag') || '';
  const featuredOnly = searchParams.get('featured') === 'true';
  const ordering = searchParams.get('ordering') || '-published_at';
  const page = Math.max(1, Number(searchParams.get('page') || 1) || 1);

  const [searchInput, setSearchInput] = useState(query);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [data, setData] = useState<PaginatedResponse<BookCardType> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setSearchInput(query);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchCategories(controller.signal), fetchTags(controller.signal)])
      .then(([cats, tagList]) => {
        setCategories(cats);
        setTags(tagList);
      })
      .catch(() => {
        // Non-blocking filter metadata failure
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchBooks(
      {
        q: query,
        category: selectedCategory,
        tag: selectedTag,
        featured: featuredOnly,
        ordering,
        page,
        page_size: PAGE_SIZE,
      },
      controller.signal,
    )
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message || 'Could not load catalog.');
        setLoading(false);
      });

    return () => controller.abort();
  }, [query, selectedCategory, selectedTag, featuredOnly, ordering, page, reloadTick]);

  const updateParams = (updates: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (!value) next.delete(key);
      else next.set(key, value);
    }
    if (resetPage) next.delete('page');
    setSearchParams(next);
  };

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    updateParams({ q: searchInput.trim() || null });
  };

  const clearAllFilters = () => {
    setSearchInput('');
    setSearchParams({});
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.count / PAGE_SIZE)) : 1;
  const hasFilters = Boolean(query || selectedCategory || selectedTag || featuredOnly);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 border-b border-[var(--border)] pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
          The Catalog
        </p>
        <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight text-[var(--ink)] sm:text-5xl">
          Browse the Shelves
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          Search across titles, authors, and tags, or narrow by category.
        </p>

        {/* Search + Sort bar */}
        <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center">
          <form onSubmit={handleSearchSubmit} className="relative flex flex-1 gap-2" role="search">
            <label htmlFor="catalog-search" className="sr-only">
              Search books by title, author, or tag
            </label>
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]"
                aria-hidden="true"
              />
              <input
                id="catalog-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search title, author, or tag…"
                className="w-full rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-2.5 pl-10 pr-4 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              Search
            </button>
          </form>

          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[var(--ink-faint)]" aria-hidden="true" />
            <label htmlFor="catalog-sort" className="sr-only">
              Sort books
            </label>
            <select
              id="catalog-sort"
              value={ordering}
              onChange={(e) => updateParams({ ordering: e.target.value }, false)}
              className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Category filter chips */}
        {categories.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filter by category">
            <button
              type="button"
              onClick={() => updateParams({ category: null })}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                !selectedCategory
                  ? 'bg-[var(--ink)] text-[var(--bg)]'
                  : 'border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
              }`}
            >
              All categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => updateParams({ category: selectedCategory === cat.slug ? null : cat.slug })}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  selectedCategory === cat.slug
                    ? 'bg-[var(--accent)] text-white'
                    : 'border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]'
                }`}
              >
                {cat.name}
                <span className="ml-1.5 opacity-70">{cat.book_count}</span>
              </button>
            ))}
          </div>
        )}

        {/* Tags row */}
        {tags.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by tag">
            <span className="mr-1 text-[11px] uppercase tracking-wider text-[var(--ink-faint)]">
              Tags:
            </span>
            {tags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                onClick={() => updateParams({ tag: selectedTag === tag.slug ? null : tag.slug })}
                className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
                  selectedTag === tag.slug
                    ? 'bg-[var(--sage)] text-white'
                    : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                #{tag.name}
              </button>
            ))}
          </div>
        )}

        {/* Active filters summary */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
          <span>
            {loading
              ? 'Searching shelves…'
              : data
                ? `${data.count} book${data.count === 1 ? '' : 's'} found`
                : ''}
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Clear all filters
            </button>
          )}
        </div>
      </div>

      {loading && <BookGridSkeleton count={8} />}

      {!loading && error && (
        <ErrorState
          title="Unable to load books"
          message={error}
          onRetry={() => setReloadTick((t) => t + 1)}
        />
      )}

      {!loading && !error && data && data.results.length === 0 && (
        <EmptyState
          title="No matching books"
          description="Try broadening your search terms or clearing the active category and tag filters."
          action={
            hasFilters ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Reset filters
              </button>
            ) : undefined
          }
        />
      )}

      {!loading && !error && data && data.results.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-x-5 gap-y-9 sm:grid-cols-3 md:grid-cols-4 lg:gap-x-7">
            {data.results.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>

          {totalPages > 1 && (
            <nav
              aria-label="Pagination"
              className="mt-12 flex items-center justify-center gap-3 border-t border-[var(--border)] pt-6"
            >
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => updateParams({ page: String(page - 1) }, false)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </button>
              <span className="px-3 text-sm text-[var(--ink-muted)]">
                Page <strong className="text-[var(--ink)]">{page}</strong> of{' '}
                <strong className="text-[var(--ink)]">{totalPages}</strong>
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => updateParams({ page: String(page + 1) }, false)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
