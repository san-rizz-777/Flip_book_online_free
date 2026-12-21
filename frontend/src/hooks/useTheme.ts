import { useEffect, useState } from 'react';
import { getThemePreference, setThemePreference, type ThemePreference } from '../lib/storage';

function applyTheme(pref: ThemePreference) {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const shouldDark = pref === 'dark' || (pref === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', shouldDark);
}

export function useTheme() {
  const [preference, setPreference] = useState<ThemePreference>(() => getThemePreference());
  const [isDark, setIsDark] = useState<boolean>(() =>
    document.documentElement.classList.contains('dark'),
  );

  useEffect(() => {
    applyTheme(preference);
    setThemePreference(preference);
    setIsDark(document.documentElement.classList.contains('dark'));

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (preference === 'system') {
        applyTheme('system');
        setIsDark(document.documentElement.classList.contains('dark'));
      }
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [preference]);

  const toggleTheme = () => {
    setPreference((prev) => {
      if (prev === 'dark') return 'light';
      if (prev === 'light') return 'dark';
      return document.documentElement.classList.contains('dark') ? 'light' : 'dark';
    });
  };

  return { preference, setPreference, isDark, toggleTheme };
}
