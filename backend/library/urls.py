"""URL routing for The Reading Room API v1."""

from django.urls import path

from . import views_admin, views_auth, views_public

urlpatterns = [
    # Health
    path("health/", views_public.HealthView.as_view(), name="health"),
    # Public visitor catalog
    path("home/", views_public.HomeView.as_view(), name="home"),
    path("books/", views_public.PublicBookListView.as_view(), name="public-book-list"),
    path("books/<slug:slug>/", views_public.PublicBookDetailView.as_view(), name="public-book-detail"),
    path("books/<slug:slug>/view/", views_public.BookViewEventView.as_view(), name="book-view-event"),
    path(
        "books/<slug:slug>/download/",
        views_public.BookDownloadEventView.as_view(),
        name="book-download-event",
    ),
    path("categories/", views_public.PublicCategoryListView.as_view(), name="public-category-list"),
    path("tags/", views_public.PublicTagListView.as_view(), name="public-tag-list"),
    # Admin authentication
    path("auth/csrf/", views_auth.CsrfTokenView.as_view(), name="auth-csrf"),
    path("auth/login/", views_auth.AdminLoginView.as_view(), name="auth-login"),
    path("auth/logout/", views_auth.AdminLogoutView.as_view(), name="auth-logout"),
    path("auth/me/", views_auth.AdminMeView.as_view(), name="auth-me"),
    # Admin management (IsAuthenticated + IsAdminUser)
    path("admin/dashboard/", views_admin.AdminDashboardView.as_view(), name="admin-dashboard"),
    path("admin/books/", views_admin.AdminBookListCreateView.as_view(), name="admin-book-list"),
    path(
        "admin/books/<int:pk>/",
        views_admin.AdminBookDetailView.as_view(),
        name="admin-book-detail",
    ),
    path(
        "admin/books/<int:pk>/publish/",
        views_admin.AdminBookPublishView.as_view(),
        name="admin-book-publish",
    ),
    path(
        "admin/books/<int:pk>/unpublish/",
        views_admin.AdminBookUnpublishView.as_view(),
        name="admin-book-unpublish",
    ),
    path(
        "admin/books/<int:pk>/regenerate-cover/",
        views_admin.AdminBookRegenerateCoverView.as_view(),
        name="admin-book-regenerate-cover",
    ),
    path(
        "admin/categories/",
        views_admin.AdminCategoryListCreateView.as_view(),
        name="admin-category-list",
    ),
    path(
        "admin/categories/<int:pk>/",
        views_admin.AdminCategoryDetailView.as_view(),
        name="admin-category-detail",
    ),
    path("admin/tags/", views_admin.AdminTagListCreateView.as_view(), name="admin-tag-list"),
    path("admin/tags/<int:pk>/", views_admin.AdminTagDetailView.as_view(), name="admin-tag-detail"),
]
