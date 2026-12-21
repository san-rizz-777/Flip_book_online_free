import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  Download,
  Eye,
  FileText,
  Info,
  Share2,
  Sparkles,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { fetchBookDetail, fetchBooks, requestBookDownload } from '../api/library';
import { BookCover } from '../components/BookCard';
import { BookshelfRow } from '../components/BookshelfRow';
import { ErrorState } from '../components/States';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { copyToClipboard, formatCount, formatDate, formatFileSize, getBookShareUrl } from '../lib/format';
import { getReadingProgress, isBookBookmarked, toggleBookBookmark } from '../lib/storage';
import type { BookCard as BookCardType, BookDetail } from '../types/library';

export function BookDetailPage() {
  const { slug = '' } = useParams();
  const [book, setBook] = useState<BookDetail | null>(null);
  const [related, setRelated] = useState<BookCardType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useDocumentTitle(book?.title);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setNotFound(false);

    fetchBookDetail(slug, controller.signal)
      .then((detail) => {
        setBook(detail);
        setBookmarked(isBookBookmarked(detail.slug));
        setLoading(false);

        fetchBooks({ category: detail.category.slug, page_size: 5 }, controller.signal)
          .then((res) => {
            setRelated(res.results.filter((b) => b.slug !== detail.slug).slice(0, 4));
          })
          .catch(() => {});
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        if (err.status === 404) {
          setNotFound(true);
        } else {
          setError(err.message || 'Could not load book details.');
        }
        setLoading(false);
      });

    return () => controller.abort();
  }, [slug]);

  const progress = book ? getReadingProgress(book.slug) : null;

  const handleBookmark = () => {
    if (!book) return;
    setBookmarked(toggleBookBookmark(book));
  };

  const handleShare = async () => {
    if (!book) return;
    const ok = await copyToClipboard(getBookShareUrl(book.slug));
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleDownload = async () => {
    if (!book || !book.allow_download || downloading) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      const res = await requestBookDownload(book.slug);
      setBook((prev) => (prev ? { ...prev, downloads_count: res.downloads_count } : prev));
      const link = document.createElement('a');
      link.href = res.download_url;
      link.download = res.filename;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to start download.';
      setDownloadError(msg);
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8" role="status" aria-label="Loading book">
        <div className="skeleton mb-8 h-5 w-28 rounded" />
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-4">
            <div className="skeleton aspect-[2/3] w-full rounded-lg" />
          </div>
          <div className="space-y-4 md:col-span-8">
            <div className="skeleton h-12 w-3/4 rounded" />
            <div className="skeleton h-6 w-1/3 rounded" />
            <div className="skeleton h-28 w-full rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <ErrorState
          title="Book not found"
          message="This volume may have been removed or unpublished."
        />
        <div className="mt-6 text-center">
          <Link to="/browse" className="text-sm font-medium text-[var(--accent)] hover:underline">
            Return to catalog
          </Link>
        </div>
      </div>
    );
  }

  if (error || !book) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:px-8">
        <ErrorState message={error || 'Unable to display book.'} />
      </div>
    );
  }

  return (
    <div>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <Link
          to="/browse"
          className="mb-8 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to shelves
        </Link>

        <div className="grid gap-10 md:grid-cols-12 lg:gap-14">
          {/* Cover column */}
          <div className="mx-auto w-full max-w-xs md:col-span-4 md:max-w-none">
            <BookCover title={book.title} author={book.author} coverUrl={book.cover_url} />
          </div>

          {/* Info column */}
          <div className="md:col-span-8">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/browse?category=${encodeURIComponent(book.category.slug)}`}
                className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-medium text-[var(--accent)] transition-opacity hover:opacity-85"
              >
                {book.category.name}
              </Link>
              {book.is_featured && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brass-soft)] px-3 py-1 text-xs font-medium text-[var(--brass)]">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Featured
                </span>
              )}
            </div>

            <h1 className="mt-4 font-display text-4xl font-semibold leading-tight tracking-tight text-[var(--ink)] sm:text-5xl">
              {book.title}
            </h1>
            <p className="mt-2 font-serif-read text-xl italic text-[var(--ink-muted)]">
              by {book.author}
            </p>

            {/* Primary actions */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to={`/read/${book.slug}`}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-7 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[var(--accent-hover)]"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                {progress && progress.page > 1
                  ? `Resume reading (p. ${progress.page})`
                  : 'Read in flip reader'}
              </Link>

              <button
                type="button"
                onClick={handleBookmark}
                aria-pressed={bookmarked}
                className={`inline-flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-medium transition-colors ${
                  bookmarked
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`} aria-hidden="true" />
                {bookmarked ? 'Bookmarked' : 'Bookmark'}
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 py-3 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-subtle)]"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-[var(--sage)]" aria-hidden="true" />
                    Link copied
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    Share
                  </>
                )}
              </button>

              {book.allow_download && (
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloading}
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-5 py-3 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {downloading ? 'Preparing…' : 'Download PDF'}
                </button>
              )}
            </div>

            {downloadError && (
              <p role="alert" className="mt-3 text-sm text-[var(--accent)]">
                {downloadError}
              </p>
            )}

            {!book.allow_download && (
              <p className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)]/70 px-3.5 py-2.5 text-xs text-[var(--ink-muted)]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
                <span>
                  Direct download is disabled for this edition. Because files are served from a
                  public URL for browser reading, technical copying cannot be strictly prevented.
                </span>
              </p>
            )}

            {/* Description */}
            <div className="mt-8 border-t border-[var(--border)] pt-6">
              <h2 className="font-display text-2xl font-semibold text-[var(--ink)]">About this edition</h2>
              <p className="mt-3 max-w-2xl whitespace-pre-line font-serif-read text-[1.06rem] leading-relaxed text-[var(--ink-muted)]">
                {book.description || 'No description has been added for this volume yet.'}
              </p>
            </div>

            {/* Metadata strip */}
            <dl className="mt-8 grid grid-cols-2 gap-4 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5 sm:grid-cols-4">
              <div>
                <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--ink-faint)]">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Pages
                </dt>
                <dd className="mt-1 text-lg font-semibold text-[var(--ink)]">{book.page_count}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--ink-faint)]">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Views
                </dt>
                <dd className="mt-1 text-lg font-semibold text-[var(--ink)]">
                  {formatCount(book.views_count)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wider text-[var(--ink-faint)]">File size</dt>
                <dd className="mt-1 text-lg font-semibold text-[var(--ink)]">
                  {formatFileSize(book.pdf_size_bytes)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] uppercase tracking-wider text-[var(--ink-faint)]">Published</dt>
                <dd className="mt-1 text-sm font-medium text-[var(--ink)]">
                  {formatDate(book.published_at)}
                </dd>
              </div>
            </dl>

            {/* Tags */}
            {book.tags.length > 0 && (
              <div className="mt-6 flex flex-wrap items-center gap-2">
                <span className="text-xs uppercase tracking-wider text-[var(--ink-faint)]">Tags</span>
                {book.tags.map((tag) => (
                  <Link
                    key={tag.id}
                    to={`/browse?tag=${encodeURIComponent(tag.slug)}`}
                    className="rounded-md bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--accent)]"
                  >
                    #{tag.name}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <BookshelfRow
          title={`More in ${book.category.name}`}
          books={related}
          viewAllTo={`/browse?category=${encodeURIComponent(book.category.slug)}`}
        />
      )}
    </div>
  );
}
