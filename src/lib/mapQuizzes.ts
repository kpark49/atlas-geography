/** The quiz's continent pages, such as /africa-map-quiz: one per continent, for people searching for that quiz. */
import type { Continent } from '#lib/countries.ts';
import { regionSize } from '#lib/games/regions.ts';

export interface ContinentQuiz {
  /** The first part of the page's path: /{slug}-map-quiz. */
  slug: string;
  continent: Continent;
  /** The continent's name written out, for titles. */
  name: string;
  /** How many playable countries the quiz asks. */
  size: number;
}

const NAMES: [slug: string, continent: Continent, name: string][] = [
  ['africa', 'Africa', 'Africa'],
  ['asia', 'Asia', 'Asia'],
  ['europe', 'Europe', 'Europe'],
  ['north-america', 'N. America', 'North America'],
  ['south-america', 'S. America', 'South America'],
  ['oceania', 'Oceania', 'Oceania'],
];

export const CONTINENT_QUIZZES: readonly ContinentQuiz[] = NAMES.map(([slug, continent, name]) => ({
  slug,
  continent,
  name,
  size: regionSize(continent),
}));

export const continentQuizPath = (quiz: ContinentQuiz): string => `/${quiz.slug}-map-quiz`;
