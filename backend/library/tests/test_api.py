"""Tests for public catalog APIs, filtering, sorting, view/download counters, and home payload."""

from __future__ import annotations

from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from library.models import Book, Category, Tag


class PublicApiTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.client = APIClient()

        self.cat_lit = Category.objects.create(name="Literature", display_order=1)
        self.cat_sci = Category.objects.create(name="Science", display_order=2)
        self.tag_classic = Tag.objects.create(name="classic")
        self.tag_space = Tag.objects.create(name="space")

        self.book_a = Book.objects.create(
            title="Alpha Chronicles",
            author="Jane Austen",
            description="A timeless tale.",
            category=self.cat_lit,
            pdf_path="pdfs/a.pdf",
            pdf_url="https://example.supabase.co/storage/v1/object/public/books/pdfs/a.pdf",
            cover_path="covers/a.webp",
            cover_url="https://example.supabase.co/storage/v1/object/public/books/covers/a.webp",
            page_count=120,
            is_featured=True,
            is_published=True,
            published_at=timezone.now(),
            allow_download=True,
            views_count=10,
        )
        self.book_a.tags.add(self.tag_classic)

        self.book_b = Book.objects.create(
            title="Orbital Notes",
            author="Carl Sagan",
            description="Essays on cosmos.",
            category=self.cat_sci,
            pdf_path="pdfs/b.pdf",
            pdf_url="https://example.supabase.co/storage/v1/object/public/books/pdfs/b.pdf",
            cover_path="covers/b.webp",
            cover_url="https://example.supabase.co/storage/v1/object/public/books/covers/b.webp",
            page_count=80,
            is_featured=False,
            is_published=True,
            published_at=timezone.now(),
            allow_download=False,
            views_count=50,
        )
        self.book_b.tags.add(self.tag_space)

        self.draft = Book.objects.create(
            title="Secret Draft",
            author="Hidden Author",
            category=self.cat_lit,
            pdf_path="pdfs/d.pdf",
            pdf_url="https://example.supabase.co/storage/v1/object/public/books/pdfs/d.pdf",
            page_count=5,
            is_published=False,
        )

    def test_health_endpoint(self) -> None:
        resp = self.client.get(reverse("health"))
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["status"], "ok")

    def test_home_returns_only_published_books(self) -> None:
        resp = self.client.get(reverse("home"))
        self.assertEqual(resp.status_code, 200)
        featured_titles = [b["title"] for b in resp.data["featured"]]
        recent_titles = [b["title"] for b in resp.data["recent"]]
        self.assertEqual(featured_titles, ["Alpha Chronicles"])
        self.assertIn("Orbital Notes", recent_titles)
        self.assertNotIn("Secret Draft", recent_titles)
        self.assertEqual(len(resp.data["categories"]), 2)

    def test_search_by_title_author_and_tag(self) -> None:
        # By title
        r1 = self.client.get(reverse("public-book-list"), {"q": "Orbital"})
        self.assertEqual(r1.status_code, 200)
        self.assertEqual([b["slug"] for b in r1.data["results"]], [self.book_b.slug])

        # By author
        r2 = self.client.get(reverse("public-book-list"), {"q": "Austen"})
        self.assertEqual([b["slug"] for b in r2.data["results"]], [self.book_a.slug])

        # By tag name
        r3 = self.client.get(reverse("public-book-list"), {"q": "space"})
        self.assertEqual([b["slug"] for b in r3.data["results"]], [self.book_b.slug])

    def test_filter_and_sort(self) -> None:
        r_cat = self.client.get(reverse("public-book-list"), {"category": self.cat_sci.slug})
        self.assertEqual(r_cat.data["count"], 1)
        self.assertEqual(r_cat.data["results"][0]["title"], "Orbital Notes")

        r_sort = self.client.get(reverse("public-book-list"), {"ordering": "-views_count"})
        self.assertEqual(r_sort.data["results"][0]["title"], "Orbital Notes")

        r_pages = self.client.get(reverse("public-book-list"), {"ordering": "page_count"})
        self.assertEqual(r_pages.data["results"][0]["title"], "Orbital Notes")

    def test_unpublished_book_detail_returns_404(self) -> None:
        resp = self.client.get(reverse("public-book-detail", args=[self.draft.slug]))
        self.assertEqual(resp.status_code, 404)

    def test_view_counter_increments_atomically(self) -> None:
        url = reverse("book-view-event", args=[self.book_a.slug])
        resp = self.client.post(url)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["views_count"], 11)
        self.book_a.refresh_from_db()
        self.assertEqual(self.book_a.views_count, 11)

    def test_download_event_honors_allow_download_flag(self) -> None:
        allowed_resp = self.client.post(reverse("book-download-event", args=[self.book_a.slug]))
        self.assertEqual(allowed_resp.status_code, 200)
        self.assertEqual(allowed_resp.data["downloads_count"], 1)
        self.assertEqual(allowed_resp.data["filename"], "alpha-chronicles.pdf")

        blocked_resp = self.client.post(reverse("book-download-event", args=[self.book_b.slug]))
        self.assertEqual(blocked_resp.status_code, 403)
        self.book_b.refresh_from_db()
        self.assertEqual(self.book_b.downloads_count, 0)

    def test_public_categories_and_tags_counts_exclude_drafts(self) -> None:
        cats = self.client.get(reverse("public-category-list"))
        self.assertEqual(cats.status_code, 200)
        lit = next(c for c in cats.data if c["slug"] == self.cat_lit.slug)
        self.assertEqual(lit["book_count"], 1)  # draft excluded
