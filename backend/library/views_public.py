"""Public visitor-facing API endpoints (no authentication required)."""

from __future__ import annotations

from django.db import connection
from django.db.models import Count, F, Prefetch, Q
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Book, Category, Tag
from .serializers import (
    CategorySerializer,
    PublicBookCardSerializer,
    PublicBookDetailSerializer,
    TagSerializer,
)
from .throttles import EventRateThrottle

ALLOWED_ORDERINGS = {
    "-published_at": ("-published_at", "-created_at"),
    "published_at": ("published_at", "created_at"),
    "title": ("title",),
    "-title": ("-title",),
    "-views_count": ("-views_count", "-published_at"),
    "page_count": ("page_count", "title"),
    "-page_count": ("-page_count", "title"),
}


def _published_books_qs():
    return (
        Book.objects.filter(is_published=True)
        .select_related("category")
        .prefetch_related("tags")
    )


class HealthView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = []

    def get(self, request: Request) -> Response:
        try:
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                cursor.fetchone()
            return Response({"status": "ok", "database": "connected"})
        except Exception:
            return Response(
                {"status": "error", "database": "unavailable"},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


class HomeView(APIView):
    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        published_qs = _published_books_qs()

        featured = list(published_qs.filter(is_featured=True).order_by("-published_at", "-created_at")[:8])
        recent = list(published_qs.order_by("-published_at", "-created_at")[:10])

        categories = (
            Category.objects.annotate(
                book_count=Count("books", filter=Q(books__is_published=True), distinct=True)
            )
            .filter(book_count__gt=0)
            .prefetch_related(
                Prefetch(
                    "books",
                    queryset=published_qs.order_by("-published_at", "-created_at"),
                    to_attr="preview_books",
                )
            )
            .order_by("display_order", "name")
        )

        category_shelves = []
        for cat in categories:
            category_shelves.append(
                {
                    **CategorySerializer(cat).data,
                    "books": PublicBookCardSerializer(cat.preview_books[:4], many=True).data,
                }
            )

        return Response(
            {
                "featured": PublicBookCardSerializer(featured, many=True).data,
                "recent": PublicBookCardSerializer(recent, many=True).data,
                "categories": category_shelves,
            }
        )


class PublicBookListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = PublicBookCardSerializer

    def get_queryset(self):
        qs = _published_books_qs()
        params = self.request.query_params

        q = (params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(title__icontains=q)
                | Q(author__icontains=q)
                | Q(tags__name__icontains=q)
            ).distinct()

        category = (params.get("category") or "").strip()
        if category:
            qs = qs.filter(category__slug=category)

        tag = (params.get("tag") or "").strip()
        if tag:
            qs = qs.filter(tags__slug=tag).distinct()

        featured = (params.get("featured") or "").strip().lower()
        if featured in {"1", "true", "yes"}:
            qs = qs.filter(is_featured=True)

        ordering_key = (params.get("ordering") or "-published_at").strip()
        ordering = ALLOWED_ORDERINGS.get(ordering_key, ALLOWED_ORDERINGS["-published_at"])
        return qs.order_by(*ordering)


class PublicBookDetailView(generics.RetrieveAPIView):
    permission_classes = [AllowAny]
    serializer_class = PublicBookDetailSerializer
    lookup_field = "slug"

    def get_queryset(self):
        return _published_books_qs()


class BookViewEventView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [EventRateThrottle]

    def post(self, request: Request, slug: str) -> Response:
        book = get_object_or_404(Book, slug=slug, is_published=True)
        Book.objects.filter(pk=book.pk).update(views_count=F("views_count") + 1)
        book.refresh_from_db(fields=["views_count"])
        return Response({"views_count": book.views_count})


class BookDownloadEventView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [EventRateThrottle]

    def post(self, request: Request, slug: str) -> Response:
        book = get_object_or_404(Book, slug=slug, is_published=True)
        if not book.allow_download:
            return Response(
                {"detail": "Downloads are disabled for this book."},
                status=status.HTTP_403_FORBIDDEN,
            )
        Book.objects.filter(pk=book.pk).update(downloads_count=F("downloads_count") + 1)
        book.refresh_from_db(fields=["downloads_count"])
        safe_filename = f"{slugify(book.title) or 'book'}.pdf"
        return Response(
            {
                "download_url": book.pdf_url,
                "filename": safe_filename,
                "downloads_count": book.downloads_count,
            }
        )


class PublicCategoryListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = CategorySerializer
    pagination_class = None

    def get_queryset(self):
        return (
            Category.objects.annotate(
                book_count=Count("books", filter=Q(books__is_published=True), distinct=True)
            )
            .order_by("display_order", "name")
        )


class PublicTagListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = TagSerializer
    pagination_class = None

    def get_queryset(self):
        return (
            Tag.objects.annotate(
                book_count=Count("books", filter=Q(books__is_published=True), distinct=True)
            )
            .order_by("name")
        )
