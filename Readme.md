# The Reading Room — Online Flip-Book Library

A production-ready online library where anyone can browse and read PDF books with a realistic page-flip effect, and only Django administrators can upload and manage books.

## Stack

- **Backend:** Django `6.1.4` + Django REST Framework `3.18.3` + `django-cors-headers` + `django-filter`
- **Database:** Supabase Postgres, managed through Django models and migrations (`psycopg` v3)
- **File Storage:** Supabase Storage public bucket (secret key kept strictly on the backend)
- **PDF Processing:** PyMuPDF (`pymupdf`) + Pillow (validates real PDFs, extracts page count, renders WebP covers)
- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS v4 + React Router v7
- **Reader:** PDF.js (`pdfjs-dist`, bundled worker, lazy page window) + `page-flip`
- **Auth:** Django session auth (`HttpOnly` cookies + CSRF) for `is_staff` admins only

---

## Project Structure

```text
backend/
  config/             Django settings, URLs, WSGI/ASGI
  library/            Models, serializers, public/auth/admin views, throttles
    services/         Supabase/local storage adapter & PDF validation/cover tools
    management/       seed_library command
    tests/            API, permission/rate-limit/409, and upload validation tests
  manage.py
  requirements.txt
  .env.example
frontend/
  src/
    api/              Fetch + CSRF + XHR progress upload client
    components/       Layout, AdminLayout, BookCard, BookshelfRow, States
    hooks/            Theme & document title hooks
    lib/              localStorage helpers (progress, bookmarks, theme) & formatters
    pages/            Home, Browse, BookDetail, Bookmarks, Reader, NotFound
    pages/admin/      Login, Dashboard, Books table, Book form, Categories & Tags
  index.html
  vite.config.ts
  .env.example
```

---

## Local Setup

### 1. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

For quick local development **without** Supabase yet, keep `DATABASE_URL=` blank and set `USE_LOCAL_STORAGE=True` in `backend/.env`:

```bash
python manage.py migrate
python manage.py createsuperuser
python manage.py seed_library    # Generates 7 real sample PDFs with auto-rendered covers
python manage.py runserver
```

Run the test suite:

```bash
DJANGO_DEBUG=True USE_LOCAL_STORAGE=True python manage.py test library
```

### 2. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Visit `http://localhost:5173`. Vite proxies `/api` and `/media` to `http://127.0.0.1:8000` automatically.

- **Visitor catalog:** `/`
- **Flip reader:** `/read/<slug>`
- **Bookmarks:** `/bookmarks`
- **Admin desk:** `/admin` (or click the small **Admin** link in the header)

---

## Supabase Setup (Database + Storage)

1. **Create a Supabase project.**
2. **Database URL:** In Supabase Dashboard → **Connect** (or Project Settings → Database):
   - Use **Session pooler (port `5432`)** for running `python manage.py migrate`.
   - You can use **Transaction pooler (port `6543`)** at runtime if you set `DB_DISABLE_SERVER_SIDE_CURSORS=True` in `backend/.env`.
   - Paste the URI into `DATABASE_URL` in `backend/.env` (URL-encode special characters in your password).
3. **Storage bucket:** In Supabase Dashboard → **Storage**:
   - Create a bucket named `books` (or match `SUPABASE_STORAGE_BUCKET`).
   - Enable **Public bucket** so visitors can read PDFs and cover images directly from public URLs.
   - Ensure the bucket allows CORS `GET`/`HEAD` requests from your frontend origin so PDF.js range requests work seamlessly in browsers.
4. **Secret key (backend only!):**
   - Copy your project URL into `SUPABASE_URL`.
   - Copy your **Secret key** (`sb_secret_...`, or legacy `service_role` key) into `SUPABASE_SECRET_KEY`.
   - Set `USE_LOCAL_STORAGE=False`.
   - **Never** place the secret key in `frontend/.env` or any `VITE_` variable.
5. **Run migrations & seed:**
   ```bash
   cd backend
   python manage.py migrate
   python manage.py createsuperuser
   python manage.py seed_library   # Optional sample books uploaded to Supabase Storage
   ```
6. **Lock down Supabase Data API on Django tables:** If you previously ran the old `setup.sql`, drop/replace the prototype `books` table policies and ensure the public `anon` role cannot insert, update, or delete Django-managed tables (`library_book`, `library_category`, `library_tag`, `auth_*`).

---

## Security & Production Deployment

### Backend (Render, Railway, Fly.io, VPS, etc.)
Set these environment variables:
- `DJANGO_DEBUG=False`
- `DJANGO_SECRET_KEY=<long random secret>`
- `DJANGO_ALLOWED_HOSTS=api.yourdomain.com`
- `DATABASE_URL=<Supabase Postgres URI>`
- `SUPABASE_URL=...`
- `SUPABASE_SECRET_KEY=sb_secret_...`
- `SUPABASE_STORAGE_BUCKET=books`
- `CORS_ALLOWED_ORIGINS=https://library.yourdomain.com`
- `CSRF_TRUSTED_ORIGINS=https://library.yourdomain.com`
- `COOKIE_CROSS_SITE=True` (only if frontend & backend are on different domains; keeping both under the same parent site / reverse proxy with `COOKIE_CROSS_SITE=False` is strongly recommended)
- `MAX_PDF_UPLOAD_MB=50`
- `THROTTLE_ANON_RATE=60/minute`
- `THROTTLE_LOGIN_RATE=5/minute`
- `THROTTLE_EVENT_RATE=30/minute`

Build & start commands:
```bash
pip install -r requirements.txt
python manage.py collectstatic --noinput
python manage.py migrate
gunicorn config.wsgi:application --bind 0.0.0.0:$PORT --workers 2
```

> **Multi-worker throttling note:** In production with multiple workers/replicas, swap `CACHES` in `backend/config/settings.py` from `LocMemCache` to Redis so rate-limit counters are shared across all workers.

### Frontend (Vercel, Netlify, Cloudflare Pages)
- **Root directory:** `frontend`
- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment variables:**
  - `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1` (or `/api/v1` if proxied on the same origin)
  - `VITE_SITE_NAME=The Reading Room`
- Add a SPA rewrite rule so all non-asset routes serve `index.html` (included below for Vercel/Netlify if needed).

### Note on Download Protection
When **Allow download** is toggled off for a book, the backend rejects `POST /api/v1/books/<slug>/download/` with `403` and the UI hides the Download button. Because PDFs are hosted in a public Supabase Storage bucket for direct browser reading with PDF.js, technical copying by a determined visitor cannot be strictly prevented.
