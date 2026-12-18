/**
 * The one theme for the whole site. Every control that changes it (the
 * header's toggle, Learn's panel, the quiz settings) goes through here, and
 * the map apps read `themeState.name` to repaint their canvases.
 */
import type { ThemeName } from '#lib/map/palette.ts';
import { store } from './storage';
import { appSettingsSchema, type ThemeChoice } from './settings';
import { applyTheme, watchDeviceTheme } from './theme';

export const themeState = $state<{ choice: ThemeChoice; name: ThemeName }>({ choice: 'auto', name: 'light' });

let started = false;

/**
 * Read the saved choice and start following the device while it is Auto.
 * Safe to call from every page: only the first call does anything.
 */
export function startTheme(): void {
  if (started) return;
  started = true;
  // app.html has already applied the saved theme before first paint.
  themeState.name = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  void store.load(appSettingsSchema).then((saved) => {
    themeState.choice = saved.theme;
    themeState.name = applyTheme(saved.theme);
  });
  watchDeviceTheme(() => {
    if (themeState.choice === 'auto') themeState.name = applyTheme('auto');
  });
}

export function setThemeChoice(choice: ThemeChoice): void {
  themeState.choice = choice;
  themeState.name = applyTheme(choice);
  void store.save(appSettingsSchema, { theme: choice });
}

/** Switch to the other theme, saved as a fixed choice. */
export function toggleTheme(): void {
  setThemeChoice(themeState.name === 'dark' ? 'light' : 'dark');
}
