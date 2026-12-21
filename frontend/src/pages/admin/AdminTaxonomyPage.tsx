import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  createAdminCategory,
  createAdminTag,
  deleteAdminCategory,
  deleteAdminTag,
  fetchAdminCategories,
  fetchAdminTags,
} from '../../api/library';
import { ErrorState } from '../../components/States';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import type { Category, Tag } from '../../types/library';

export function AdminTaxonomyPage() {
  useDocumentTitle('Categories & Tags');
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catOrder, setCatOrder] = useState('0');
  const [tagName, setTagName] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [cats, tagList] = await Promise.all([fetchAdminCategories(), fetchAdminTags()]);
      setCategories(cats);
      setTags(tagList);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load categories and tags.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddCategory = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!catName.trim()) return;
    setFeedback(null);
    try {
      const created = await createAdminCategory({
        name: catName.trim(),
        description: catDesc.trim(),
        display_order: Number(catOrder) || 0,
      });
      setCategories((prev) =>
        [...prev, created].sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name)),
      );
      setCatName('');
      setCatDesc('');
      setCatOrder('0');
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : 'Could not create category.');
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    setFeedback(null);
    try {
      await deleteAdminCategory(cat.id);
      setCategories((prev) => prev.filter((item) => item.id !== cat.id));
    } catch (err: unknown) {
      // Cleanly surfaces the 409 Conflict explanation when books still belong to the category
      setFeedback(err instanceof Error ? err.message : 'Could not delete category.');
    }
  };

  const handleAddTag = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!tagName.trim()) return;
    setFeedback(null);
    try {
      const created = await createAdminTag({ name: tagName.trim() });
      setTags((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setTagName('');
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : 'Could not create tag.');
    }
  };

  const handleDeleteTag = async (tag: Tag) => {
    if (!window.confirm(`Delete tag "#${tag.name}"?`)) return;
    setFeedback(null);
    try {
      await deleteAdminTag(tag.id);
      setTags((prev) => prev.filter((item) => item.id !== tag.id));
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : 'Could not delete tag.');
    }
  };

  if (loading) {
    return (
      <div className="grid gap-6 lg:grid-cols-2" role="status" aria-label="Loading taxonomy">
        <div className="skeleton h-80 rounded-2xl" />
        <div className="skeleton h-80 rounded-2xl" />
      </div>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadAll} />;
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent)]">
          Organization
        </p>
        <h1 className="mt-1 font-display text-4xl font-semibold text-[var(--ink)]">
          Categories &amp; Tags
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Categories organize the shelves on the Home page. Non-empty categories are protected from
          accidental deletion.
        </p>
      </div>

      {feedback && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent)]"
        >
          {feedback}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Categories */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
          <h2 className="mb-4 font-display text-2xl font-semibold text-[var(--ink)]">
            Categories ({categories.length})
          </h2>

          <form onSubmit={handleAddCategory} className="mb-6 space-y-3 rounded-xl bg-[var(--bg)] p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Category name"
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--ink)] sm:col-span-2 focus:border-[var(--accent)] focus:outline-none"
              />
              <input
                type="number"
                min={0}
                value={catOrder}
                onChange={(e) => setCatOrder(e.target.value)}
                placeholder="Order"
                aria-label="Display order"
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Short description (optional)"
                className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </div>
          </form>

          {categories.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--ink-muted)]">No categories yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {categories.map((cat) => (
                <li key={cat.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--ink)]">
                      {cat.name}{' '}
                      <span className="ml-1 text-xs font-normal text-[var(--ink-faint)]">
                        ({cat.book_count} book{cat.book_count === 1 ? '' : 's'})
                      </span>
                    </p>
                    {cat.description && (
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{cat.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat)}
                    aria-label={`Delete category ${cat.name}`}
                    className="rounded-lg p-1.5 text-[var(--ink-faint)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Tags */}
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6">
          <h2 className="mb-4 font-display text-2xl font-semibold text-[var(--ink)]">
            Tags ({tags.length})
          </h2>

          <form onSubmit={handleAddTag} className="mb-6 flex gap-2 rounded-xl bg-[var(--bg)] p-4">
            <input
              type="text"
              required
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              placeholder="New tag name (e.g. typography)"
              className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--sage)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add
            </button>
          </form>

          {tags.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--ink-muted)]">No tags yet.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <span
                  key={tag.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg)] pl-3 pr-1.5 py-1 text-xs"
                >
                  <span className="font-medium text-[var(--ink)]">#{tag.name}</span>
                  <span className="text-[var(--ink-faint)]">{tag.book_count}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteTag(tag)}
                    aria-label={`Delete tag ${tag.name}`}
                    className="rounded-full p-1 text-[var(--ink-faint)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
