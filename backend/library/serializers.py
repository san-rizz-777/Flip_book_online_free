"""DRF serializers for public catalog, admin management, and auth endpoints."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import Book, Category, Tag

User = get_user_model()


class TagSerializer(serializers.ModelSerializer):
    book_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Tag
        fields = ("id", "name", "slug", "book_count", "created_at")
        read_only_fields = ("id", "book_count", "created_at")

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Tag name cannot be blank.")
        return cleaned


class CategorySerializer(serializers.ModelSerializer):
    book_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Category
        fields = (
            "id",
            "name",
            "slug",
            "description",
            "display_order",
            "book_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "book_count", "created_at", "updated_at")

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Category name cannot be blank.")
        return cleaned


class PublicBookCardSerializer(serializers.ModelSerializer):
    category = CategorySerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)

    class Meta:
        model = Book
        fields = (
            "id",
            "title",
            "slug",
            "author",
            "category",
            "tags",
            "cover_url",
            "page_count",
            "allow_download",
            "is_featured",
            "published_at",
            "views_count",
        )


class PublicBookDetailSerializer(serializers.ModelSerializer):
    category = CategorySerializer(read_only=True)
    tags = TagSerializer(many=True, read_only=True)

    class Meta:
        model = Book
        fields = (
            "id",
            "title",
            "slug",
            "author",
            "description",
            "category",
            "tags",
            "pdf_url",
            "pdf_size_bytes",
            "cover_url",
            "page_count",
            "allow_download",
            "is_featured",
            "published_at",
            "views_count",
            "downloads_count",
            "created_at",
            "updated_at",
        )


class AdminBookSerializer(serializers.ModelSerializer):
    category = CategorySerializer(read_only=True)
    category_id = serializers.PrimaryKeyRelatedField(
        source="category",
        queryset=Category.objects.all(),
        write_only=True,
    )
    tags = TagSerializer(many=True, read_only=True)
    tag_ids = serializers.PrimaryKeyRelatedField(
        source="tags",
        queryset=Tag.objects.all(),
        many=True,
        required=False,
        write_only=True,
    )

    class Meta:
        model = Book
        fields = (
            "id",
            "title",
            "slug",
            "author",
            "description",
            "category",
            "category_id",
            "tags",
            "tag_ids",
            "pdf_path",
            "pdf_url",
            "pdf_size_bytes",
            "cover_path",
            "cover_url",
            "cover_is_custom",
            "page_count",
            "page_count_is_custom",
            "allow_download",
            "is_featured",
            "is_published",
            "published_at",
            "views_count",
            "downloads_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "pdf_path",
            "pdf_url",
            "pdf_size_bytes",
            "cover_path",
            "cover_url",
            "cover_is_custom",
            "page_count_is_custom",
            "views_count",
            "downloads_count",
            "created_at",
            "updated_at",
        )


class AdminUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "username", "email", "first_name", "last_name", "is_staff", "is_superuser")
        read_only_fields = fields


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, trim_whitespace=True)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
