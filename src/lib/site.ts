/**
 * Facts about the site as a whole, for search engines and link previews.
 * SITE_URL is the one place the site's address is written: change it here
 * when Atlas moves to its own domain.
 */
import { CONTINENT_QUIZZES, continentQuizPath } from './continentQuizzes.ts';

export const SITE_URL = 'https://atlas-geography-4t7.pages.dev';
export const SITE_NAME = 'Atlas';

/** Every page search engines should know about, for the sitemap. */
export const PAGES: readonly string[] = ['/', '/learn', '/world-map-quiz', ...CONTINENT_QUIZZES.map(continentQuizPath)];

/** The full address of a page on this site. */
export const absolute = (path: string): string => new URL(path, SITE_URL).href;
