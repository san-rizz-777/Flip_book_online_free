"""Shared test helpers for generating real PDFs and images in memory."""

from __future__ import annotations

import io

import pymupdf as fitz
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image


def make_pdf_bytes(num_pages: int = 3, title: str = "Test Book") -> bytes:
    doc = fitz.open()
    for i in range(num_pages):
        page = doc.new_page(width=400, height=560)
        page.insert_text((72, 120), f"{title} — Page {i + 1}", fontsize=18)
    data = doc.tobytes()
    doc.close()
    return data


def make_pdf_upload(
    name: str = "sample.pdf",
    num_pages: int = 3,
    content_type: str = "application/pdf",
) -> SimpleUploadedFile:
    return SimpleUploadedFile(name, make_pdf_bytes(num_pages), content_type=content_type)


def make_image_upload(
    name: str = "cover.png",
    fmt: str = "PNG",
    size: tuple[int, int] = (300, 450),
    content_type: str = "image/png",
) -> SimpleUploadedFile:
    buf = io.BytesIO()
    Image.new("RGB", size, color=(140, 90, 50)).save(buf, format=fmt)
    return SimpleUploadedFile(name, buf.getvalue(), content_type=content_type)
