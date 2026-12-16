import { MAP_QUIZZES } from '#lib/mapQuizzes.ts';
import { regionCountries } from '#lib/games/regions.ts';
import { COUNTRIES } from '#lib/countries.ts';

/**
 * The home page's smaller-region rows each show four flags. Their addresses are
 * worked out here, when the page is prerendered, so the page holds them as plain
 * lazy images: no script per flag, and nothing loads until the rows are near.
 */
const FLAG_FILES = import.meta.glob<string>('../data/flags/*.svg', { query: '?url', import: 'default', eager: true });
const ID_BY_NAME = new Map(COUNTRIES.map((c) => [c.name, c.id]));

export const load = () => ({
  regionFlags: Object.fromEntries(
    MAP_QUIZZES.filter((q) => q.kind === 'region' && q.slug !== 'americas').map((q) => [
      q.slug,
      q.regions
        .flatMap(regionCountries)
        .slice(0, 4)
        .map((name) => FLAG_FILES[`../data/flags/${ID_BY_NAME.get(name)}.svg`])
        .filter(Boolean),
    ]),
  ) as Record<string, string[]>,
});
