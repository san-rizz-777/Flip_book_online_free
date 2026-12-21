import { createContext, useContext, useEffect, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  LayoutDashboard,
  Library,
  LogOut,
  Moon,
  Plus,
  Sun,
  Tags,
} from 'lucide-react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { fetchCurrentAdmin, logoutAdmin } from '../api/library';
import { useTheme } from '../hooks/useTheme';
import type { AdminUser } from '../types/library';

interface AdminAuthContextValue {
  user: AdminUser;
  setUser: (user: AdminUser | null) => void;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error('useAdminAuth must be used inside AdminLayout');
  return ctx;
}

export function AdminLayout() {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetchCurrentAdmin(controller.signal)
      .then((res) => {
        setUser(res.user);
        setChecking(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setChecking(false);
        navigate('/admin/login', { replace: true });
      });
    return () => controller.abort();
  }, [navigate]);

  const handleLogout = async () => {
    try {
      await logoutAdmin();
    } catch {
      // Navigate away even if session already expired
    }
    navigate('/admin/login', { replace: true });
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
          <p className="text-sm text-[var(--ink-muted)]">Verifying administrator session…</p>
        </div>
      </div>
    );
  }

  if (!user) return null;

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
        : 'text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]'
    }`;

  return (
    <AdminAuthContext.Provider value={{ user, setUser }}>
      <div className="flex min-h-screen flex-col bg-[var(--bg)]">
        <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg-elevated)]/95 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-4 overflow-x-auto">
              <Link
                to="/admin"
                className="flex shrink-0 items-center gap-2 text-[var(--ink)]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-white">
                  <Library className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="font-display text-xl font-semibold">Admin Desk</span>
              </Link>

              <nav aria-label="Admin navigation" className="flex items-center gap-1">
                <NavLink to="/admin" end className={navClass}>
                  <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Dashboard</span>
                </NavLink>
                <NavLink to="/admin/books" className={navClass}>
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Books</span>
                </NavLink>
                <NavLink to="/admin/taxonomy" className={navClass}>
                  <Tags className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Categories & Tags</span>
                </NavLink>
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Link
                to="/admin/books/new"
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Add Book</span>
              </Link>
              <Link
                to="/"
                className="hidden items-center gap-1 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)] md:inline-flex"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                View site
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                title={`Sign out (${user.username})`}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </AdminAuthContext.Provider>
  );
}
