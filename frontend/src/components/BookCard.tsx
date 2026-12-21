import { useState } from 'react';
import { Bookmark, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { isBookBookmarked, toggleBookBookmark } from '../lib/storage';
import type { BookCard as BookCardType } from '../types/library';

interface BookCardProps {
  book: BookCardType;
  showBookmarkButton?: boolean;
}

export function BookCover({
  title,
  author,
  coverUrl,
  className = '',
}: {
  title: string;
  author: string;
  coverUrl: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!coverUrl || failed) {
    return (
      <div
        className={`book-cover-frame flex aspect-[2/3] w-full flex-col justify-between bg-gradient-to-br from-[#efe4d0] via-[#e4d5ba] to-[#d6c2a1] p-5 text-[#261c14] dark:from-[#30261e] dark:via-[#261e17] dark:to-[#1e1712] dark:text-[#efe6d8] ${className}`}
      >
        <div className="h-px w-10 bg-[var(--accent)]/60" />
        <div>
          <p className="font-display text-xl font-semibold leading-snug line-clamp-4">{title}</p>
          <p className="mt-2 font-serif-read text-xs italic opacity-80 line-clamp-2">{author}</p>
        </div>
        <div className="text-[9px] uppercase tracking-[0.2em] opacity-55">Reading Room</div>
      </div>
    );
  }

  return (
    <div className={`book-cover-frame aspect-[2/3] w-full ${className}`}>
      <img
        src={coverUrl}
        alt={`Cover of ${title} by ${author}`}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}

export function BookCard({ book, showBookmarkButton = true }: BookCardProps) {
  const [saved, setSaved] = useState(() => isBookBookmarked(book.slug));

  const handleToggleBookmark = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const next = toggleBookBookmark(book);
    setSaved(next);
  };

  return (
    <article className="group flex flex-col">
      <div className="relative">
        <Link to={`/books/${book.slug}`} className="block focus:outline-none">
          <BookCover title={book.title} author={book.author} coverUrl={book.cover_url} />
        </Link>

        {book.is_featured && (
          <span
            className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[var(--brass)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white shadow-sm"
            aria-label="Featured book"
          >
            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
            Featured
          </span>
        )}

        {showBookmarkButton && (
          <button
            type="button"
            onClick={handleToggleBookmark}
            aria-label={saved ? `Remove bookmark for ${book.title}` : `Bookmark ${book.title}`}
            aria-pressed={saved}
            className={`absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md transition-all ${
              saved
                ? 'bg-[var(--accent)] text-white shadow-md'
                : 'bg-black/40 text-white opacity-0 hover:bg-black/60 focus-visible:opacity-100 group-hover:opacity-100'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${saved ? 'fill-current' : ''}`} />
          </button>
        )}
      </div>

      <div className="mt-3.5 flex flex-1 flex-col">
        <Link
          to={`/books/${book.slug}`}
          className="font-serif-read text-[1.03rem] font-medium leading-snug text-[var(--ink)] transition-colors hover:text-[var(--accent)] line-clamp-2"
        >
          {book.title}
        </Link>
        <p className="mt-1 text-sm text-[var(--ink-muted)] line-clamp-1">{book.author}</p>
        <div className="mt-2 flex items-center justify-between text-xs text-[var(--ink-faint)]">
          <span className="truncate pr-2">{book.category.name}</span>
          <span className="shrink-0">{book.page_count} pp.</span>
        </div>
      </div>
    </article>
  );
}
