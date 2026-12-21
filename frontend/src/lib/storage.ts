import type { BookBookmark, BookCard, PageBookmark, ReadingProgress } from '../types/library';

const PROGRESS_PREFIX = 'readingroom:progress:';
const BOOK_BOOKMARKS_KEY = 'readingroom:bookmarks';
const PAGE_BOOKMARKS_PREFIX = 'readingroom:page-bookmarks:';
const THEME_KEY = 'readingroom:theme';

function safeGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSet(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

/* ---------- Reading Progress ---------- */

export function getReadingProgress(slug: string): ReadingProgress | null {
  return safeGet<ReadingProgress | null>(`${PROGRESS_PREFIX}${slug}`, null);
}

export function saveReadingProgress(progress: ReadingProgress): void {
  safeSet(`${PROGRESS_PREFIX}${progress.slug}`, progress);
}

export function getAllReadingProgress(): ReadingProgress[] {
  const items: ReadingProgress[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(PROGRESS_PREFIX)) {
        const entry = safeGet<ReadingProgress | null>(key, null);
        if (entry && entry.slug && entry.page > 0) {
          items.push(entry);
        }
      }
    }
  } catch {
    return [];
  }
  return items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function removeReadingProgress(slug: string): void {
  try {
    localStorage.removeItem(`${PROGRESS_PREFIX}${slug}`);
  } catch {
    // noop
  }
}

/* ---------- Book Bookmarks ---------- */

export function getBookBookmarks(): BookBookmark[] {
  return safeGet<BookBookmark[]>(BOOK_BOOKMARKS_KEY, []);
}

export function isBookBookmarked(slug: string): boolean {
  return getBookBookmarks().some((item) => item.slug === slug);
}

export function toggleBookBookmark(book: BookCard): boolean {
  const current = getBookBookmarks();
  const exists = current.some((item) => item.slug === book.slug);
  const next = exists
    ? current.filter((item) => item.slug !== book.slug)
    : [
        {
          slug: book.slug,
          title: book.title,
          author: book.author,
          cover_url: book.cover_url,
          category_name: book.category.name,
          page_count: book.page_count,
          savedAt: new Date().toISOString(),
        },
        ...current,
      ];
  safeSet(BOOK_BOOKMARKS_KEY, next);
  window.dispatchEvent(new CustomEvent('readingroom:bookmarks-changed'));
  return !exists;
}

export function removeBookBookmark(slug: string): void {
  const next = getBookBookmarks().filter((item) => item.slug !== slug);
  safeSet(BOOK_BOOKMARKS_KEY, next);
  window.dispatchEvent(new CustomEvent('readingroom:bookmarks-changed'));
}

/* ---------- Page Bookmarks ---------- */

export function getPageBookmarks(slug: string): PageBookmark[] {
  const items = safeGet<PageBookmark[]>(`${PAGE_BOOKMARKS_PREFIX}${slug}`, []);
  return items.sort((a, b) => a.page - b.page);
}

export function togglePageBookmark(slug: string, page: number, label = ''): PageBookmark[] {
  const current = getPageBookmarks(slug);
  const exists = current.some((item) => item.page === page);
  const next = exists
    ? current.filter((item) => item.page !== page)
    : [...current, { page, label: label || `Page ${page}`, createdAt: new Date().toISOString() }].sort(
        (a, b) => a.page - b.page,
      );
  safeSet(`${PAGE_BOOKMARKS_PREFIX}${slug}`, next);
  window.dispatchEvent(new CustomEvent('readingroom:bookmarks-changed'));
  return next;
}

export function removePageBookmark(slug: string, page: number): PageBookmark[] {
  const next = getPageBookmarks(slug).filter((item) => item.page !== page);
  safeSet(`${PAGE_BOOKMARKS_PREFIX}${slug}`, next);
  window.dispatchEvent(new CustomEvent('readingroom:bookmarks-changed'));
  return next;
}

export interface BookmarkedPagesGroup {
  slug: string;
  pages: PageBookmark[];
}

export function getAllPageBookmarks(): BookmarkedPagesGroup[] {
  const groups: BookmarkedPagesGroup[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(PAGE_BOOKMARKS_PREFIX)) {
        const slug = key.slice(PAGE_BOOKMARKS_PREFIX.length);
        const pages = safeGet<PageBookmark[]>(key, []);
        if (slug && pages.length > 0) {
          groups.push({ slug, pages: pages.sort((a, b) => a.page - b.page) });
        }
      }
    }
  } catch {
    return [];
  }
  return groups;
}

/* ---------- Theme ---------- */

export type ThemePreference = 'light' | 'dark' | 'system';

export function getThemePreference(): ThemePreference {
  try {
    const val = localStorage.getItem(THEME_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
    return 'system';
  } catch {
    return 'system';
  }
}

export function setThemePreference(pref: ThemePreference): void {
  try {
    localStorage.setItem(THEME_KEY, pref);
  } catch {
    // noop
  }
}
