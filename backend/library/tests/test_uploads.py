"""Tests for PDF upload validation, auto cover/page-count extraction, overrides, and cleanup."""

from __future__ import annotations

import shutil
import tempfile
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from library.models import Book, Category, Tag
from library.tests.helpers import make_image_upload, make_pdf_upload

User = get_user_model()


class UploadAndCrudTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.media_dir = tempfile.mkdtemp(prefix="readingroom_test_media_")
        self.settings_override = override_settings(
            USE_LOCAL_STORAGE=True,
            MEDIA_ROOT=self.media_dir,
            LOCAL_MEDIA_PUBLIC_BASE_URL="http://testserver/media/",
            MAX_PDF_UPLOAD_BYTES=5 * 1024 * 1024,
        )
        self.settings_override.enable()
        self.addCleanup(self.settings_override.disable)
        self.addCleanup(lambda: shutil.rmtree(self.media_dir, ignore_errors=True))

        self.admin = User.objects.create_user(
            username="editor",
            password="EditorPassword!123",
            is_staff=True,
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.admin)

        self.category = Category.objects.create(name="Design")
        self.tag_a = Tag.objects.create(name="type")
        self.tag_b = Tag.objects.create(name="grid")

    def test_upload_valid_pdf_auto_extracts_page_count_and_cover(self) -> None:
        resp = self.client.post(
            reverse("admin-book-list"),
            {
                "title": "Grid Systems",
                "author": "Josef Example",
                "description": "Classic guide.",
                "category_id": self.category.pk,
                "tag_ids": [self.tag_a.pk, self.tag_b.pk],
                "is_published": "true",
                "pdf": make_pdf_upload("grid.pdf", num_pages=4),
            },
            format="multipart",
        )
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data["page_count"], 4)
        self.assertFalse(resp.data["page_count_is_custom"])
        self.assertFalse(resp.data["cover_is_custom"])
        self.assertTrue(resp.data["cover_path"].endswith(".webp"))
        self.assertEqual(len(resp.data["tags"]), 2)

        # Confirm both PDF and generated WebP cover actually landed in storage
        self.assertTrue((Path(self.media_dir) / resp.data["pdf_path"]).is_file())
        self.assertTrue((Path(self.media_dir) / resp.data["cover_path"]).is_file())

    def test_upload_allows_custom_cover_and_page_count_override(self) -> None:
        resp = self.client.post(
            reverse("admin-book-list"),
            {
                "title": "Custom Cover Book",
                "author": "Author",
                "category_id": self.category.pk,
                "page_count": "42",
                "pdf": make_pdf_upload("book.pdf", num_pages=2),
                "cover": make_image_upload("cover.png"),
            },
            format="multipart",
        )
        self.assertEqual(resp.status_code, 201, resp.data)
        self.assertEqual(resp.data["page_count"], 42)
        self.assertTrue(resp.data["page_count_is_custom"])
        self.assertTrue(resp.data["cover_is_custom"])

    def test_rejects_fake_pdf_with_pdf_extension(self) -> None:
        fake = SimpleUploadedFile(
            "evil.pdf",
            b"<html>not actually a pdf</html>",
            content_type="application/pdf",
        )
        resp = self.client.post(
            reverse("admin-book-list"),
            {
                "title": "Fake",
                "author": "Attacker",
                "category_id": self.category.pk,
                "pdf": fake,
            },
            format="multipart",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("valid PDF", resp.data["detail"])
        self.assertEqual(Book.objects.count(), 0)

    def test_rejects_non_pdf_extension(self) -> None:
        bad = SimpleUploadedFile("notes.txt", b"%PDF-1.4 fake", content_type="text/plain")
        resp = self.client.post(
            reverse("admin-book-list"),
            {
                "title": "Wrong Ext",
                "author": "User",
                "category_id": self.category.pk,
                "pdf": bad,
            },
            format="multipart",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(Book.objects.count(), 0)

    @override_settings(MAX_PDF_UPLOAD_BYTES=512)
    def test_rejects_oversized_pdf(self) -> None:
        resp = self.client.post(
            reverse("admin-book-list"),
            {
                "title": "Too Large",
                "author": "User",
                "category_id": self.category.pk,
                "pdf": make_pdf_upload("big.pdf", num_pages=2),
            },
            format="multipart",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn("maximum allowed size", resp.data["detail"])

    def test_rejects_invalid_custom_cover_image(self) -> None:
        bad_cover = SimpleUploadedFile("cover.png", b"<svg></svg>", content_type="image/png")
        resp = self.client.post(
            reverse("admin-book-list"),
            {
                "title": "Bad Cover",
                "author": "User",
                "category_id": self.category.pk,
                "pdf": make_pdf_upload("valid.pdf", num_pages=1),
                "cover": bad_cover,
            },
            format="multipart",
        )
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(Book.objects.count(), 0)

    def test_publish_unpublish_regenerate_cover_and_delete_cleanup(self) -> None:
        create = self.client.post(
            reverse("admin-book-list"),
            {
                "title": "Lifecycle Book",
                "author": "Editor",
                "category_id": self.category.pk,
                "pdf": make_pdf_upload("life.pdf", num_pages=3),
                "cover": make_image_upload("custom.png"),
            },
            format="multipart",
        )
        self.assertEqual(create.status_code, 201)
        book_id = create.data["id"]
        self.assertFalse(create.data["is_published"])

        pub = self.client.post(reverse("admin-book-publish", args=[book_id]))
        self.assertEqual(pub.status_code, 200)
        self.assertTrue(pub.data["is_published"])
        self.assertIsNotNone(pub.data["published_at"])

        unpub = self.client.post(reverse("admin-book-unpublish", args=[book_id]))
        self.assertEqual(unpub.status_code, 200)
        self.assertFalse(unpub.data["is_published"])

        old_cover = create.data["cover_path"]
        regen = self.client.post(reverse("admin-book-regenerate-cover", args=[book_id]))
        self.assertEqual(regen.status_code, 200)
        self.assertFalse(regen.data["cover_is_custom"])
        self.assertNotEqual(regen.data["cover_path"], old_cover)
        self.assertFalse((Path(self.media_dir) / old_cover).exists())
        self.assertTrue((Path(self.media_dir) / regen.data["cover_path"]).is_file())

        pdf_path = regen.data["pdf_path"]
        cover_path = regen.data["cover_path"]
        with self.captureOnCommitCallbacks(execute=True):
            deleted = self.client.delete(reverse("admin-book-detail", args=[book_id]))
        self.assertEqual(deleted.status_code, 204)
        self.assertFalse((Path(self.media_dir) / pdf_path).exists())
        self.assertFalse((Path(self.media_dir) / cover_path).exists())
