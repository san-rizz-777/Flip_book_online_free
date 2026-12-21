"""Django built-in admin registration for convenience and recovery."""

from django.contrib import admin

from .models import Book, Category, Tag


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "display_order", "created_at")
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}
    ordering = ("display_order", "name")


@admin.register(Tag)
class TagAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "created_at")
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Book)
class BookAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "author",
        "category",
        "page_count",
        "is_published",
        "is_featured",
        "allow_download",
        "views_count",
        "downloads_count",
    )
    list_filter = ("is_published", "is_featured", "allow_download", "category")
    search_fields = ("title", "author", "slug", "tags__name")
    prepopulated_fields = {"slug": ("title",)}
    filter_horizontal = ("tags",)
    readonly_fields = ("views_count", "downloads_count", "created_at", "updated_at")
