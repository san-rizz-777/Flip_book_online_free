"""Database models for The Reading Room online library."""

from __future__ import annotations

from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


def generate_unique_slug(
    model_cls: type[models.Model],
    value: str,
    instance_pk: int | None = None,
    max_length: int = 100,
    fallback: str = "item",
) -> str:
    """Create a URL-safe unique slug with numeric collision suffixes."""
    base = slugify(value or "") or fallback
    base = base[:max_length].strip("-") or fallback
    candidate = base
    suffix = 2

    while True:
        qs = model_cls.objects.filter(slug=candidate)
        if instance_pk is not None:
            qs = qs.exclude(pk=instance_pk)
        if not qs.exists():
            return candidate
        tail = f"-{suffix}"
        candidate = f"{base[: max_length - len(tail)].rstrip('-')}{tail}"
        suffix += 1


class Category(models.Model):
    """Primary bookshelf category for organizing books."""

    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(max_length=100, unique=True, blank=True)
    description = models.TextField(blank=True)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_order", "name"]
        verbose_name_plural = "categories"

    def save(self, *args, **kwargs) -> None:
        if not self.slug:
            self.slug = generate_unique_slug(
                Category, self.name, instance_pk=self.pk, max_length=100, fallback="category"
            )
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class Tag(models.Model):
    """Flexible descriptive label for search and cross-category filtering."""

    name = models.CharField(max_length=60, unique=True)
    slug = models.SlugField(max_length=80, unique=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def save(self, *args, **kwargs) -> None:
        if not self.slug:
            self.slug = generate_unique_slug(
                Tag, self.name, instance_pk=self.pk, max_length=80, fallback="tag"
            )
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return self.name


class Book(models.Model):
    """A PDF book hosted in Supabase Storage and displayed in the reading room."""

    title = models.CharField(max_length=255)
    slug = models.SlugField(max_length=280, unique=True, blank=True)
    author = models.CharField(max_length=255, db_index=True)
    description = models.TextField(blank=True)

    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="books",
    )
    tags = models.ManyToManyField(Tag, related_name="books", blank=True)

    pdf_path = models.CharField(max_length=500)
    pdf_url = models.URLField(max_length=1000)
    pdf_size_bytes = models.BigIntegerField(default=0)

    cover_path = models.CharField(max_length=500, blank=True)
    cover_url = models.URLField(max_length=1000, blank=True)
    cover_is_custom = models.BooleanField(default=False)

    page_count = models.PositiveIntegerField(default=0)
    page_count_is_custom = models.BooleanField(default=False)

    allow_download = models.BooleanField(default=True)
    is_featured = models.BooleanField(default=False, db_index=True)
    is_published = models.BooleanField(default=False, db_index=True)
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)

    views_count = models.PositiveBigIntegerField(default=0)
    downloads_count = models.PositiveBigIntegerField(default=0)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_books",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-published_at", "-created_at"]
        indexes = [
            models.Index(fields=["is_published", "-published_at"], name="book_pub_date_idx"),
            models.Index(fields=["is_published", "is_featured"], name="book_pub_feat_idx"),
            models.Index(fields=["is_published", "category"], name="book_pub_cat_idx"),
            models.Index(fields=["is_published", "-views_count"], name="book_pub_views_idx"),
        ]

    def save(self, *args, **kwargs) -> None:
        if not self.slug:
            self.slug = generate_unique_slug(
                Book, self.title, instance_pk=self.pk, max_length=280, fallback="book"
            )
        if self.is_published and self.published_at is None:
            self.published_at = timezone.now()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.title} — {self.author}"
