"""Seed command creating realistic categories, tags, sample PDF books, and optional admin."""

from __future__ import annotations

import os
import uuid

import pymupdf as fitz
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.utils import timezone

from library.models import Book, Category, Tag
from library.services.pdf_tools import render_pdf_cover_webp
from library.services.storage import get_storage_service

User = get_user_model()


def _rgb(hex_color: str) -> tuple[float, float, float]:
    h = hex_color.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))  # type: ignore[return-value]


def build_sample_pdf(
    title: str,
    author: str,
    category_name: str,
    accent_hex: str,
    bg_hex: str,
    chapters: list[str],
) -> tuple[bytes, int]:
    """Generate a warm editorial multi-page PDF with cover + readable chapter pages."""
    doc = fitz.open()
    width, height = 432, 612  # 6x8.5 in reading trim

    # Cover page
    cover = doc.new_page(width=width, height=height)
    cover.draw_rect(cover.rect, fill=_rgb(bg_hex), color=None)
    # Spine accent band
    cover.draw_rect(fitz.Rect(0, 0, 26, height), fill=_rgb(accent_hex), color=None)
    # Inner decorative frame
    cover.draw_rect(
        fitz.Rect(46, 46, width - 38, height - 46),
        color=_rgb("#c9b99b"),
        width=1.2,
    )
    cover.draw_rect(
        fitz.Rect(52, 52, width - 44, height - 52),
        color=_rgb("#c9b99b"),
        width=0.5,
    )
    cover.insert_textbox(
        fitz.Rect(68, 96, width - 60, 130),
        category_name.upper(),
        fontname="helv",
        fontsize=10,
        color=_rgb("#5d4b37"),
        align=fitz.TEXT_ALIGN_CENTER,
    )
    cover.insert_textbox(
        fitz.Rect(68, 165, width - 60, 340),
        title,
        fontname="tiro",
        fontsize=28,
        color=_rgb("#1f1812"),
        align=fitz.TEXT_ALIGN_CENTER,
    )
    cover.draw_line(
        fitz.Point(width / 2 - 42, 355),
        fitz.Point(width / 2 + 42, 355),
        color=_rgb(accent_hex),
        width=1.5,
    )
    cover.insert_textbox(
        fitz.Rect(68, 376, width - 60, 420),
        author,
        fontname="tiit",
        fontsize=15,
        color=_rgb("#3f3126"),
        align=fitz.TEXT_ALIGN_CENTER,
    )
    cover.insert_textbox(
        fitz.Rect(68, height - 102, width - 60, height - 70),
        "THE READING ROOM EDITION",
        fontname="helv",
        fontsize=8,
        color=_rgb("#77644f"),
        align=fitz.TEXT_ALIGN_CENTER,
    )

    # Title verso / colophon page
    verso = doc.new_page(width=width, height=height)
    verso.draw_rect(verso.rect, fill=_rgb("#fbf6ee"), color=None)
    verso.insert_textbox(
        fitz.Rect(56, 180, width - 56, 260),
        title,
        fontname="tiro",
        fontsize=20,
        color=_rgb("#221b15"),
        align=fitz.TEXT_ALIGN_CENTER,
    )
    verso.insert_textbox(
        fitz.Rect(56, 260, width - 56, 310),
        f"by {author}",
        fontname="tiit",
        fontsize=13,
        color=_rgb("#5d4b37"),
        align=fitz.TEXT_ALIGN_CENTER,
    )
    verso.insert_textbox(
        fitz.Rect(56, height - 160, width - 56, height - 80),
        (
            "Sample public edition generated for The Reading Room online library.\n"
            "Use arrows, swipe, or keyboard keys to turn pages."
        ),
        fontname="helv",
        fontsize=8.5,
        color=_rgb("#7a6855"),
        align=fitz.TEXT_ALIGN_CENTER,
    )

    # Chapter pages
    for idx, heading in enumerate(chapters, start=1):
        page = doc.new_page(width=width, height=height)
        page.draw_rect(page.rect, fill=_rgb("#fcf8f2"), color=None)
        page.insert_textbox(
            fitz.Rect(48, 36, width - 48, 56),
            title.upper(),
            fontname="helv",
            fontsize=7.5,
            color=_rgb("#8c7964"),
            align=fitz.TEXT_ALIGN_CENTER,
        )
        page.insert_textbox(
            fitz.Rect(48, 78, width - 48, 128),
            f"Chapter {idx}: {heading}",
            fontname="tiro",
            fontsize=17,
            color=_rgb("#221b15"),
            align=fitz.TEXT_ALIGN_LEFT,
        )
        page.draw_line(
            fitz.Point(48, 130),
            fitz.Point(132, 130),
            color=_rgb(accent_hex),
            width=1.2,
        )
        body = (
            f"In the quiet light of the afternoon, {heading.lower()} unfolds at a measured pace. "
            "Every margin leaves space for reflection, and every turned leaf carries the subtle "
            "weight of ideas gathered across years of careful observation.\n\n"
            "Good reading rooms are built around hospitality: warm paper tones, uncluttered "
            "typographic rhythm, and shelves organized by curiosity rather than hurry. Whether "
            "you arrive looking for a single chapter or an evening spent turning pages, the "
            "collection invites you to linger.\n\n"
            "This sample page demonstrates lazy PDF rendering inside the interactive flipbook "
            "reader—only the pages near your current spread are rendered at any moment, keeping "
            "memory light even for long volumes."
        )
        page.insert_textbox(
            fitz.Rect(48, 152, width - 48, height - 74),
            body,
            fontname="tiro",
            fontsize=11.5,
            lineheight=1.55,
            color=_rgb("#2c231b"),
            align=fitz.TEXT_ALIGN_JUSTIFY,
        )
        page.insert_textbox(
            fitz.Rect(48, height - 48, width - 48, height - 28),
            str(idx + 2),
            fontname="helv",
            fontsize=8.5,
            color=_rgb("#8c7964"),
            align=fitz.TEXT_ALIGN_CENTER,
        )

    pdf_bytes = doc.tobytes(deflate=True)
    count = doc.page_count
    doc.close()
    return pdf_bytes, count


