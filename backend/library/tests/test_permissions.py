"""Tests for admin authentication, server-side permissions, throttling, and category 409."""

from __future__ import annotations

from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from library.models import Book, Category
from library.throttles import LoginRateThrottle

User = get_user_model()


class PermissionsAndAuthTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.client = APIClient()
        self.admin = User.objects.create_user(
            username="adminuser",
            email="admin@example.com",
            password="StrongAdminPassword!123",
            is_staff=True,
        )
        self.regular = User.objects.create_user(
            username="visitoruser",
            email="visitor@example.com",
            password="VisitorPassword!123",
            is_staff=False,
        )
        self.category = Category.objects.create(name="History")

    def test_unauthenticated_cannot_access_admin_endpoints(self) -> None:
        endpoints = [
            reverse("admin-dashboard"),
            reverse("admin-book-list"),
            reverse("admin-category-list"),
            reverse("admin-tag-list"),
            reverse("auth-me"),
        ]
        for url in endpoints:
            resp = self.client.get(url)
            self.assertIn(resp.status_code, (401, 403), f"Expected denied for {url}, got {resp.status_code}")

    def test_non_staff_user_cannot_login_or_access_admin(self) -> None:
        login_resp = self.client.post(
            reverse("auth-login"),
            {"username": "visitoruser", "password": "VisitorPassword!123"},
            format="json",
        )
        self.assertEqual(login_resp.status_code, 403)

        self.client.force_authenticate(user=self.regular)
        dash_resp = self.client.get(reverse("admin-dashboard"))
        self.assertEqual(dash_resp.status_code, 403)

    def test_admin_login_me_and_logout_flow(self) -> None:
        resp = self.client.post(
            reverse("auth-login"),
            {"username": "adminuser", "password": "StrongAdminPassword!123"},
            format="json",
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data["user"]["username"], "adminuser")

        me_resp = self.client.get(reverse("auth-me"))
        self.assertEqual(me_resp.status_code, 200)
        self.assertTrue(me_resp.data["user"]["is_staff"])

        logout_resp = self.client.post(reverse("auth-logout"))
        self.assertEqual(logout_resp.status_code, 200)

        after_resp = self.client.get(reverse("auth-me"))
        self.assertIn(after_resp.status_code, (401, 403))

    def test_wrong_password_returns_401(self) -> None:
        resp = self.client.post(
            reverse("auth-login"),
            {"username": "adminuser", "password": "WrongPassword!"},
            format="json",
        )
        self.assertEqual(resp.status_code, 401)

    def test_login_is_rate_limited(self) -> None:
        cache.clear()
        url = reverse("auth-login")
        payload = {"username": "adminuser", "password": "bad"}
        with patch.object(LoginRateThrottle, "get_rate", return_value="2/minute"):
            r1 = self.client.post(url, payload, format="json")
            r2 = self.client.post(url, payload, format="json")
            r3 = self.client.post(url, payload, format="json")
        self.assertEqual(r1.status_code, 401)
        self.assertEqual(r2.status_code, 401)
        self.assertEqual(r3.status_code, 429)

    def test_deleting_non_empty_category_returns_409_conflict(self) -> None:
        self.client.force_authenticate(user=self.admin)
        Book.objects.create(
            title="Keeping Category Busy",
            author="Author",
            category=self.category,
            pdf_path="pdfs/busy.pdf",
            pdf_url="https://example.supabase.co/storage/v1/object/public/books/pdfs/busy.pdf",
            page_count=10,
        )
        url = reverse("admin-category-detail", args=[self.category.pk])
        resp = self.client.delete(url)
        self.assertEqual(resp.status_code, 409)
        self.assertIn("still belong to it", resp.data["detail"])
        self.assertTrue(Category.objects.filter(pk=self.category.pk).exists())

    def test_deleting_empty_category_succeeds(self) -> None:
        self.client.force_authenticate(user=self.admin)
        empty = Category.objects.create(name="Empty Shelf")
        resp = self.client.delete(reverse("admin-category-detail", args=[empty.pk]))
        self.assertEqual(resp.status_code, 204)
        self.assertFalse(Category.objects.filter(pk=empty.pk).exists())

    def test_dashboard_totals_include_drafts(self) -> None:
        self.client.force_authenticate(user=self.admin)
        Book.objects.create(
            title="Pub",
            author="A",
            category=self.category,
            pdf_path="pdfs/1.pdf",
            pdf_url="https://example.com/1.pdf",
            page_count=10,
            is_published=True,
            views_count=15,
            downloads_count=4,
        )
        Book.objects.create(
            title="Draft",
            author="B",
            category=self.category,
            pdf_path="pdfs/2.pdf",
            pdf_url="https://example.com/2.pdf",
            page_count=12,
            is_published=False,
            views_count=2,
            downloads_count=1,
        )
        resp = self.client.get(reverse("admin-dashboard"))
        self.assertEqual(resp.status_code, 200)
        totals = resp.data["totals"]
        self.assertEqual(totals["total_books"], 2)
        self.assertEqual(totals["published_books"], 1)
        self.assertEqual(totals["draft_books"], 1)
        self.assertEqual(totals["total_views"], 17)
        self.assertEqual(totals["total_downloads"], 5)
