/**
 * The quizzes' own pages for one part of the world, such as /africa-map-quiz
 * or /middle-east-flag-quiz: a map quiz and a flag quiz per continent and
 * per smaller region, for people searching for that quiz.
 */
import { regionSize, type RegionChip } from '#lib/games/regions.ts';

export interface MapQuiz {
  /** The first part of the page's path: /{slug}-map-quiz. */
  slug: string;
  /** The regions a round asks. */
  regions: RegionChip[];
  /** The region's name, for titles: "Middle East". */
  name: string;
  /** The name inside a sentence: "the Middle East". */
  inSentence: string;
  kind: 'continent' | 'region';
  /** How many playable countries the quiz asks. */
  size: number;
}

const QUIZZES: [slug: string, region: RegionChip | RegionChip[], name: string, kind: MapQuiz['kind'], inSentence?: string][] = [
  ['africa', 'Africa', 'Africa', 'continent'],
  ['asia', 'Asia', 'Asia', 'continent'],
  ['europe', 'Europe', 'Europe', 'continent'],
  ['north-america', 'N. America', 'North America', 'continent'],
  ['south-america', 'S. America', 'South America', 'continent'],
  ['oceania', 'Oceania', 'Oceania', 'continent'],
  ['americas', ['N. America', 'S. America'], 'The Americas', 'region', 'the Americas'],
  ['caribbean', 'Caribbean', 'Caribbean', 'region', 'the Caribbean'],
  ['central-america', 'Central America', 'Central America', 'region'],
  ['middle-east', 'Middle East', 'Middle East', 'region', 'the Middle East'],
  ['east-asia', 'East Asia', 'East Asia', 'region'],
  ['southeast-asia', 'Southeast Asia', 'Southeast Asia', 'region'],
  ['south-asia', 'South Asia', 'South Asia', 'region'],
  ['central-asia', 'Central Asia', 'Central Asia', 'region'],
  ['balkans', 'Balkans', 'Balkans', 'region', 'the Balkans'],
  ['nordic-countries', 'Nordic', 'Nordic Countries', 'region', 'the Nordic region'],
  ['west-africa', 'West Africa', 'West Africa', 'region'],
  ['east-africa', 'East Africa', 'East Africa', 'region'],
  ['southern-africa', 'Southern Africa', 'Southern Africa', 'region'],
  ['pacific-islands', 'Pacific Islands', 'Pacific Islands', 'region', 'the Pacific Islands'],
];

export const MAP_QUIZZES: readonly MapQuiz[] = QUIZZES.map(([slug, region, name, kind, inSentence]) => ({
  slug,
  regions: Array.isArray(region) ? region : [region],
  name,
  inSentence: inSentence ?? name,
  kind,
  size: (Array.isArray(region) ? region : [region]).reduce((sum, r) => sum + regionSize(r), 0),
}));

export const mapQuizPath = (quiz: MapQuiz): string => `/${quiz.slug}-map-quiz`;
export const flagQuizPath = (quiz: MapQuiz): string => `/${quiz.slug}-flag-quiz`;

/**
 * How the home page's index groups the quizzes: each part of the world with the
 * smaller regions inside it, so every quiz has one obvious place. Slugs only.
 */
export const QUIZ_GROUPS: readonly { slug: string; within: readonly string[] }[] = [
  { slug: 'africa', within: ['west-africa', 'east-africa', 'southern-africa'] },
  { slug: 'americas', within: ['north-america', 'south-america', 'central-america', 'caribbean'] },
  { slug: 'asia', within: ['middle-east', 'east-asia', 'southeast-asia', 'south-asia', 'central-asia'] },
  { slug: 'europe', within: ['balkans', 'nordic-countries'] },
  { slug: 'oceania', within: ['pacific-islands'] },
];

export const quizBySlug = (slug: string): MapQuiz => {
  const quiz = MAP_QUIZZES.find((q) => q.slug === slug);
  if (!quiz) throw new Error(`No map quiz with slug ${slug}`);
  return quiz;
};
