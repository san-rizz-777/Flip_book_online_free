"""PDF validation, metadata extraction, cover rendering, and cover image sanitization."""

from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path

import pymupdf
from django.conf import settings
from django.core.files.uploadedfile import UploadedFile
from PIL import Image, ImageOps, UnidentifiedImageError

ALLOWED_PDF_CONTENT_TYPES = {
    "application/pdf",
    "application/x-pdf",
    "application/octet-stream",
    "",
}
ALLOWED_COVER_FORMATS = {"JPEG", "PNG", "WEBP"}
ALLOWED_COVER_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


class FileValidationError(ValueError):
    """Raised when an uploaded PDF or cover image fails validation."""


@dataclass(frozen=True)
class ValidatedPdf:
    data: bytes
    page_count: int
    size_bytes: int


def validate_and_inspect_pdf(
    uploaded_file: UploadedFile,
    max_bytes: int | None = None,
) -> ValidatedPdf:
    """Validate an uploaded PDF (extension, MIME, signature, real parse) and read page count."""
    limit = max_bytes if max_bytes is not None else settings.MAX_PDF_UPLOAD_BYTES
    filename = (uploaded_file.name or "").strip()
    if Path(filename).suffix.lower() != ".pdf":
        raise FileValidationError("File must have a .pdf extension.")

    content_type = (getattr(uploaded_file, "content_type", "") or "").lower().split(";")[0].strip()
    if content_type not in ALLOWED_PDF_CONTENT_TYPES:
        raise FileValidationError("Invalid content type. Only PDF files are allowed.")

    size = uploaded_file.size or 0
    if size <= 0:
        raise FileValidationError("Uploaded PDF file is empty.")
    if size > limit:
        max_mb = round(limit / (1024 * 1024), 1)
        raise FileValidationError(f"PDF exceeds the maximum allowed size of {max_mb:g} MB.")

    uploaded_file.seek(0)
    data = uploaded_file.read()
    if not data:
        raise FileValidationError("Uploaded PDF file is empty.")
    if len(data) > limit:
        max_mb = round(limit / (1024 * 1024), 1)
        raise FileValidationError(f"PDF exceeds the maximum allowed size of {max_mb:g} MB.")

    # Verify PDF magic header (must start with %PDF- per spec, avoiding polyglot tricks)
    if not data[:16].lstrip().startswith(b"%PDF-"):
        raise FileValidationError("File is not a valid PDF document.")

    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise FileValidationError("Could not parse PDF file. It may be corrupted.") from exc

    try:
        if doc.needs_pass:
            raise FileValidationError("Password-protected PDFs are not supported.")
        page_count = doc.page_count
        if page_count <= 0:
            raise FileValidationError("PDF document contains no readable pages.")
    finally:
        doc.close()

    return ValidatedPdf(data=data, page_count=page_count, size_bytes=len(data))


def render_pdf_cover_webp(pdf_bytes: bytes, max_width: int = 720, quality: int = 84) -> bytes:
    """Render page 1 of a PDF to a crisp, web-friendly WebP cover image."""
    try:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:
        raise FileValidationError("Could not open PDF to render cover.") from exc

    try:
        if doc.page_count <= 0:
            raise FileValidationError("PDF has no pages to render as a cover.")
        page = doc[0]
        rect = page.rect
        if rect.width <= 0 or rect.height <= 0:
            raise FileValidationError("First PDF page has invalid dimensions.")

        # Cap rendered scale so extreme page dimensions cannot exhaust memory
        scale = max_width / rect.width
        max_height = 1400
        if rect.height * scale > max_height:
            scale = max_height / rect.height
        scale = min(max(scale, 0.2), 4.0)

        matrix = pymupdf.Matrix(scale, scale)
        pixmap = page.get_pixmap(matrix=matrix, alpha=False, colorspace=pymupdf.csRGB)

        image = Image.frombytes("RGB", [pixmap.width, pixmap.height], pixmap.samples)
        buffer = io.BytesIO()
        image.save(buffer, format="WEBP", quality=quality, method=4)
        return buffer.getvalue()
    finally:
        doc.close()


def validate_and_process_cover(
    uploaded_file: UploadedFile,
    max_bytes: int | None = None,
    max_width: int = 900,
    max_height: int = 1400,
    quality: int = 85,
) -> bytes:
    """Validate a custom cover image, strip metadata, resize, and re-encode as WebP."""
    limit = max_bytes if max_bytes is not None else settings.MAX_COVER_UPLOAD_BYTES
    filename = (uploaded_file.name or "").strip()
    if Path(filename).suffix.lower() not in ALLOWED_COVER_EXTENSIONS:
        raise FileValidationError("Cover image must be a JPG, PNG, or WebP file.")

    size = uploaded_file.size or 0
    if size <= 0:
        raise FileValidationError("Uploaded cover image is empty.")
    if size > limit:
        max_mb = round(limit / (1024 * 1024), 1)
        raise FileValidationError(f"Cover image exceeds the maximum allowed size of {max_mb:g} MB.")

    uploaded_file.seek(0)
    raw = uploaded_file.read()
    if not raw or len(raw) > limit:
        raise FileValidationError("Cover image is empty or exceeds the maximum size.")

    # Guard against decompression bombs
    Image.MAX_IMAGE_PIXELS = 25_000_000

    try:
        with Image.open(io.BytesIO(raw)) as probe:
            img_format = (probe.format or "").upper()
            if img_format not in ALLOWED_COVER_FORMATS:
                raise FileValidationError("Cover image must be a valid JPEG, PNG, or WebP image.")
            probe.verify()

        with Image.open(io.BytesIO(raw)) as img:
            img = ImageOps.exif_transpose(img)
            if img.mode in ("RGBA", "LA", "P"):
                img = img.convert("RGBA")
                background = Image.new("RGB", img.size, (255, 255, 255))
                background.paste(img, mask=img.split()[-1])
                img = background
            elif img.mode != "RGB":
                img = img.convert("RGB")

            img.thumbnail((max_width, max_height), Image.Resampling.LANCZOS)
            buffer = io.BytesIO()
            img.save(buffer, format="WEBP", quality=quality, method=4)
            return buffer.getvalue()
    except FileValidationError:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError) as exc:
        raise FileValidationError("Uploaded file is not a valid image.") from exc
