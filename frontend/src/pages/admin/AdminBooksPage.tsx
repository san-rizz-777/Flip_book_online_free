import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  deleteAdminBook,
  fetchAdminBooks,
  patchAdminBookJson,
  publishAdminBook,
  unpublishAdminBook,
} from '../../api/library';
import { EmptyState, ErrorState } from '../../components/States';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { formatCount } from '../../lib/format';
import type { AdminBook, PaginatedResponse } from '../../types/library';

export function AdminBooksPage() {
  useDocumentTitle('Manage Books');
  const [data, setData] = useState<PaginatedResponse<AdminBook> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchAdminBooks(
      {
        q: submittedSearch,
        is_published: statusFilter,
        page,
        page_size: 15,
      },
      controller.signal,
    )
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message || 'Could not load books.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [submittedSearch, statusFilter, page, reloadTick]);

  const handleTogglePublish = async (book: AdminBook) => {
    setBusyId(book.id);
    setActionError(null);
    try {
      const updated = book.is_published
        ? await unpublishAdminBook(book.id)
        : await publishAdminBook(book.id);
      setData((prev) =>
        prev
          ? { ...prev, results: prev.results.map((item) => (item.id === updated.id ? updated : item)) }
          : prev,
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not update publish status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleFeatured = async (book: AdminBook) => {
    setBusyId(book.id);
    setActionError(null);
    try {
      const updated = await patchAdminBookJson(book.id, { is_featured: !book.is_featured });
      setData((prev) =>
        prev
          ? { ...prev, results: prev.results.map((item) => (item.id === updated.id ? updated : item)) }
          : prev,
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Could not update featured status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (book: AdminBook) => {
    if (!window.confirm(`Delete "${book.title}" permanently? Its PDF and cover will also be removed.`)) {
      return;
    }
    setBusyId(book.id);
    setActionError(null);
    try {
      await deleteAdminBook(book.id);
      setReloadTick((t) => t + 1);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete book.');
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.count / 15)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
            Catalog Management
          </p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-[var(--ink)]">Books</h1>
        </div>
        <Link
          to="/admin/books/new"
          className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add book
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSubmittedSearch(search.trim());
          }}
          className="flex flex-1 gap-2"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, author, slug, or tag…"
              className="w-full rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-2 pl-10 pr-4 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
          >
            Search
          </button>
        </form>

        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          aria-label="Filter by publication status"
          className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
        >
          <option value="">All statuses</option>
          <option value="true">Published</option>
          <option value="false">Drafts</option>
        </select>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent)]"
        >
          {actionError}
        </div>
      )}

      {loading && (
        <div className="space-y-2" role="status" aria-label="Loading books">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-16 rounded-xl" />
          ))}
        </div>
      )}

      {!loading && error && (
        <ErrorState message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      )}

      {!loading && !error && data && data.results.length === 0 && (
        <EmptyState
          title="No books found"
          description="Upload your first PDF book to start building the reading room."
          action={
            <Link
              to="/admin/books/new"
              className="rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              Upload book
            </Link>
          }
        />
      )}

      {!loading && !error && data && data.results.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] shadow-sm">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)]/60 text-xs uppercase tracking-wider text-[var(--ink-faint)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Book</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Pages</th>
                  <th className="px-4 py-3 font-medium">Stats</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.results.map((book) => (
                  <tr key={book.id} className="hover:bg-[var(--bg-subtle)]/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-8 shrink-0 overflow-hidden rounded border border-[var(--border)] bg-[var(--bg-subtle)]">
                          {book.cover_url && (
                            <img
                              src={book.cover_url}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-serif-read font-medium text-[var(--ink)]">
                            {book.title}
                          </p>
                          <p className="truncate text-xs text-[var(--ink-muted)]">{book.author}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">
                      {book.category.name}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">
                      {book.page_count}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">
                      {formatCount(book.views_count)} views · {formatCount(book.downloads_count)} dl
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === book.id}
                          onClick={() => handleTogglePublish(book)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                            book.is_published
                              ? 'bg-[var(--sage-soft)] text-[var(--sage)] hover:opacity-80'
                              : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                          }`}
                          title="Click to toggle published state"
                        >
                          {book.is_published ? 'Published' : 'Draft'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === book.id}
                          onClick={() => handleToggleFeatured(book)}
                          aria-label={book.is_featured ? 'Unfeature book' : 'Feature book'}
                          title={book.is_featured ? 'Featured (click to remove)' : 'Mark as featured'}
                          className={`rounded-full p-1 transition-colors disabled:opacity-50 ${
                            book.is_featured
                              ? 'bg-[var(--brass-soft)] text-[var(--brass)]'
                              : 'text-[var(--ink-faint)] hover:text-[var(--ink)]'
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {book.is_published && (
                          <Link
                            to={`/books/${book.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`View ${book.title}`}
                            title="View public page"
                            className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Link>
                        )}
                        <Link
                          to={`/admin/books/${book.id}/edit`}
                          aria-label={`Edit ${book.title}`}
                          title="Edit book"
                          className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]"
                        >
                          <Edit3 className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          disabled={busyId === book.id}
                          onClick={() => handleDelete(book)}
                          aria-label={`Delete ${book.title}`}
                          title="Delete book"
                          className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-1.5 text-xs font-medium disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <span className="text-xs text-[var(--ink-muted)]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-1.5 text-xs font-medium disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
