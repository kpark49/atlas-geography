/**
 * Countries ranked by how well known they are, for the 50 and 100 levels.
 *
 * Hand-made: a blend of size, population, economic and cultural weight, and
 * how often a country is in the news or taught in school. Only the first 100
 * matter; the rest of the world is in "All".
 */
export const FAME_RANKING: readonly string[] = [
  // 1-50
  'USA', 'CHN', 'RUS', 'CAN', 'BRA', 'AUS', 'IND', 'GBR', 'FRA', 'DEU',
  'JPN', 'MEX', 'ITA', 'ESP', 'EGY', 'ARG', 'ZAF', 'KOR', 'TUR', 'SAU',
  'IDN', 'IRN', 'IRQ', 'ISR', 'GRC', 'PRT', 'NGA', 'KEN', 'PAK', 'AFG',
  'UKR', 'POL', 'SWE', 'NOR', 'NZL', 'CHL', 'PER', 'COL', 'CUB', 'THA',
  'VNM', 'PHL', 'PRK', 'IRL', 'NLD', 'CHE', 'MAR', 'ETH', 'MNG', 'KAZ',
  // 51-100
  'VEN', 'FIN', 'DNK', 'AUT', 'BEL', 'ISL', 'SYR', 'JAM', 'MYS', 'SGP',
  'NPL', 'LKA', 'BGD', 'MDG', 'COD', 'DZA', 'LBY', 'SDN', 'SOM', 'GHA',
  'TZA', 'UGA', 'ARE', 'QAT', 'JOR', 'LBN', 'HUN', 'CZE', 'ROU', 'HRV',
  'SRB', 'BOL', 'ECU', 'URY', 'PRY', 'PAN', 'CRI', 'HTI', 'DOM', 'PNG',
  'FJI', 'MMR', 'KHM', 'TWN', 'YEM', 'OMN', 'KWT', 'TUN', 'ZWE', 'BGR',
];

export type Level = 'Top50' | 'Top100' | 'All';
export const LEVELS: readonly Level[] = ['Top50', 'Top100', 'All'];
export const LEVEL_SIZE: Record<Level, number> = { Top50: 50, Top100: 100, All: Infinity };

const RANK = new Map(FAME_RANKING.map((id, i) => [id, i]));

/** Whether a country is in a level's set. */
export function inLevel(id: string, level: Level): boolean {
  return level === 'All' || (RANK.get(id) ?? Infinity) < LEVEL_SIZE[level];
}
