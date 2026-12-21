"""Admin-only API endpoints for managing books, uploads, taxonomy, and dashboard stats."""

from __future__ import annotations

import uuid

from django.db import transaction
from django.db.models import Count, ProtectedError, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Book, Category, Tag
from .serializers import AdminBookSerializer, CategorySerializer, TagSerializer
from .services.pdf_tools import (
    FileValidationError,
    render_pdf_cover_webp,
    validate_and_inspect_pdf,
    validate_and_process_cover,
)
from .services.storage import StorageError, get_storage_service

ADMIN_ORDERINGS = {
    "-created_at": ("-created_at",),
    "created_at": ("created_at",),
    "-published_at": ("-published_at", "-created_at"),
    "title": ("title",),
    "-title": ("-title",),
    "-views_count": ("-views_count",),
    "-downloads_count": ("-downloads_count",),
}


def _parse_bool(value, default: bool | None = None) -> bool | None:
    if value is None or value == "":
        return default
    if isinstance(value, bool):
        return value
    raw = str(value).strip().lower()
    if raw in {"1", "true", "yes", "on"}:
        return True
    if raw in {"0", "false", "no", "off"}:
        return False
    return default


def _parse_optional_positive_int(raw_value, field_name: str) -> int | None:
    if raw_value is None or str(raw_value).strip() == "":
        return None
    try:
        parsed = int(str(raw_value).strip())
    except ValueError as exc:
        raise FileValidationError(f"{field_name} must be a positive whole number.") from exc
    if parsed <= 0:
        raise FileValidationError(f"{field_name} must be greater than zero.")
    return parsed


def _parse_tag_ids(data) -> list[int] | None:
    """Accept tag_ids as repeated multipart fields, JSON array, or comma-separated string."""
    if hasattr(data, "getlist"):
        values = data.getlist("tag_ids")
        if not values:
            if "tag_ids" not in data:
                return None
            return []
        result: list[int] = []
        for item in values:
            for part in str(item).split(","):
                stripped = part.strip()
                if stripped:
                    result.append(int(stripped))
        return result

    if "tag_ids" not in data:
        return None
    raw = data.get("tag_ids")
    if raw is None or raw == "":
        return []
    if isinstance(raw, list):
        return [int(v) for v in raw]
    return [int(part.strip()) for part in str(raw).split(",") if part.strip()]


class AdminDashboardView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def get(self, request: Request) -> Response:
        totals = Book.objects.aggregate(
            total_books=Count("id"),
            published_books=Count("id", filter=Q(is_published=True)),
            draft_books=Count("id", filter=Q(is_published=False)),
            featured_books=Count("id", filter=Q(is_featured=True)),
            total_views=Sum("views_count"),
            total_downloads=Sum("downloads_count"),
        )
        top_books = (
            Book.objects.select_related("category")
            .prefetch_related("tags")
            .order_by("-views_count", "-downloads_count")[:5]
        )
        recent_books = (
            Book.objects.select_related("category")
            .prefetch_related("tags")
            .order_by("-created_at")[:5]
        )

        return Response(
            {
                "totals": {
                    "total_books": totals["total_books"] or 0,
                    "published_books": totals["published_books"] or 0,
                    "draft_books": totals["draft_books"] or 0,
                    "featured_books": totals["featured_books"] or 0,
                    "total_categories": Category.objects.count(),
                    "total_tags": Tag.objects.count(),
                    "total_views": totals["total_views"] or 0,
                    "total_downloads": totals["total_downloads"] or 0,
                },
                "top_books": AdminBookSerializer(top_books, many=True).data,
                "recent_books": AdminBookSerializer(recent_books, many=True).data,
            }
        )


class AdminBookListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated, IsAdminUser]
    serializer_class = AdminBookSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        qs = Book.objects.select_related("category").prefetch_related("tags")
        params = self.request.query_params

        q = (params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(title__icontains=q)
                | Q(author__icontains=q)
                | Q(slug__icontains=q)
                | Q(tags__name__icontains=q)
            ).distinct()

        category = (params.get("category") or "").strip()
        if category:
            qs = qs.filter(category__slug=category)

        is_published = _parse_bool(params.get("is_published"))
        if is_published is not None:
            qs = qs.filter(is_published=is_published)

        is_featured = _parse_bool(params.get("is_featured"))
        if is_featured is not None:
            qs = qs.filter(is_featured=is_featured)

        ordering_key = (params.get("ordering") or "-created_at").strip()
        ordering = ADMIN_ORDERINGS.get(ordering_key, ADMIN_ORDERINGS["-created_at"])
        return qs.order_by(*ordering)

    def create(self, request: Request, *args, **kwargs) -> Response:
        pdf_file = request.FILES.get("pdf")
        if not pdf_file:
            return Response(
                {"pdf": ["A PDF file is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )
        cover_file = request.FILES.get("cover")

        try:
            validated_pdf = validate_and_inspect_pdf(pdf_file)
            page_count_override = _parse_optional_positive_int(
                request.data.get("page_count"), "page_count"
            )
            if cover_file is not None:
                cover_bytes = validate_and_process_cover(cover_file)
                cover_is_custom = True
            else:
                cover_bytes = render_pdf_cover_webp(validated_pdf.data)
                cover_is_custom = False
            tag_ids = _parse_tag_ids(request.data)
        except (FileValidationError, ValueError) as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        payload = {
            "title": request.data.get("title", ""),
            "slug": request.data.get("slug", ""),
            "author": request.data.get("author", ""),
            "description": request.data.get("description", ""),
            "category_id": request.data.get("category_id"),
            "allow_download": _parse_bool(request.data.get("allow_download"), True),
            "is_featured": _parse_bool(request.data.get("is_featured"), False),
            "is_published": _parse_bool(request.data.get("is_published"), False),
        }
        if tag_ids is not None:
            payload["tag_ids"] = tag_ids

        serializer = self.get_serializer(data=payload)
        serializer.is_valid(raise_exception=True)

        storage = get_storage_service()
        file_id = uuid.uuid4().hex
        pdf_path = f"pdfs/{file_id}.pdf"
        cover_path = f"covers/{file_id}.webp"
        uploaded_paths: list[str] = []

        try:
            pdf_url = storage.upload_bytes(pdf_path, validated_pdf.data, "application/pdf")
            uploaded_paths.append(pdf_path)
            cover_url = storage.upload_bytes(cover_path, cover_bytes, "image/webp")
            uploaded_paths.append(cover_path)
        except StorageError as exc:
            storage.delete_paths(uploaded_paths)
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        effective_page_count = (
            page_count_override if page_count_override is not None else validated_pdf.page_count
        )

        try:
            with transaction.atomic():
                book = serializer.save(
                    pdf_path=pdf_path,
                    pdf_url=pdf_url,
                    pdf_size_bytes=validated_pdf.size_bytes,
                    cover_path=cover_path,
                    cover_url=cover_url,
                    cover_is_custom=cover_is_custom,
                    page_count=effective_page_count,
                    page_count_is_custom=page_count_override is not None,
                    created_by=request.user,
                )
        except Exception:
            storage.delete_paths(uploaded_paths)
            raise

        return Response(self.get_serializer(book).data, status=status.HTTP_201_CREATED)


class AdminBookDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAuthenticated, IsAdminUser]
    serializer_class = AdminBookSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    queryset = Book.objects.select_related("category").prefetch_related("tags")

    def partial_update(self, request: Request, *args, **kwargs) -> Response:
        return self._update_book(request, partial=True)

    def update(self, request: Request, *args, **kwargs) -> Response:
        return self._update_book(request, partial=True)

    def _update_book(self, request: Request, partial: bool = True) -> Response:
        book: Book = self.get_object()
        pdf_file = request.FILES.get("pdf")
        cover_file = request.FILES.get("cover")
        clear_custom_cover = _parse_bool(request.data.get("clear_custom_cover"), False)

        try:
            validated_pdf = validate_and_inspect_pdf(pdf_file) if pdf_file else None
            custom_cover_bytes = validate_and_process_cover(cover_file) if cover_file else None
            page_count_input_present = "page_count" in request.data
            page_count_override = (
                _parse_optional_positive_int(request.data.get("page_count"), "page_count")
                if page_count_input_present
                else None
            )
            tag_ids = _parse_tag_ids(request.data)
        except (FileValidationError, ValueError) as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        payload: dict = {}
        for field in ("title", "slug", "author", "description", "category_id"):
            if field in request.data:
                payload[field] = request.data.get(field)
        for bool_field in ("allow_download", "is_featured", "is_published"):
            if bool_field in request.data:
                parsed = _parse_bool(request.data.get(bool_field))
                if parsed is not None:
                    payload[bool_field] = parsed
        if tag_ids is not None:
            payload["tag_ids"] = tag_ids

        serializer = self.get_serializer(book, data=payload, partial=partial)
        serializer.is_valid(raise_exception=True)

        storage = get_storage_service()
        new_uploaded_paths: list[str] = []
        old_paths_to_delete: list[str] = []
        extra_save_kwargs: dict = {}

        try:
            if validated_pdf is not None:
                pdf_id = uuid.uuid4().hex
                new_pdf_path = f"pdfs/{pdf_id}.pdf"
                new_pdf_url = storage.upload_bytes(
                    new_pdf_path, validated_pdf.data, "application/pdf"
                )
                new_uploaded_paths.append(new_pdf_path)
                old_paths_to_delete.append(book.pdf_path)
                extra_save_kwargs.update(
                    {
                        "pdf_path": new_pdf_path,
                        "pdf_url": new_pdf_url,
                        "pdf_size_bytes": validated_pdf.size_bytes,
                    }
                )
                if page_count_override is not None:
                    extra_save_kwargs["page_count"] = page_count_override
                    extra_save_kwargs["page_count_is_custom"] = True
                else:
                    extra_save_kwargs["page_count"] = validated_pdf.page_count
                    extra_save_kwargs["page_count_is_custom"] = False

                # Re-generate cover from new PDF if no custom cover uploaded and existing isn't custom (or cleared)
                if custom_cover_bytes is None and (not book.cover_is_custom or clear_custom_cover):
                    regen_cover = render_pdf_cover_webp(validated_pdf.data)
                    cover_id = uuid.uuid4().hex
                    new_cover_path = f"covers/{cover_id}.webp"
                    new_cover_url = storage.upload_bytes(
                        new_cover_path, regen_cover, "image/webp"
                    )
                    new_uploaded_paths.append(new_cover_path)
                    old_paths_to_delete.append(book.cover_path)
                    extra_save_kwargs.update(
                        {
                            "cover_path": new_cover_path,
                            "cover_url": new_cover_url,
                            "cover_is_custom": False,
                        }
                    )
            elif page_count_override is not None:
                extra_save_kwargs["page_count"] = page_count_override
                extra_save_kwargs["page_count_is_custom"] = True

            if custom_cover_bytes is not None:
                cover_id = uuid.uuid4().hex
                new_cover_path = f"covers/{cover_id}.webp"
                new_cover_url = storage.upload_bytes(
                    new_cover_path, custom_cover_bytes, "image/webp"
                )
                new_uploaded_paths.append(new_cover_path)
                old_paths_to_delete.append(book.cover_path)
                extra_save_kwargs.update(
                    {
                        "cover_path": new_cover_path,
                        "cover_url": new_cover_url,
                        "cover_is_custom": True,
                    }
                )
            elif clear_custom_cover and validated_pdf is None and book.pdf_path:
                pdf_bytes = storage.download_bytes(book.pdf_path)
                regen_cover = render_pdf_cover_webp(pdf_bytes)
                cover_id = uuid.uuid4().hex
                new_cover_path = f"covers/{cover_id}.webp"
                new_cover_url = storage.upload_bytes(
                    new_cover_path, regen_cover, "image/webp"
                )
                new_uploaded_paths.append(new_cover_path)
                old_paths_to_delete.append(book.cover_path)
                extra_save_kwargs.update(
                    {
                        "cover_path": new_cover_path,
                        "cover_url": new_cover_url,
                        "cover_is_custom": False,
                    }
                )
        except (StorageError, FileValidationError) as exc:
            storage.delete_paths(new_uploaded_paths)
            http_status = (
                status.HTTP_400_BAD_REQUEST
                if isinstance(exc, FileValidationError)
                else status.HTTP_502_BAD_GATEWAY
            )
            return Response({"detail": str(exc)}, status=http_status)

        try:
            with transaction.atomic():
                updated = serializer.save(**extra_save_kwargs)
                paths_to_remove = [p for p in old_paths_to_delete if p]
                if paths_to_remove:
                    transaction.on_commit(lambda: storage.delete_paths(paths_to_remove))
        except Exception:
            storage.delete_paths(new_uploaded_paths)
            raise

        return Response(self.get_serializer(updated).data)

    def perform_destroy(self, instance: Book) -> None:
        paths = [p for p in (instance.pdf_path, instance.cover_path) if p]
        storage = get_storage_service()
        with transaction.atomic():
            instance.delete()
            if paths:
                transaction.on_commit(lambda: storage.delete_paths(paths))


class AdminBookPublishView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def post(self, request: Request, pk: int) -> Response:
        book = get_object_or_404(Book, pk=pk)
        book.is_published = True
        if book.published_at is None:
            book.published_at = timezone.now()
        book.save(update_fields=["is_published", "published_at", "updated_at"])
        return Response(AdminBookSerializer(book).data)


class AdminBookUnpublishView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def post(self, request: Request, pk: int) -> Response:
        book = get_object_or_404(Book, pk=pk)
        book.is_published = False
        book.save(update_fields=["is_published", "updated_at"])
        return Response(AdminBookSerializer(book).data)


class AdminBookRegenerateCoverView(APIView):
    permission_classes = [IsAuthenticated, IsAdminUser]

    def post(self, request: Request, pk: int) -> Response:
        book = get_object_or_404(Book, pk=pk)
        storage = get_storage_service()

        try:
            pdf_bytes = storage.download_bytes(book.pdf_path)
            cover_bytes = render_pdf_cover_webp(pdf_bytes)
            new_cover_path = f"covers/{uuid.uuid4().hex}.webp"
            new_cover_url = storage.upload_bytes(new_cover_path, cover_bytes, "image/webp")
        except (StorageError, FileValidationError) as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        old_cover_path = book.cover_path
        book.cover_path = new_cover_path
        book.cover_url = new_cover_url
        book.cover_is_custom = False
        book.save(update_fields=["cover_path", "cover_url", "cover_is_custom", "updated_at"])

        if old_cover_path:
            storage.delete_paths([old_cover_path])

        return Response(AdminBookSerializer(book).data)


class AdminCategoryListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated, IsAdminUser]
    serializer_class = CategorySerializer
    pagination_class = None

    def get_queryset(self):
        return Category.objects.annotate(book_count=Count("books", distinct=True)).order_by(
            "display_order", "name"
        )


class AdminCategoryDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAuthenticated, IsAdminUser]
    serializer_class = CategorySerializer

    def get_queryset(self):
        return Category.objects.annotate(book_count=Count("books", distinct=True))

    def destroy(self, request: Request, *args, **kwargs) -> Response:
        category = self.get_object()
        try:
            category.delete()
        except ProtectedError:
            count = category.books.count()
            return Response(
                {
                    "detail": (
                        f"Cannot delete category '{category.name}' because {count} "
                        f"book{'s' if count != 1 else ''} still belong to it. "
                        "Reassign or delete those books first."
                    )
                },
                status=status.HTTP_409_CONFLICT,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminTagListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAuthenticated, IsAdminUser]
    serializer_class = TagSerializer
    pagination_class = None

    def get_queryset(self):
        return Tag.objects.annotate(book_count=Count("books", distinct=True)).order_by("name")


class AdminTagDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAuthenticated, IsAdminUser]
    serializer_class = TagSerializer

    def get_queryset(self):
        return Tag.objects.annotate(book_count=Count("books", distinct=True))
