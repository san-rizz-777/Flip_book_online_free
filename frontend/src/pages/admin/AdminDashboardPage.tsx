import { useEffect, useState } from 'react';
import { BookOpen, Download, Eye, FileText, Plus, Tags } from 'lucide-react';
import { Link } from 'react-router-dom';
import { fetchAdminDashboard } from '../../api/library';
import { useAdminAuth } from '../../components/AdminLayout';
import { ErrorState } from '../../components/States';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { formatCount, formatDate } from '../../lib/format';
import type { DashboardPayload } from '../../types/library';

export function AdminDashboardPage() {
  useDocumentTitle('Admin Dashboard');
  const { user } = useAdminAuth();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchAdminDashboard(controller.signal)
      .then((res) => {
        setData(res);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message || 'Could not load dashboard metrics.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [reloadTick]);

  if (loading) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading dashboard">
        <div className="skeleton h-10 w-64 rounded" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return <ErrorState message={error || 'Unable to load dashboard.'} onRetry={() => setReloadTick((t) => t + 1)} />;
  }

  const { totals } = data;
  const kpis = [
    {
      label: 'Total Books',
      value: totals.total_books,
      detail: `${totals.published_books} published · ${totals.draft_books} drafts`,
      icon: BookOpen,
    },
    {
      label: 'Total Views',
      value: totals.total_views,
      detail: 'Across all catalog editions',
      icon: Eye,
    },
    {
      label: 'Total Downloads',
      value: totals.total_downloads,
      detail: 'Books with downloads enabled',
      icon: Download,
    },
    {
      label: 'Taxonomy',
      value: totals.total_categories,
      detail: `${totals.total_categories} categories · ${totals.total_tags} tags`,
      icon: Tags,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
            Overview
          </p>
          <h1 className="mt-1 font-display text-4xl font-semibold text-[var(--ink)]">
            Welcome back, {user.first_name || user.username}
          </h1>
        </div>
        <Link
          to="/admin/books/new"
          className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Upload new book
        </Link>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-[var(--ink-faint)]">
                  {kpi.label}
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 font-display text-4xl font-semibold text-[var(--ink)]">
                {formatCount(kpi.value)}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">{kpi.detail}</p>
            </div>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Most Viewed */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">Most Viewed</h2>
            <Link to="/admin/books" className="text-xs font-medium text-[var(--accent)] hover:underline">
              Manage all
            </Link>
          </div>
          {data.top_books.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--ink-muted)]">No books uploaded yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {data.top_books.map((book) => (
                <li key={book.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <Link
                      to={`/admin/books/${book.id}/edit`}
                      className="block truncate font-serif-read text-sm font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                    >
                      {book.title}
                    </Link>
                    <p className="truncate text-xs text-[var(--ink-muted)]">{book.author}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4 text-xs text-[var(--ink-muted)]">
                    <span className="inline-flex items-center gap-1" title="Views">
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCount(book.views_count)}
                    </span>
                    <span className="inline-flex items-center gap-1" title="Downloads">
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatCount(book.downloads_count)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Recently Uploaded */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">
              Recently Added
            </h2>
            <Link to="/admin/books/new" className="text-xs font-medium text-[var(--accent)] hover:underline">
              + Add book
            </Link>
          </div>
          {data.recent_books.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--ink-muted)]">No books uploaded yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {data.recent_books.map((book) => (
                <li key={book.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <Link
                      to={`/admin/books/${book.id}/edit`}
                      className="block truncate font-serif-read text-sm font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                    >
                      {book.title}
                    </Link>
                    <p className="inline-flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                      <span>{book.category.name}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3 w-3" aria-hidden="true" />
                        {book.page_count} pp.
                      </span>
                      <span>·</span>
                      <span>{formatDate(book.created_at)}</span>
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      book.is_published
                        ? 'bg-[var(--sage-soft)] text-[var(--sage)]'
                        : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {book.is_published ? 'Published' : 'Draft'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
