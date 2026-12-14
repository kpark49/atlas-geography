/** Light, dark or follow the device (Auto), applied as the `dark` class on <html>. */
import type { ThemeName } from '#lib/map/palette.ts';
import type { ThemeChoice } from './settings';

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

export function resolveTheme(choice: ThemeChoice): ThemeName {
  if (choice === 'auto') return darkQuery().matches ? 'dark' : 'light';
  return choice;
}

/** Apply a choice to the page and return the theme now showing. */
export function applyTheme(choice: ThemeChoice): ThemeName {
  const theme = resolveTheme(choice);
  document.documentElement.classList.toggle('dark', theme === 'dark');
  return theme;
}

/** Call `onChange` whenever the device switches between light and dark. Returns a stop function. */
export function watchDeviceTheme(onChange: () => void): () => void {
  const query = darkQuery();
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
