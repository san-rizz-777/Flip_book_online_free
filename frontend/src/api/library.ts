import type {
  AdminBook,
  AdminUser,
  BookCard,
  BookDetail,
  Category,
  DashboardPayload,
  HomePayload,
  PaginatedResponse,
  Tag,
} from '../types/library';
import { apiRequest, apiUploadWithProgress } from './client';

export interface BookQueryParams {
  q?: string;
  category?: string;
  tag?: string;
  featured?: boolean;
  ordering?: string;
  page?: number;
  page_size?: number;
}

/* ---------- Public Visitor API ---------- */

export function fetchHome(signal?: AbortSignal) {
  return apiRequest<HomePayload>('/home/', { signal });
}

export function fetchBooks(params: BookQueryParams = {}, signal?: AbortSignal) {
  return apiRequest<PaginatedResponse<BookCard>>('/books/', {
    params: {
      q: params.q,
      category: params.category,
      tag: params.tag,
      featured: params.featured ? 'true' : undefined,
      ordering: params.ordering,
      page: params.page,
      page_size: params.page_size,
    },
    signal,
  });
}

export function fetchBookDetail(slug: string, signal?: AbortSignal) {
  return apiRequest<BookDetail>(`/books/${encodeURIComponent(slug)}/`, { signal });
}

export function recordBookView(slug: string) {
  return apiRequest<{ views_count: number }>(`/books/${encodeURIComponent(slug)}/view/`, {
    method: 'POST',
    needsCsrf: false,
  });
}

export function requestBookDownload(slug: string) {
  return apiRequest<{ download_url: string; filename: string; downloads_count: number }>(
    `/books/${encodeURIComponent(slug)}/download/`,
    {
      method: 'POST',
      needsCsrf: false,
    },
  );
}

export function fetchCategories(signal?: AbortSignal) {
  return apiRequest<Category[]>('/categories/', { signal });
}

export function fetchTags(signal?: AbortSignal) {
  return apiRequest<Tag[]>('/tags/', { signal });
}

/* ---------- Admin Auth API ---------- */

export function loginAdmin(username: string, password: string) {
  return apiRequest<{ user: AdminUser }>('/auth/login/', {
    method: 'POST',
    body: { username, password },
  });
}

export function logoutAdmin() {
  return apiRequest<{ detail: string }>('/auth/logout/', { method: 'POST' });
}

export function fetchCurrentAdmin(signal?: AbortSignal) {
  return apiRequest<{ user: AdminUser }>('/auth/me/', { signal });
}

/* ---------- Admin Management API ---------- */

export function fetchAdminDashboard(signal?: AbortSignal) {
  return apiRequest<DashboardPayload>('/admin/dashboard/', { signal });
}

export interface AdminBookQueryParams {
  q?: string;
  category?: string;
  is_published?: string;
  is_featured?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

export function fetchAdminBooks(params: AdminBookQueryParams = {}, signal?: AbortSignal) {
  return apiRequest<PaginatedResponse<AdminBook>>('/admin/books/', {
    params: {
      q: params.q,
      category: params.category,
      is_published: params.is_published,
      is_featured: params.is_featured,
      ordering: params.ordering,
      page: params.page,
      page_size: params.page_size,
    },
    signal,
  });
}

export function fetchAdminBook(id: number, signal?: AbortSignal) {
  return apiRequest<AdminBook>(`/admin/books/${id}/`, { signal });
}

export function createAdminBook(formData: FormData, onProgress?: (percent: number) => void) {
  return apiUploadWithProgress<AdminBook>('/admin/books/', 'POST', formData, onProgress);
}

export function updateAdminBook(
  id: number,
  formData: FormData,
  onProgress?: (percent: number) => void,
) {
  return apiUploadWithProgress<AdminBook>(`/admin/books/${id}/`, 'PATCH', formData, onProgress);
}

export function patchAdminBookJson(id: number, payload: Record<string, unknown>) {
  return apiRequest<AdminBook>(`/admin/books/${id}/`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteAdminBook(id: number) {
  return apiRequest<void>(`/admin/books/${id}/`, { method: 'DELETE' });
}

export function publishAdminBook(id: number) {
  return apiRequest<AdminBook>(`/admin/books/${id}/publish/`, { method: 'POST' });
}

export function unpublishAdminBook(id: number) {
  return apiRequest<AdminBook>(`/admin/books/${id}/unpublish/`, { method: 'POST' });
}

export function regenerateBookCover(id: number) {
  return apiRequest<AdminBook>(`/admin/books/${id}/regenerate-cover/`, { method: 'POST' });
}

/* Categories */
export function fetchAdminCategories(signal?: AbortSignal) {
  return apiRequest<Category[]>('/admin/categories/', { signal });
}

export function createAdminCategory(payload: {
  name: string;
  description?: string;
  display_order?: number;
}) {
  return apiRequest<Category>('/admin/categories/', { method: 'POST', body: payload });
}

export function updateAdminCategory(
  id: number,
  payload: Partial<{ name: string; description: string; display_order: number }>,
) {
  return apiRequest<Category>(`/admin/categories/${id}/`, { method: 'PATCH', body: payload });
}

export function deleteAdminCategory(id: number) {
  return apiRequest<void>(`/admin/categories/${id}/`, { method: 'DELETE' });
}

/* Tags */
export function fetchAdminTags(signal?: AbortSignal) {
  return apiRequest<Tag[]>('/admin/tags/', { signal });
}

export function createAdminTag(payload: { name: string }) {
  return apiRequest<Tag>('/admin/tags/', { method: 'POST', body: payload });
}

export function updateAdminTag(id: number, payload: { name: string }) {
  return apiRequest<Tag>(`/admin/tags/${id}/`, { method: 'PATCH', body: payload });
}

export function deleteAdminTag(id: number) {
  return apiRequest<void>(`/admin/tags/${id}/`, { method: 'DELETE' });
}
