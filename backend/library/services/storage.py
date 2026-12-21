"""Object storage abstraction for Supabase Storage (with local dev/test adapter)."""

from __future__ import annotations

import logging
from abc import ABC, abstractmethod
from pathlib import Path
from urllib.parse import urljoin

from django.conf import settings

logger = logging.getLogger(__name__)


class StorageError(RuntimeError):
    """Raised when uploading, reading, or deleting stored objects fails."""


def _sanitize_object_path(object_path: str) -> str:
    cleaned = object_path.replace("\\", "/").lstrip("/")
    if not cleaned or ".." in cleaned.split("/"):
        raise StorageError("Invalid storage object path.")
    return cleaned


class StorageService(ABC):
    """Common interface for storing PDFs and cover images."""

    @abstractmethod
    def upload_bytes(self, object_path: str, data: bytes, content_type: str) -> str:
        """Upload raw bytes and return the public URL."""

    @abstractmethod
    def download_bytes(self, object_path: str) -> bytes:
        """Download raw bytes for an existing stored object."""

    @abstractmethod
    def delete_paths(self, object_paths: list[str]) -> None:
        """Delete one or more objects by path (best-effort)."""

    @abstractmethod
    def get_public_url(self, object_path: str) -> str:
        """Return the public URL for an object path."""


class SupabaseStorageService(StorageService):
    """Uploads PDFs and covers to a public Supabase Storage bucket via secret key."""

    def __init__(self) -> None:
        if not settings.SUPABASE_URL or not settings.SUPABASE_SECRET_KEY:
            raise StorageError(
                "Supabase Storage is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY "
                "in backend/.env (or enable USE_LOCAL_STORAGE=True for offline dev)."
            )
        from supabase import create_client

        self.bucket = settings.SUPABASE_STORAGE_BUCKET
        self._client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SECRET_KEY)

    def _bucket_client(self):
        return self._client.storage.from_(self.bucket)

    def upload_bytes(self, object_path: str, data: bytes, content_type: str) -> str:
        safe_path = _sanitize_object_path(object_path)
        try:
            self._bucket_client().upload(
                path=safe_path,
                file=data,
                file_options={
                    "content-type": content_type,
                    "cache-control": "31536000",
                    "upsert": "true",
                },
            )
            return self.get_public_url(safe_path)
        except Exception as exc:
            logger.exception("Supabase Storage upload failed for %s", safe_path)
            raise StorageError(f"Failed to upload file to storage: {exc}") from exc

    def download_bytes(self, object_path: str) -> bytes:
        safe_path = _sanitize_object_path(object_path)
        try:
            return self._bucket_client().download(safe_path)
        except Exception as exc:
            logger.exception("Supabase Storage download failed for %s", safe_path)
            raise StorageError(f"Failed to download file from storage: {exc}") from exc

    def delete_paths(self, object_paths: list[str]) -> None:
        cleaned = []
        for path in object_paths:
            if not path:
                continue
            try:
                cleaned.append(_sanitize_object_path(path))
            except StorageError:
                logger.warning("Skipping invalid storage path during delete: %s", path)
        if not cleaned:
            return
        try:
            self._bucket_client().remove(cleaned)
        except Exception:
            logger.exception("Supabase Storage delete failed for %s", cleaned)

    def get_public_url(self, object_path: str) -> str:
        safe_path = _sanitize_object_path(object_path)
        url = self._bucket_client().get_public_url(safe_path)
        # supabase-py may append a trailing '?' in some versions
        return url.rstrip("?")


class LocalStorageService(StorageService):
    """Stores files under settings.MEDIA_ROOT for offline local development and tests."""

    def __init__(self) -> None:
        self.root = Path(settings.MEDIA_ROOT).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        base = settings.LOCAL_MEDIA_PUBLIC_BASE_URL
        self.public_base = base if base.endswith("/") else f"{base}/"

    def _resolve(self, object_path: str) -> tuple[str, Path]:
        safe_path = _sanitize_object_path(object_path)
        full_path = (self.root / safe_path).resolve()
        if not str(full_path).startswith(str(self.root)):
            raise StorageError("Path escapes media root.")
        return safe_path, full_path

    def upload_bytes(self, object_path: str, data: bytes, content_type: str) -> str:
        safe_path, full_path = self._resolve(object_path)
        full_path.parent.mkdir(parents=True, exist_ok=True)
        full_path.write_bytes(data)
        return self.get_public_url(safe_path)

    def download_bytes(self, object_path: str) -> bytes:
        _, full_path = self._resolve(object_path)
        if not full_path.is_file():
            raise StorageError(f"Stored file not found: {object_path}")
        return full_path.read_bytes()

    def delete_paths(self, object_paths: list[str]) -> None:
        for path in object_paths:
            if not path:
                continue
            try:
                _, full_path = self._resolve(path)
                if full_path.is_file():
                    full_path.unlink()
            except Exception:
                logger.exception("Local storage delete failed for %s", path)

    def get_public_url(self, object_path: str) -> str:
        safe_path = _sanitize_object_path(object_path)
        return urljoin(self.public_base, safe_path)


def get_storage_service() -> StorageService:
    """Return the configured storage adapter."""
    if settings.USE_LOCAL_STORAGE:
        return LocalStorageService()
    return SupabaseStorageService()
