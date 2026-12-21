export interface Tag {
  id: number;
  name: string;
  slug: string;
  book_count: number;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  display_order: number;
  book_count: number;
  created_at: string;
  updated_at: string;
}

export interface BookCard {
  id: number;
  title: string;
  slug: string;
  author: string;
  category: Category;
  tags: Tag[];
  cover_url: string;
  page_count: number;
  allow_download: boolean;
  is_featured: boolean;
  published_at: string | null;
  views_count: number;
}

export interface BookDetail extends BookCard {
  description: string;
  pdf_url: string;
  pdf_size_bytes: number;
  downloads_count: number;
  created_at: string;
  updated_at: string;
}

export interface CategoryShelf extends Category {
  books: BookCard[];
}

export interface HomePayload {
  featured: BookCard[];
  recent: BookCard[];
  categories: CategoryShelf[];
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  is_staff: boolean;
  is_superuser: boolean;
}

export interface AdminBook {
  id: number;
  title: string;
  slug: string;
  author: string;
  description: string;
  category: Category;
  tags: Tag[];
  pdf_path: string;
  pdf_url: string;
  pdf_size_bytes: number;
  cover_path: string;
  cover_url: string;
  cover_is_custom: boolean;
  page_count: number;
  page_count_is_custom: boolean;
  allow_download: boolean;
  is_featured: boolean;
  is_published: boolean;
  published_at: string | null;
  views_count: number;
  downloads_count: number;
  created_at: string;
  updated_at: string;
}

export interface DashboardPayload {
  totals: {
    total_books: number;
    published_books: number;
    draft_books: number;
    featured_books: number;
    total_categories: number;
    total_tags: number;
    total_views: number;
    total_downloads: number;
  };
  top_books: AdminBook[];
  recent_books: AdminBook[];
}

export interface ReadingProgress {
  slug: string;
  title: string;
  author: string;
  cover_url: string;
  page: number;
  totalPages: number;
  updatedAt: string;
}

export interface BookBookmark {
  slug: string;
  title: string;
  author: string;
  cover_url: string;
  category_name: string;
  page_count: number;
  savedAt: string;
}

export interface PageBookmark {
  page: number;
  label: string;
  createdAt: string;
}
