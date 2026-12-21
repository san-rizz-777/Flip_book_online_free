import { useEffect, useState } from 'react';
import { BookMarked, Compass, Library, Lock, Menu, Moon, Sun, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useTheme } from '../hooks/useTheme';
import { getBookBookmarks } from '../lib/storage';

const SITE_NAME = import.meta.env.VITE_SITE_NAME || 'The Reading Room';

export function Layout() {
  const { isDark, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [bookmarkCount, setBookmarkCount] = useState(() => getBookBookmarks().length);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const sync = () => setBookmarkCount(getBookBookmarks().length);
    window.addEventListener('readingroom:bookmarks-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('readingroom:bookmarks-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
        : 'text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]'
    }`;

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-[var(--ink)] transition-opacity hover:opacity-85"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent)] text-white shadow-sm">
              <Library className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="font-display text-2xl font-semibold tracking-tight">{SITE_NAME}</span>
              <span className="text-[10px] uppercase tracking-[0.18em] text-[var(--ink-faint)]">
                Online Library
              </span>
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            <NavLink to="/" end className={navLinkClass}>
              Home
            </NavLink>
            <NavLink to="/browse" className={navLinkClass}>
              <Compass className="h-4 w-4" aria-hidden="true" />
              Browse
            </NavLink>
            <NavLink to="/bookmarks" className={navLinkClass}>
              <BookMarked className="h-4 w-4" aria-hidden="true" />
              Bookmarks
              {bookmarkCount > 0 && (
                <span className="ml-0.5 rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                  {bookmarkCount}
                </span>
              )}
            </NavLink>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--ink-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light mode' : 'Dark mode'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Link
              to="/admin"
              className="hidden items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)] sm:inline-flex"
              title="Library administration"
            >
              <Lock className="h-3 w-3" aria-hidden="true" />
              Admin
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((open) => !open)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--ink)] md:hidden"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[var(--border)] bg-[var(--bg-elevated)] px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              <NavLink to="/" end className={navLinkClass}>
                Home
              </NavLink>
              <NavLink to="/browse" className={navLinkClass}>
                <Compass className="h-4 w-4" aria-hidden="true" />
                Browse Catalog
              </NavLink>
              <NavLink to="/bookmarks" className={navLinkClass}>
                <BookMarked className="h-4 w-4" aria-hidden="true" />
                Bookmarks {bookmarkCount > 0 ? `(${bookmarkCount})` : ''}
              </NavLink>
              <NavLink to="/admin" className={navLinkClass}>
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Admin
              </NavLink>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1">
        <Outlet />
      </main>

      <footer className="mt-16 border-t border-[var(--border)] bg-[var(--bg-subtle)]/50">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-[var(--ink-muted)] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <p className="font-display text-lg font-semibold text-[var(--ink)]">{SITE_NAME}</p>
            <p className="text-xs text-[var(--ink-faint)]">
              Quiet shelves for curious readers. No account required.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <Link to="/browse" className="transition-colors hover:text-[var(--accent)]">
              Browse all books
            </Link>
            <Link to="/bookmarks" className="transition-colors hover:text-[var(--accent)]">
              Your bookmarks
            </Link>
            <Link to="/admin" className="text-[var(--ink-faint)] transition-colors hover:text-[var(--ink)]">
              Admin
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
