import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ArrowLeft,
  Check,
  FileText,
  ImagePlus,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  createAdminBook,
  fetchAdminBook,
  fetchAdminCategories,
  fetchAdminTags,
  regenerateBookCover,
  updateAdminBook,
} from '../../api/library';
import { ErrorState } from '../../components/States';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { formatFileSize } from '../../lib/format';
import type { AdminBook, Category, Tag } from '../../types/library';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function AdminBookFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const bookId = id ? Number(id) : null;
  const navigate = useNavigate();

  useDocumentTitle(isEdit ? 'Edit Book' : 'Add New Book');

  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [existingBook, setExistingBook] = useState<AdminBook | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [pageCountInput, setPageCountInput] = useState('');
  const [detectedPageCount, setDetectedPageCount] = useState<number | null>(null);
  const [allowDownload, setAllowDownload] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPublished, setIsPublished] = useState(false);

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [clearCustomCover, setClearCustomCover] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inspectingPdf, setInspectingPdf] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);

    const requests: Promise<unknown>[] = [
      fetchAdminCategories(controller.signal),
      fetchAdminTags(controller.signal),
    ];
    if (isEdit && bookId) {
      requests.push(fetchAdminBook(bookId, controller.signal));
    }

    Promise.all(requests)
      .then(([catsRes, tagsRes, bookRes]) => {
        const cats = catsRes as Category[];
        const tagList = tagsRes as Tag[];
        setCategories(cats);
        setTags(tagList);

        if (bookRes) {
          const b = bookRes as AdminBook;
          setExistingBook(b);
          setTitle(b.title);
          setAuthor(b.author);
          setDescription(b.description);
          setCategoryId(String(b.category.id));
          setSelectedTagIds(b.tags.map((t) => t.id));
          setPageCountInput(b.page_count_is_custom ? String(b.page_count) : '');
          setDetectedPageCount(b.page_count);
          setAllowDownload(b.allow_download);
          setIsFeatured(b.is_featured);
          setIsPublished(b.is_published);
        } else if (cats.length > 0) {
          setCategoryId(String(cats[0].id));
        }
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setLoadError(err.message || 'Could not load form data.');
        setLoading(false);
      });

    return () => controller.abort();
  }, [isEdit, bookId]);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    };
  }, [coverPreviewUrl]);

  const inspectLocalPdf = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please select a valid .pdf file.');
      return;
    }
    setError(null);
    setPdfFile(file);
    setInspectingPdf(true);

    if (!title.trim()) {
      const cleaned = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
      if (cleaned) setTitle(cleaned);
    }

    try {
      const buf = await file.arrayBuffer();
      const doc = await pdfjsLib.getDocument({ data: buf }).promise;
      setDetectedPageCount(doc.numPages);

      const page = await doc.getPage(1);
      const vp = page.getViewport({ scale: 1 });
      const scale = Math.min(2, 420 / vp.width);
      const scaledVp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(scaledVp.width);
      canvas.height = Math.floor(scaledVp.height);
      const ctx = canvas.getContext('2d', { alpha: false });
      if (ctx) {
        await page.render({ canvasContext: ctx, viewport: scaledVp }).promise;
        setPdfPreviewUrl(canvas.toDataURL('image/webp', 0.85));
      }
      await doc.destroy();
    } catch {
      // Backend will perform authoritative validation and cover generation
      setPdfPreviewUrl(null);
    } finally {
      setInspectingPdf(false);
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) inspectLocalPdf(file);
  };

  const handleCoverPick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    setCoverFile(file);
    setCoverPreviewUrl(URL.createObjectURL(file));
    setClearCustomCover(false);
  };

  const toggleTag = (tagId: number) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((idVal) => idVal !== tagId) : [...prev, tagId],
    );
  };

  const handleRegenerateCover = async () => {
    if (!bookId || regenerating) return;
    setRegenerating(true);
    setError(null);
    try {
      const updated = await regenerateBookCover(bookId);
      setExistingBook(updated);
      setCoverFile(null);
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
      setCoverPreviewUrl(null);
      setClearCustomCover(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate cover.');
    } finally {
      setRegenerating(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!title.trim() || !author.trim()) {
      setError('Title and author are required.');
      return;
    }
    if (!categoryId) {
      setError('Please select a category.');
      return;
    }
    if (!isEdit && !pdfFile) {
      setError('Please upload a PDF file.');
      return;
    }

    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('author', author.trim());
    formData.append('description', description.trim());
    formData.append('category_id', categoryId);
    for (const tagId of selectedTagIds) {
      formData.append('tag_ids', String(tagId));
    }
    if (selectedTagIds.length === 0) {
      formData.append('tag_ids', '');
    }
    formData.append('allow_download', String(allowDownload));
    formData.append('is_featured', String(isFeatured));
    formData.append('is_published', String(isPublished));

    if (pageCountInput.trim()) {
      formData.append('page_count', pageCountInput.trim());
    }
    if (pdfFile) {
      formData.append('pdf', pdfFile);
    }
    if (coverFile) {
      formData.append('cover', coverFile);
    }
    if (clearCustomCover) {
      formData.append('clear_custom_cover', 'true');
    }

    setSubmitting(true);
    setUploadProgress(5);

    try {
      if (isEdit && bookId) {
        await updateAdminBook(bookId, formData, setUploadProgress);
      } else {
        await createAdminBook(formData, setUploadProgress);
      }
      navigate('/admin/books');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save book.');
      setSubmitting(false);
      setUploadProgress(0);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading editor">
        <div className="skeleton h-10 w-64 rounded" />
        <div className="skeleton h-96 rounded-2xl" />
      </div>
    );
  }

  if (loadError) {
    return <ErrorState message={loadError} />;
  }

  const displayedCover =
    coverPreviewUrl ||
    (clearCustomCover ? pdfPreviewUrl : pdfPreviewUrl || existingBook?.cover_url || null);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link
          to="/admin/books"
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-muted)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to books
        </Link>
        <h1 className="font-display text-4xl font-semibold text-[var(--ink)]">
          {isEdit ? 'Edit Book' : 'Add New Book'}
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Upload a PDF and the server will validate it, count its pages, and generate a cover
          automatically. You can override both below.
        </p>
      </div>

      {categories.length === 0 && (
        <div className="rounded-xl border border-[var(--brass)]/40 bg-[var(--brass-soft)] px-4 py-3 text-sm text-[var(--ink)]">
          Create at least one category in{' '}
          <Link to="/admin/taxonomy" className="font-semibold underline">
            Categories &amp; Tags
          </Link>{' '}
          before uploading books.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent)]"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid gap-8 lg:grid-cols-12">
        {/* Left: metadata */}
        <div className="space-y-5 lg:col-span-8">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6 space-y-4">
            {/* Drag-and-drop PDF zone */}
            <div>
              <span className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]">
                PDF File {isEdit ? '(optional replacement)' : '*'}
              </span>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                onClick={() => pdfInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    pdfInputRef.current?.click();
                  }
                }}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
                  dragActive
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                    : 'border-[var(--border-strong)] bg-[var(--bg)] hover:border-[var(--accent)]'
                }`}
              >
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) inspectLocalPdf(file);
                  }}
                />
                <UploadCloud className="h-8 w-8 text-[var(--accent)]" aria-hidden="true" />
                {pdfFile ? (
                  <div className="mt-2">
                    <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink)]">
                      <FileText className="h-4 w-4 text-[var(--sage)]" aria-hidden="true" />
                      {pdfFile.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      {formatFileSize(pdfFile.size)}
                      {inspectingPdf
                        ? ' · Reading PDF…'
                        : detectedPageCount
                          ? ` · ${detectedPageCount} pages detected`
                          : ''}
                    </p>
                  </div>
                ) : (
                  <>
                    <p className="mt-2 text-sm font-medium text-[var(--ink)]">
                      Drag &amp; drop a PDF here, or click to browse
                    </p>
                    <p className="mt-1 text-xs text-[var(--ink-faint)]">
                      {isEdit && existingBook
                        ? `Current file: ${formatFileSize(existingBook.pdf_size_bytes)} · ${existingBook.page_count} pages`
                        : 'Real PDFs only · Max 50 MB by default'}
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="book-title" className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]">
                  Title *
                </label>
                <input
                  id="book-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="book-author" className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]">
                  Author *
                </label>
                <input
                  id="book-author"
                  type="text"
                  required
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="book-desc" className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]">
                Description
              </label>
              <textarea
                id="book-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="A brief synopsis or editorial note about this edition…"
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="book-category" className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]">
                  Category *
                </label>
                <select
                  id="book-category"
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="book-pages" className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]">
                  Page count override
                </label>
                <input
                  id="book-pages"
                  type="number"
                  min={1}
                  placeholder={detectedPageCount ? `Auto (${detectedPageCount})` : 'Auto-detected'}
                  value={pageCountInput}
                  onChange={(e) => setPageCountInput(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            {/* Tag picker */}
            {tags.length > 0 && (
              <div>
                <span className="mb-2 block text-xs font-medium text-[var(--ink-muted)]">Tags</span>
                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => {
                    const active = selectedTagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTag(tag.id)}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'bg-[var(--sage)] text-white'
                            : 'border border-[var(--border)] bg-[var(--bg)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {active && <Check className="h-3 w-3" aria-hidden="true" />}#{tag.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Toggles */}
          <div className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6 sm:grid-cols-3">
            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                <strong className="block font-medium text-[var(--ink)]">Published</strong>
                <span className="text-xs text-[var(--ink-faint)]">Visible to visitors</span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                <strong className="block font-medium text-[var(--ink)]">Featured</strong>
                <span className="text-xs text-[var(--ink-faint)]">Shown on home hero</span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={allowDownload}
                onChange={(e) => setAllowDownload(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
              />
              <span>
                <strong className="block font-medium text-[var(--ink)]">Allow download</strong>
                <span className="text-xs text-[var(--ink-faint)]">Shows download button</span>
              </span>
            </label>
          </div>
        </div>

        {/* Right: cover preview + upload action */}
        <div className="space-y-5 lg:col-span-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-[var(--ink-faint)]">
                Cover Preview
              </span>
              {coverFile && (
                <button
                  type="button"
                  onClick={() => {
                    setCoverFile(null);
                    if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
                    setCoverPreviewUrl(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline"
                >
                  <X className="h-3 w-3" />
                  Clear override
                </button>
              )}
            </div>

            <div className="book-cover-frame mx-auto aspect-[2/3] w-48 max-w-full bg-[var(--bg-subtle)]">
              {displayedCover ? (
                <img
                  src={displayedCover}
                  alt="Book cover preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center p-4 text-center text-xs text-[var(--ink-faint)]">
                  Auto-generated from page 1 of your PDF
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <input
                ref={coverInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleCoverPick}
              />
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg)] px-4 py-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)]"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                {coverFile || existingBook?.cover_is_custom ? 'Replace custom cover' : 'Override cover image'}
              </button>

              {isEdit && existingBook?.cover_is_custom && (
                <button
                  type="button"
                  onClick={handleRegenerateCover}
                  disabled={regenerating}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border)] px-4 py-2 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                  {regenerating ? 'Regenerating…' : 'Use PDF page 1 instead'}
                </button>
              )}
            </div>
          </div>

          {submitting && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
              <div className="mb-2 flex items-center justify-between text-xs font-medium">
                <span className="text-[var(--ink-muted)]">
                  {uploadProgress < 99 ? 'Uploading & validating…' : 'Processing cover & saving…'}
                </span>
                <span className="text-[var(--accent)]">{uploadProgress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || categories.length === 0}
            className="w-full rounded-full bg-[var(--accent)] px-6 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            {submitting
              ? 'Saving…'
              : isEdit
                ? 'Save changes'
                : 'Upload & create book'}
          </button>
        </div>
      </form>
    </div>
  );
}
