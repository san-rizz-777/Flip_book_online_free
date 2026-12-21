import { useEffect } from 'react';

const SITE_NAME = import.meta.env.VITE_SITE_NAME || 'The Reading Room';

export function useDocumentTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} — ${SITE_NAME}` : `${SITE_NAME} — Online Library`;
  }, [title]);
}