SEED_CATEGORIES = [
    ("Classic Literature", "Timeless novels, stories, and enduring works of fiction.", 1),
    ("Philosophy & Essays", "Reflections on craft, meaning, ethics, and everyday life.", 2),
    ("Science & Nature", "Natural history, field notes, and approachable scientific essays.", 3),
    ("Architecture & Design", "Typography, spatial harmony, and the craft of useful things.", 4),
]

SEED_TAGS = [
    "classic",
    "essays",
    "nature",
    "craft",
    "design",
    "typography",
    "history",
    "short-reads",
]

SEED_BOOKS = [
    {
        "title": "The Quiet Shelf",
        "author": "Eleanor Hartwell",
        "category": "Classic Literature",
        "tags": ["classic", "short-reads"],
        "description": (
            "A contemplative collection of short fictions set inside neighborhood libraries, "
            "train stations, and sunlit winter conservatories."
        ),
        "accent": "#7c3f2c",
        "bg": "#efe4d2",
        "chapters": [
            "Lanterns in the Stacks",
            "The Borrowed Bookmark",
            "Letters Found in Margin Notes",
            "Rain on the Skylight",
            "Closing Time",
            "First Light",
        ],
        "is_featured": True,
        "is_published": True,
        "allow_download": True,
        "views_count": 184,
        "downloads_count": 42,
    },
    {
        "title": "Notes on Patient Craft",
        "author": "Julian Mercer",
        "category": "Philosophy & Essays",
        "tags": ["essays", "craft"],
        "description": (
            "Six essays exploring why unhurried attention, honest materials, and deliberate "
            "practice produce work that endures."
        ),
        "accent": "#2f5d50",
        "bg": "#e7ece6",
        "chapters": [
            "Beginning Slowly",
            "Tools That Age Well",
            "The Discipline of Revision",
            "Repair Over Replacement",
            "Quiet Ambition",
            "Leaving Room",
        ],
        "is_featured": True,
        "is_published": True,
        "allow_download": True,
        "views_count": 142,
        "downloads_count": 31,
    },
    {
        "title": "Field Journal of Northern Pines",
        "author": "Clara Lindholm",
        "category": "Science & Nature",
        "tags": ["nature", "history"],
        "description": (
            "Seasonal observations of boreal canopies, lichen, fog corridors, and shifting "
            "birdsong recorded across twelve quiet months."
        ),
        "accent": "#3b5249",
        "bg": "#e5e9e2",
        "chapters": [
            "Frost on the Needle",
            "Thaw Lines",
            "Moss and Granite",
            "Long June Dusk",
            "Amber Resin",
            "First Snow",
        ],
        "is_featured": True,
        "is_published": True,
        "allow_download": False,
        "views_count": 96,
        "downloads_count": 0,
    },
    {
        "title": "Margins & Measure",
        "author": "Arthur Pendelton",
        "category": "Architecture & Design",
        "tags": ["design", "typography", "craft"],
        "description": (
            "An accessible primer on book typography, page proportions, leading, and the calm "
            "geometry behind pages that invite reading."
        ),
        "accent": "#8c5a2b",
        "bg": "#f3e8d8",
        "chapters": [
            "Proportion of the Leaf",
            "Choosing Type for Long Reading",
            "Rhythm of White Space",
            "The Spine & Gutter",
            "Paper Grain",
            "Notes for Digital Pages",
        ],
        "is_featured": True,
        "is_published": True,
        "allow_download": True,
        "views_count": 211,
        "downloads_count": 67,
    },
    {
        "title": "Rooms With North Light",
        "author": "Hannah Okafor",
        "category": "Architecture & Design",
        "tags": ["design", "history"],
        "description": (
            "A portrait of studios, reading alcoves, and civic halls shaped around steady "
            "indirect daylight and acoustic calm."
        ),
        "accent": "#4d5e73",
        "bg": "#e7ebf0",
        "chapters": [
            "Clerestories & Baffles",
            "Timber Shelves",
            "Threshold and Silence",
            "Reading Tables",
        ],
        "is_featured": False,
        "is_published": True,
        "allow_download": True,
        "views_count": 73,
        "downloads_count": 19,
    },
    {
        "title": "Evening Walk in Autumn",
        "author": "Thomas Abernathy",
        "category": "Philosophy & Essays",
        "tags": ["essays", "nature", "short-reads"],
        "description": (
            "Short meditative sketches written after dusk along canal paths, bookshops, and "
            "stone bridges."
        ),
        "accent": "#8a4033",
        "bg": "#f1e3dc",
        "chapters": [
            "Copper Leaves",
            "Bridge Lamps",
            "The Secondhand Table",
            "Walking Home",
        ],
        "is_featured": False,
        "is_published": True,
        "allow_download": True,
        "views_count": 58,
        "downloads_count": 12,
    },
    {
        "title": "Unpublished Draft Anthology",
        "author": "Editorial Desk",
        "category": "Classic Literature",
        "tags": ["classic"],
        "description": "Internal draft entry to verify admin-only draft visibility.",
        "accent": "#5b4f6b",
        "bg": "#ece8f0",
        "chapters": ["Working Note One", "Working Note Two"],
        "is_featured": False,
        "is_published": False,
        "allow_download": True,
        "views_count": 0,
        "downloads_count": 0,
    },
]


