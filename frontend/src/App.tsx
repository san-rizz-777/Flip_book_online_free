import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './components/AdminLayout';
import { Layout } from './components/Layout';
import { AdminBookFormPage } from './pages/admin/AdminBookFormPage';
import { AdminBooksPage } from './pages/admin/AdminBooksPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminTaxonomyPage } from './pages/admin/AdminTaxonomyPage';
import { BookDetailPage } from './pages/BookDetailPage';
import { BookmarksPage } from './pages/BookmarksPage';
import { BrowsePage } from './pages/BrowsePage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ReaderPage } from './pages/ReaderPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Full-screen flip reader */}
        <Route path="/read/:slug" element={<ReaderPage />} />

        {/* Admin auth & protected routes */}
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="books" element={<AdminBooksPage />} />
          <Route path="books/new" element={<AdminBookFormPage />} />
          <Route path="books/:id/edit" element={<AdminBookFormPage />} />
          <Route path="taxonomy" element={<AdminTaxonomyPage />} />
        </Route>

        {/* Visitor reading room */}
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="browse" element={<BrowsePage />} />
          <Route path="books/:slug" element={<BookDetailPage />} />
          <Route path="bookmarks" element={<BookmarksPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
