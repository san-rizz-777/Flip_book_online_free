import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageFlip } from 'page-flip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Download,
  List,
  Maximize2,
  Minimize2,
  Moon,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { fetchBookDetail, recordBookView, requestBookDownload } from '../api/library';
import { ErrorState } from '../components/States';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useTheme } from '../hooks/useTheme';
import {
  getPageBookmarks,
  getReadingProgress,
  removePageBookmark,
  saveReadingProgress,
  togglePageBookmark,
} from '../lib/storage';
import type { BookDetail, PageBookmark } from '../types/library';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const RENDER_BUFFER = 3; // Render current page ± 3 pages
const EVICT_DISTANCE = 6; // Free canvas memory beyond ± 6 pages

export function ReaderPage() {
  const { slug = '' } = useParams();
  const [searchParams] = useSearchParams();
  const { isDark, toggleTheme } = useTheme();

  const [book, setBook] = useState<BookDetail | null>(null);
  const [loadingBook, setLoadingBook] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageRatio, setPageRatio] = useState(1.414); // height / width fallback
  const [loadingPdf, setLoadingPdf] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [jumpInput, setJumpInput] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 860);

  const [pageBookmarks, setPageBookmarks] = useState<PageBookmark[]>(() => getPageBookmarks(slug));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [resumedBanner, setResumedBanner] = useState<number | null>(null);

  const readerRootRef = useRef<HTMLDivElement | null>(null);
  const bookContainerRef = useRef<HTMLDivElement | null>(null);
  const pageFlipRef = useRef<PageFlip | null>(null);
  const canvasMapRef = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const renderedPagesRef = useRef<Set<number>>(new Set());
  const renderingTasksRef = useRef<Map<number, pdfjsLib.RenderTask>>(new Map());
  const viewRecordedSlugRef = useRef<string | null>(null);

  useDocumentTitle(book ? `Reading: ${book.title}` : 'Reader');

  // Track responsive mobile single-page vs desktop dual-page mode
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 860);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Load book metadata
  useEffect(() => {
    const controller = new AbortController();
    setLoadingBook(true);
    setLoadError(null);
    setPageBookmarks(getPageBookmarks(slug));

    fetchBookDetail(slug, controller.signal)
      .then((detail) => {
        setBook(detail);
        setLoadingBook(false);
        if (viewRecordedSlugRef.current !== detail.slug) {
          viewRecordedSlugRef.current = detail.slug;
          recordBookView(detail.slug).catch(() => {});
        }
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setLoadError(err.status === 404 ? 'Book not found or unpublished.' : err.message);
        setLoadingBook(false);
      });

    return () => controller.abort();
  }, [slug]);

  // Open PDF document (with streaming/range loading enabled, never downloading all pages up front)
  useEffect(() => {
    if (!book?.pdf_url) return;
    let cancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;

    setLoadingPdf(true);
    setLoadError(null);

    const loadingTask = pdfjsLib.getDocument({
      url: book.pdf_url,
      disableAutoFetch: true,
      disableStream: false,
      cMapPacked: true,
    });

    loadingTask.promise
      .then(async (doc) => {
        if (cancelled) {
          await doc.destroy();
          return;
        }
        loadedDoc = doc;
        // Inspect page 1 aspect ratio for accurate flipbook proportions
        try {
          const firstPage = await doc.getPage(1);
          const vp = firstPage.getViewport({ scale: 1 });
          if (vp.width > 0 && vp.height > 0) {
            setPageRatio(Math.min(1.8, Math.max(0.65, vp.height / vp.width)));
          }
        } catch {
          // Keep default ratio
        }
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setLoadingPdf(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err?.message || 'Unable to open PDF document.');
        setLoadingPdf(false);
      });

    return () => {
      cancelled = true;
      for (const task of renderingTasksRef.current.values()) {
        try {
          task.cancel();
        } catch {
          // noop
        }
      }
      renderingTasksRef.current.clear();
      renderedPagesRef.current.clear();
      canvasMapRef.current.clear();
      if (loadedDoc) {
        loadedDoc.destroy().catch(() => {});
      }
      setPdfDoc(null);
      setNumPages(0);
    };
  }, [book?.pdf_url]);

  // Determine initial page (?page=N > saved localStorage progress > 1)
  const initialPage = useMemo(() => {
    if (numPages <= 0) return 1;
    const qp = Number(searchParams.get('page'));
    if (Number.isFinite(qp) && qp >= 1 && qp <= numPages) {
      return Math.floor(qp);
    }
    const saved = getReadingProgress(slug);
    if (saved && saved.page > 1 && saved.page <= numPages) {
      return saved.page;
    }
    return 1;
  }, [numPages, searchParams, slug]);

  // Lazy renderer: renders only pages near currentPage and frees distant canvases
  const renderWindow = useCallback(
    async (centerPage: number) => {
      if (!pdfDoc || numPages <= 0) return;

      const start = Math.max(1, centerPage - RENDER_BUFFER);
      const end = Math.min(numPages, centerPage + RENDER_BUFFER);

      // Evict far-away canvases to keep memory flat on large books
      for (const pageNum of Array.from(renderedPagesRef.current)) {
        if (Math.abs(pageNum - centerPage) > EVICT_DISTANCE) {
          const task = renderingTasksRef.current.get(pageNum);
          if (task) {
            try {
              task.cancel();
            } catch {
              // noop
            }
            renderingTasksRef.current.delete(pageNum);
          }
          const canvas = canvasMapRef.current.get(pageNum);
          if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
          }
          renderedPagesRef.current.delete(pageNum);
        }
      }

      // Build priority order: centerPage first, then neighbors outward
      const queue: number[] = [];
      for (let p = start; p <= end; p++) queue.push(p);
      queue.sort((a, b) => Math.abs(a - centerPage) - Math.abs(b - centerPage));

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetCssWidth = isMobile
        ? Math.min(window.innerWidth - 32, 480)
        : Math.min(Math.floor((window.innerWidth - 96) / 2), 540);

      for (const pageNum of queue) {
        if (renderedPagesRef.current.has(pageNum) || renderingTasksRef.current.has(pageNum)) {
          continue;
        }
        const canvas = canvasMapRef.current.get(pageNum);
        if (!canvas) continue;

        try {
          const page = await pdfDoc.getPage(pageNum);
          const baseViewport = page.getViewport({ scale: 1 });
          const renderScale = (targetCssWidth / baseViewport.width) * dpr;
          const viewport = page.getViewport({ scale: renderScale });

          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = '100%';
          canvas.style.height = '100%';

          const context = canvas.getContext('2d', { alpha: false });
          if (!context) continue;

          const task = page.render({ canvasContext: context, viewport });
          renderingTasksRef.current.set(pageNum, task);
          await task.promise;
          renderingTasksRef.current.delete(pageNum);
          renderedPagesRef.current.add(pageNum);
        } catch (err: unknown) {
          renderingTasksRef.current.delete(pageNum);
          // Ignore cancellations triggered by fast page flipping
          if (
            err &&
            typeof err === 'object' &&
            'name' in err &&
            (err as { name: string }).name === 'RenderingCancelledException'
          ) {
            continue;
          }
        }
      }
    },
    [pdfDoc, numPages, isMobile],
  );

  // Initialize PageFlip imperatively (React 19 + StrictMode safe)
  useEffect(() => {
    const container = bookContainerRef.current;
    if (!container || !pdfDoc || numPages <= 0) return;

    // Reset DOM cleanly before initializing PageFlip
    container.innerHTML = '';
    canvasMapRef.current.clear();
    renderedPagesRef.current.clear();

    const pageNodes: HTMLElement[] = [];
    for (let p = 1; p <= numPages; p++) {
      const pageEl = document.createElement('div');
      pageEl.className =
        'reader-canvas-page relative flex h-full w-full items-center justify-center overflow-hidden';
      pageEl.setAttribute('data-density', p === 1 || p === numPages ? 'hard' : 'soft');
      pageEl.setAttribute('data-page-number', String(p));

      const canvas = document.createElement('canvas');
      canvas.className = 'block h-full w-full object-contain';
      canvas.setAttribute('aria-label', `Page ${p} of ${numPages}`);
      pageEl.appendChild(canvas);
      canvasMapRef.current.set(p, canvas);

      const pageBadge = document.createElement('span');
      pageBadge.className =
        'pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[10px] font-medium text-[#7b6c5a]/70';
      pageBadge.textContent = String(p);
      pageEl.appendChild(pageBadge);

      container.appendChild(pageEl);
      pageNodes.push(pageEl);
    }

    const availableHeight = Math.max(360, window.innerHeight - 170);
    const availableWidth = isMobile
      ? Math.max(260, window.innerWidth - 28)
      : Math.max(320, Math.floor((window.innerWidth - 110) / 2));

    let pageWidth = availableWidth;
    let pageHeight = Math.round(pageWidth * pageRatio);
    if (pageHeight > availableHeight) {
      pageHeight = availableHeight;
      pageWidth = Math.round(pageHeight / pageRatio);
    }
    pageWidth = Math.max(240, Math.min(pageWidth, 560));
    pageHeight = Math.max(320, Math.min(pageHeight, 780));

    const flipBook = new PageFlip(container, {
      width: pageWidth,
      height: pageHeight,
      size: 'fixed',
      minWidth: 240,
      maxWidth: 620,
      minHeight: 320,
      maxHeight: 840,
      showCover: true,
      usePortrait: isMobile,
      mobileScrollSupport: false,
      swipeDistance: 24,
      maxShadowOpacity: 0.45,
      flippingTime: 520,
      drawShadow: true,
    });

    flipBook.loadFromHTML(pageNodes);
    pageFlipRef.current = flipBook;

    const startPage = Math.min(Math.max(1, currentPage > 1 ? currentPage : initialPage), numPages);
    setCurrentPage(startPage);
    setJumpInput(String(startPage));

    if (startPage > 1) {
      try {
        flipBook.turnToPage(startPage - 1);
      } catch {
        // Fallback if layout isn't finalized
      }
      if (!searchParams.get('page') && currentPage === 1) {
        setResumedBanner(startPage);
        setTimeout(() => setResumedBanner(null), 3500);
      }
    }

    flipBook.on('flip', (event: { data: number }) => {
      const next = event.data + 1;
      setCurrentPage(next);
      setJumpInput(String(next));
    });

    return () => {
      for (const task of renderingTasksRef.current.values()) {
        try {
          task.cancel();
        } catch {
          // noop
        }
      }
      renderingTasksRef.current.clear();
      try {
        flipBook.destroy();
      } catch {
        // noop
      }
      pageFlipRef.current = null;
    };
    // Intentionally re-init only when document, page count, aspect ratio, or mobile mode changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfDoc, numPages, pageRatio, isMobile]);

  // Trigger lazy render window + persist progress whenever currentPage changes
  useEffect(() => {
    if (!pdfDoc || numPages <= 0) return;
    renderWindow(currentPage);

    if (book) {
      saveReadingProgress({
        slug: book.slug,
        title: book.title,
        author: book.author,
        cover_url: book.cover_url,
        page: currentPage,
        totalPages: numPages,
        updatedAt: new Date().toISOString(),
      });
    }
  }, [pdfDoc, numPages, currentPage, book, renderWindow]);

  const goToPage = useCallback(
    (target: number) => {
      if (!pageFlipRef.current || numPages <= 0) return;
      const clamped = Math.min(numPages, Math.max(1, Math.floor(target)));
      pageFlipRef.current.flip(clamped - 1);
    },
    [numPages],
  );

  const flipPrev = useCallback(() => {
    pageFlipRef.current?.flipPrev();
  }, []);

  const flipNext = useCallback(() => {
    pageFlipRef.current?.flipNext();
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await readerRootRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked by browser policy
    }
  }, []);

  const handleToggleCurrentBookmark = useCallback(() => {
    if (!book) return;
    setPageBookmarks(togglePageBookmark(book.slug, currentPage));
  }, [book, currentPage]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      switch (event.key) {
        case 'ArrowLeft':
          event.preventDefault();
          flipPrev();
          break;
        case 'ArrowRight':
          event.preventDefault();
          flipNext();
          break;
        case 'Home':
          event.preventDefault();
          goToPage(1);
          break;
        case 'End':
          event.preventDefault();
          goToPage(numPages);
          break;
        case '+':
        case '=':
          event.preventDefault();
          setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))));
          break;
        case '-':
          event.preventDefault();
          setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))));
          break;
        case '0':
          setZoom(1);
          break;
        case 'f':
        case 'F':
          event.preventDefault();
          handleToggleFullscreen();
          break;
        case 'b':
        case 'B':
          event.preventDefault();
          handleToggleCurrentBookmark();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flipPrev, flipNext, goToPage, numPages, handleToggleFullscreen, handleToggleCurrentBookmark]);

  const handleJumpSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = Number(jumpInput);
    if (Number.isFinite(parsed)) {
      goToPage(parsed);
    } else {
      setJumpInput(String(currentPage));
    }
  };

  const handleDownload = async () => {
    if (!book || !book.allow_download || downloading) return;
    setDownloading(true);
    try {
      const res = await requestBookDownload(book.slug);
      const link = document.createElement('a');
      link.href = res.download_url;
      link.download = res.filename;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Ignore transient error in toolbar
    } finally {
      setDownloading(false);
    }
  };

  const isCurrentBookmarked = pageBookmarks.some((b) => b.page === currentPage);
  const progressPct = numPages > 0 ? Math.min(100, Math.round((currentPage / numPages) * 100)) : 0;

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4">
        <ErrorState title="Could not open book" message={loadError} />
        <Link
          to="/browse"
          className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to catalog
        </Link>
      </div>
    );
  }

  return (
    <div
      ref={readerRootRef}
      className="flex h-screen flex-col overflow-hidden bg-[#ede5d8] text-[var(--ink)] transition-colors dark:bg-[#100d0b]"
    >
      {/* Top reader toolbar */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-elevated)]/95 px-3 backdrop-blur-md sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to={book ? `/books/${book.slug}` : '/browse'}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]"
            aria-label="Back to book details"
            title="Back to book details"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate font-serif-read text-sm font-semibold text-[var(--ink)] sm:text-base">
              {book?.title || 'Loading…'}
            </h1>
            {book && (
              <p className="hidden truncate text-[11px] text-[var(--ink-faint)] sm:block">
                {book.author}
              </p>
            )}
          </div>
        </div>

        {/* Right controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleCurrentBookmark}
            aria-pressed={isCurrentBookmarked}
            title="Bookmark this page (B)"
            aria-label={isCurrentBookmarked ? 'Remove page bookmark' : 'Bookmark this page'}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
              isCurrentBookmarked
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${isCurrentBookmarked ? 'fill-current' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            title="Saved page bookmarks"
            aria-label="Toggle saved bookmarks list"
            className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--border)] px-2.5 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]"
          >
            <List className="h-4 w-4" />
            <span className="hidden sm:inline">{pageBookmarks.length}</span>
          </button>

          {book?.allow_download && (
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              title="Download PDF"
              aria-label="Download PDF"
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)] disabled:opacity-40 sm:inline-flex"
            >
              <Download className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Light reading backdrop' : 'Dark reading backdrop'}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main reader stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto p-3 sm:p-6">
        {(loadingBook || loadingPdf) && (
          <div className="flex flex-col items-center gap-3 text-center" role="status">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
            <p className="text-sm text-[var(--ink-muted)]">
              {loadingBook ? 'Fetching edition…' : 'Opening pages…'}
            </p>
          </div>
        )}

        {resumedBanner !== null && (
          <div
            role="status"
            className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full bg-[var(--ink)] px-4 py-1.5 text-xs font-medium text-[var(--bg)] shadow-lg"
          >
            Resumed from page {resumedBanner}
          </div>
        )}

        {/* Side arrow buttons on desktop */}
        {!loadingPdf && numPages > 0 && (
          <>
            <button
              type="button"
              onClick={flipPrev}
              disabled={currentPage <= 1}
              aria-label="Previous page"
              className="absolute left-3 top-1/2 z-20 hidden -translate-y-1/2 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)]/90 p-3 text-[var(--ink)] shadow-md backdrop-blur-sm transition hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-30 md:inline-flex"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={flipNext}
              disabled={currentPage >= numPages}
              aria-label="Next page"
              className="absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)]/90 p-3 text-[var(--ink)] shadow-md backdrop-blur-sm transition hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-30 md:inline-flex"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}

        <div
          className="origin-center transition-transform duration-200 ease-out"
          style={{
            transform: `scale(${zoom})`,
            display: loadingBook || loadingPdf ? 'none' : 'flex',
          }}
        >
          <div ref={bookContainerRef} className="shadow-2xl" />
        </div>

        {/* Saved page bookmarks drawer */}
        {drawerOpen && (
          <aside
            aria-label="Bookmarked pages"
            className="absolute bottom-0 right-0 top-0 z-30 flex w-72 max-w-[85vw] flex-col border-l border-[var(--border)] bg-[var(--bg-elevated)] shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
              <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
                Saved Pages
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close bookmarks drawer"
                className="rounded-full p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              {pageBookmarks.length === 0 ? (
                <p className="px-2 py-6 text-center text-xs text-[var(--ink-muted)]">
                  No bookmarked pages yet. Click the bookmark icon or press <kbd>B</kbd>.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {pageBookmarks.map((bm) => (
                    <li
                      key={bm.page}
                      className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          goToPage(bm.page);
                          setDrawerOpen(false);
                        }}
                        className="flex-1 text-left text-sm font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                      >
                        Page {bm.page}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!book) return;
                          setPageBookmarks(removePageBookmark(book.slug, bm.page));
                        }}
                        aria-label={`Remove bookmark on page ${bm.page}`}
                        className="rounded p-1 text-[var(--ink-faint)] hover:text-[var(--accent)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="border-t border-[var(--border)] p-3 text-[11px] text-[var(--ink-faint)]">
              Shortcuts: ←/→ flip · Home/End · +/- zoom · F fullscreen · B bookmark
            </div>
          </aside>
        )}
      </div>

      {/* Bottom control bar */}
      <footer className="z-30 shrink-0 border-t border-[var(--border)] bg-[var(--bg-elevated)]/95 backdrop-blur-md">
        {/* Progress bar */}
        <div className="h-0.5 w-full bg-[var(--bg-subtle)]">
          <div
            className="h-full bg-[var(--accent)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-6">
          {/* Prev/Next + Page Jump */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={flipPrev}
              disabled={currentPage <= 1 || numPages === 0}
              aria-label="Previous page"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink)] hover:bg-[var(--bg-subtle)] disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <form onSubmit={handleJumpSubmit} className="flex items-center gap-1.5 text-xs">
              <label htmlFor="page-jump-input" className="sr-only">
                Jump to page
              </label>
              <input
                id="page-jump-input"
                type="number"
                min={1}
                max={numPages || 1}
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
                onBlur={handleJumpSubmit}
                className="w-14 rounded-md border border-[var(--border-strong)] bg-[var(--bg)] px-2 py-1 text-center text-xs font-medium text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
              <span className="text-[var(--ink-muted)]">/ {numPages || '—'}</span>
            </form>

            <button
              type="button"
              onClick={flipNext}
              disabled={currentPage >= numPages || numPages === 0}
              aria-label="Next page"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink)] hover:bg-[var(--bg-subtle)] disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <span className="hidden text-xs text-[var(--ink-faint)] sm:inline">
            {isMobile ? 'Swipe to turn pages' : 'Click corners, drag, or use arrow keys'} ·{' '}
            {progressPct}%
          </span>

          {/* Zoom controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
              aria-label="Zoom out"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              title="Reset zoom (0)"
              className="min-w-[3.1rem] rounded-md px-1.5 py-1 text-center text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
              aria-label="Zoom in"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