class Command(BaseCommand):
    help = "Seed categories, tags, sample PDF books with auto-rendered covers, and optional admin."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--with-admin",
            action="store_true",
            help="Create an admin user from SEED_ADMIN_USERNAME / SEED_ADMIN_PASSWORD if missing.",
        )

    def handle(self, *args, **options) -> None:
        storage = get_storage_service()

        admin_user = None
        if options["with_admin"]:
            username = os.environ.get("SEED_ADMIN_USERNAME", "admin")
            email = os.environ.get("SEED_ADMIN_EMAIL", "admin@example.com")
            password = os.environ.get("SEED_ADMIN_PASSWORD", "")
            if password:
                admin_user, created = User.objects.get_or_create(
                    username=username,
                    defaults={"email": email, "is_staff": True, "is_superuser": True},
                )
                if created:
                    admin_user.set_password(password)
                    admin_user.save()
                    self.stdout.write(self.style.SUCCESS(f"Created admin user '{username}'."))
                else:
                    self.stdout.write(f"Admin user '{username}' already exists.")
            else:
                self.stdout.write(
                    self.style.WARNING(
                        "Skipping admin creation: set SEED_ADMIN_PASSWORD to create an admin user."
                    )
                )

        categories: dict[str, Category] = {}
        for name, desc, order in SEED_CATEGORIES:
            cat, _ = Category.objects.get_or_create(
                name=name,
                defaults={"description": desc, "display_order": order},
            )
            categories[name] = cat

        tags: dict[str, Tag] = {}
        for name in SEED_TAGS:
            tag, _ = Tag.objects.get_or_create(name=name)
            tags[name] = tag

        created_books = 0
        for item in SEED_BOOKS:
            if Book.objects.filter(title=item["title"]).exists():
                self.stdout.write(f"Skipping existing book: {item['title']}")
                continue

            pdf_bytes, page_count = build_sample_pdf(
                title=item["title"],
                author=item["author"],
                category_name=item["category"],
                accent_hex=item["accent"],
                bg_hex=item["bg"],
                chapters=item["chapters"],
            )
            cover_bytes = render_pdf_cover_webp(pdf_bytes)

            file_id = uuid.uuid4().hex
            pdf_path = f"pdfs/{file_id}.pdf"
            cover_path = f"covers/{file_id}.webp"
            pdf_url = storage.upload_bytes(pdf_path, pdf_bytes, "application/pdf")
            cover_url = storage.upload_bytes(cover_path, cover_bytes, "image/webp")

            book = Book.objects.create(
                title=item["title"],
                author=item["author"],
                description=item["description"],
                category=categories[item["category"]],
                pdf_path=pdf_path,
                pdf_url=pdf_url,
                pdf_size_bytes=len(pdf_bytes),
                cover_path=cover_path,
                cover_url=cover_url,
                cover_is_custom=False,
                page_count=page_count,
                page_count_is_custom=False,
                allow_download=item["allow_download"],
                is_featured=item["is_featured"],
                is_published=item["is_published"],
                published_at=timezone.now() if item["is_published"] else None,
                views_count=item["views_count"],
                downloads_count=item["downloads_count"],
                created_by=admin_user,
            )
            book.tags.set([tags[name] for name in item["tags"]])
            created_books += 1
            self.stdout.write(self.style.SUCCESS(f"Seeded '{book.title}' ({page_count} pages)"))

        self.stdout.write(
            self.style.SUCCESS(
                f"Done. Categories: {len(categories)}, Tags: {len(tags)}, New books: {created_books}."
            )
        )
