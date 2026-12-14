/**
 * The Learn course: the world in 24 small groups, each held together by one
 * memory story (a sentence, an acronym or a picture) that runs across the
 * map. A group's countries are taught in the order its story names them.
 * Country ids are ISO 3166-1 alpha-3, as in the country table. Plain data
 * with no app imports, so the map data script (scripts/build-map-data.ts)
 * can read it too.
 *
 * The stories come from teachers' and learners' tricks: eveRide's map
 * mnemonics, Rob Cockerham's Africa snake, the "CAM go buy HEN" and Asian
 * boxer sentences, and acronyms such as MALE and "No Soup For Russia".
 */

export type LearnContinent = 'Africa' | 'Asia' | 'Europe' | 'N. America' | 'S. America' | 'Oceania';

export interface LearnRegion {
  id: string;
  name: string;
  continent: LearnContinent;
  /** The group's memory story, shown when its lessons start. May contain <b>. */
  story: string;
  /** Country ids, in teaching order: the order the story names them. */
  countries: readonly string[];
}

export const REGIONS: readonly LearnRegion[] = [
  {
    id: 'south-america',
    name: 'South America',
    continent: 'S. America',
    story:
      'Big <b>B</b>razil, with <b>U</b>ruguay <b>u</b>nder it and the <b>P</b>araguay parachute beside it. Pirate <b>Arge</b> takes <b>Tina</b> to <b>Chili’s</b> for a <b>bowl of ivia</b>. Up the west coast: a sideways <b>P</b>, the <b>equator</b>, a <b>bee</b> and a <b>whale’s tail</b>. On top, a <b>sandwich</b>.',
    countries: ['BRA', 'URY', 'PRY', 'ARG', 'CHL', 'BOL', 'PER', 'ECU', 'COL', 'VEN', 'GUY', 'SUR'],
  },
  {
    id: 'north-central-america',
    name: 'North & Central America',
    continent: 'N. America',
    story:
      'North to south: <b>CAM go buy HEN, Costa Penny</b>. Canada, America, Mexico; Guatemala, Belize; Honduras, El Salvador, Nicaragua; Costa Rica, Panama. Central America is a <b>little dog</b>, from its head (Guatemala) to its tail.',
    countries: ['CAN', 'USA', 'MEX', 'GTM', 'BLZ', 'HND', 'SLV', 'NIC', 'CRI', 'PAN'],
  },
  {
    id: 'caribbean',
    name: 'Caribbean · Big Islands',
    continent: 'N. America',
    story:
      'Mexico the <b>seal</b> stares at <b>Cuba</b>, puzzled that it isn’t a cube. Below, <b>Jamaica</b>’n me crazy. The seal watches its <b>HD</b> TV: <b>H</b>aiti and the <b>D</b>ominican Republic. The <b>Bahamas</b> are scattered above.',
    countries: ['CUB', 'JAM', 'HTI', 'DOM', 'BHS'],
  },
  {
    id: 'lesser-antilles',
    name: 'Caribbean · Island Chain',
    continent: 'N. America',
    story:
      'Down the chain, north to south: <b>K</b>ids <b>A</b>nd <b>D</b>ogs <b>L</b>ove <b>V</b>ery <b>B</b>ig <b>G</b>reen <b>T</b>rees. St. Kitts, Antigua, Dominica, St. Lucia, St. Vincent, Barbados (out east), Grenada, Trinidad.',
    countries: ['KNA', 'ATG', 'DMA', 'LCA', 'VCT', 'BRB', 'GRD', 'TTO'],
  },
  {
    id: 'southern-europe',
    name: 'Southern Europe',
    continent: 'Europe',
    story:
      'Tugal’s <b>Italian boot</b> is so <b>F</b>ancy (France) she <b>Switch</b>es them (Switzerland) onto the wrong feet, <b>Spain</b>s her ankle and limps to the <b>port</b> (Portugal). Five tiny countries hide around them.',
    countries: ['ITA', 'FRA', 'CHE', 'ESP', 'PRT', 'AND', 'MCO', 'SMR', 'VAT', 'MLT'],
  },
  {
    id: 'western-europe',
    name: 'Western Europe',
    continent: 'Europe',
    story:
      'Wendy flies from the <b>UK</b> (with Ireland on the left: <b>I before U</b>) to <b>Never-land</b>. Hungry <b>Germany</b> eats <b>Belgian waffles</b> and <b>Lucky Charms</b>. Down the coast: <b>N-B-L</b>, nimble, Netherlands, Belgium, Luxembourg.',
    countries: ['GBR', 'IRL', 'ISL', 'DEU', 'DNK', 'NLD', 'BEL', 'LUX'],
  },
  {
    id: 'central-eastern-europe',
    name: 'Central & Eastern Europe',
    continent: 'Europe',
    story:
      '<b>P after G</b>: Poland east of Germany. <b>Czecho-Slovakia</b> split left to right. Germany is <b>Awesomely Hungry</b>: Austria, then Hungary. Then east to <b>UK-crane</b>, little <b>Mold-over</b> and Dracula’s <b>Romania</b>.',
    countries: ['POL', 'CZE', 'SVK', 'AUT', 'LIE', 'HUN', 'UKR', 'MDA', 'ROU'],
  },
  {
    id: 'northern-europe',
    name: 'Northern Europe',
    continent: 'Europe',
    story:
      'West to east: <b>No Soup For Russia</b>. Norway, Sweden, Finland, Russia. The Baltics go <b>alphabetically</b> down: <b>E</b>stonia, <b>L</b>atvia, <b>Li</b>thuania. <b>Bela-rus</b>, “white Russia”, sits beside Russia.',
    countries: ['NOR', 'SWE', 'FIN', 'RUS', 'EST', 'LVA', 'LTU', 'BLR'],
  },
  {
    id: 'balkans',
    name: 'The Balkans',
    continent: 'Europe',
    story:
      'Down the coast: <b>Slow Crow Ba-Ma</b>. Slovenia, Croatia, Bosnia, Montenegro. Then <b>Albus Mac</b> (Albania, Macedonia) and a <b>grease spill</b> at the bottom (Greece). Inland: Serbia, Kosovo below it, and Bulgaria’s <b>bulge</b> on the Black Sea.',
    countries: ['SVN', 'HRV', 'BIH', 'MNE', 'ALB', 'MKD', 'GRC', 'SRB', 'XKX', 'BGR'],
  },
  {
    id: 'levant-turkey',
    name: 'Turkey & the Middle East',
    continent: 'Asia',
    story:
      'Start at the <b>turkey</b> leg. Under it, <b>S</b>yria curls like an S. On the coast, <b>Leb-on-Israel</b>: Lebanon sits on Israel. Then Jordan inland, and <b>I rock, I ran</b>: Iraq, then Iran beyond it.',
    countries: ['TUR', 'CYP', 'SYR', 'LBN', 'ISR', 'PSE', 'JOR', 'IRQ', 'IRN'],
  },
  {
    id: 'arabia',
    name: 'Arabia',
    continent: 'Asia',
    story:
      'Saudi Arabia fills the peninsula. Along the bottom, <b>Yo</b>: Yemen, then Oman. Up the Gulf: the UAE, <b>Qatar</b> the guitar with <b>Bah-rain</b> dripping on it, and <b>Kuwait</b> in the armpit at the top.',
    countries: ['SAU', 'YEM', 'OMN', 'ARE', 'QAT', 'BHR', 'KWT'],
  },
  {
    id: 'north-africa',
    name: 'North Africa',
    continent: 'Africa',
    story: 'Across the top they spell <b>MALE</b>: Morocco, Algeria, Libya, Egypt. <b>Tunisia</b> is a tuning fork stuck in between.',
    countries: ['MAR', 'DZA', 'LBY', 'EGY', 'TUN'],
  },
  {
    id: 'west-africa-coast',
    name: 'West Africa · The Snake',
    continent: 'Africa',
    story:
      'The coast is a <b>snake</b>. Its head is <b>Scene-girl</b> (Senegal), with <b>Gambia</b> in her mouth. She swallowed two guinea pigs, <b>Guinea-B</b> and <b>Guinea</b>; one got <b>free</b> (Liberia). She slid past <b>Lion Mountain</b> (Sierra Leone).',
    countries: ['SEN', 'GMB', 'GNB', 'GIN', 'SLE', 'LBR', 'MRT', 'CPV'],
  },
  {
    id: 'west-africa-interior',
    name: 'West Africa · Gulf of Guinea',
    continent: 'Africa',
    story:
      'The snake rolled in <b>ivory</b>, then dodged two airports, <b>Gone</b> and <b>To-go</b>, and ends at <b>Benin</b>. Next, <b>Nigeria</b> with <b>Niger</b> on its shoulder. Inland, <b>Mali</b> rides the snake’s back and its old <b>B.F.</b> (Burkina Faso) is inside it.',
    countries: ['CIV', 'GHA', 'TGO', 'BEN', 'NGA', 'NER', 'MLI', 'BFA'],
  },
  {
    id: 'central-africa',
    name: 'Central Africa',
    continent: 'Africa',
    story:
      'Nigeria’s buddy <b>Cameron</b>. In the corner, a band: a <b>guinea pig</b>, a singer who <b>gabs on</b>, and a <b>conga</b> player. Behind them, the giant <b>DR Congo</b>; above, <b>Chad</b> in his <b>CAR</b>.',
    countries: ['CMR', 'GNQ', 'GAB', 'COG', 'COD', 'CAF', 'TCD', 'STP'],
  },
  {
    id: 'east-africa',
    name: 'The Horn & East Africa',
    continent: 'Africa',
    story:
      'From Egypt down the Red Sea: <b>Every Sailor Eventually Starts Eating Damp Sandwiches</b>. Egypt, Sudan, Eritrea, South Sudan, Ethiopia, Djibouti, Somalia. Then <b>Kenya</b>, the five-pointed star, and <b>Uganda</b> beside it.',
    countries: ['SDN', 'ERI', 'SSD', 'ETH', 'DJI', 'SOM', 'KEN', 'UGA'],
  },
  {
    id: 'z-land',
    name: 'East Africa · Z-land',
    continent: 'Africa',
    story:
      'The <b>Z</b> countries, clockwise: a <b>tan Mozart</b> plays <b>Zim-Zam</b>. Tanzania, Mozambique, Zimbabwe, Zambia. <b>Malawi</b> is the lake in the middle. Above Tanzania, <b>R over B</b>: Rwanda, then Burundi.',
    countries: ['TZA', 'MOZ', 'ZWE', 'ZMB', 'MWI', 'RWA', 'BDI'],
  },
  {
    id: 'southern-africa',
    name: 'Southern Africa',
    continent: 'Africa',
    story:
      'Round the south: <b>All Nugget Brokers Sell Lovely Stones</b>. Angola, Namibia, Botswana, South Africa, Lesotho, eSwatini. Offshore: <b>Madagascar</b>, Comoros in a <b>row</b> beside it, Maurice the lemur’s <b>Mauritius</b>, and the <b>seashell</b> Seychelles.',
    countries: ['AGO', 'NAM', 'BWA', 'ZAF', 'LSO', 'SWZ', 'MDG', 'COM', 'MUS', 'SYC'],
  },
  {
    id: 'caucasus-central-asia',
    name: 'Caucasus & Central Asia',
    continent: 'Asia',
    story:
      'The turkey’s head is named <b>Georgia</b>; its <b>arm</b> waves <b>bye, John</b> (Armenia, Azerbaijan). Then the <b>Stan brothers</b>: big Kazakh and Uzbek, <b>Turk</b>men nearest Turkey, and little Kyrg and Taj in the mountains.',
    countries: ['GEO', 'ARM', 'AZE', 'KAZ', 'UZB', 'TKM', 'KGZ', 'TJK'],
  },
  {
    id: 'south-asia',
    name: 'South Asia',
    continent: 'Asia',
    story:
      'India is the big triangle. <b>Pack</b> in Pakistan, with Afghanistan above. A cat <b>meows and bangs for a dish of butter before a nap</b>: Myanmar, Bangladesh, Bhutan, Nepal, east to west. Then <b>Sri Lanka</b>’s teardrop, where <b>ma dives</b>.',
    countries: ['IND', 'PAK', 'AFG', 'MMR', 'BGD', 'BTN', 'NPL', 'LKA', 'MDV'],
  },
  {
    id: 'east-asia',
    name: 'East Asia',
    continent: 'Asia',
    story:
      'A Russian boxer who loves <b>Mongolian</b> beef <b>KO</b>s twice (the Koreas) a big <b>chicken</b> (China) with a <b>jab</b> (Japan), and it spits out a <b>Taiwan</b>ese dumpling.',
    countries: ['MNG', 'PRK', 'KOR', 'CHN', 'JPN', 'TWN'],
  },
  {
    id: 'southeast-asia',
    name: 'Southeast Asia',
    continent: 'Asia',
    story:
      '<b>Philip</b> is <b>indoors</b>. He’s a <b>male singer</b>, <b>brewing Vietnamese</b> tea and cooking <b>lamb combined with thyme</b>. <b>Timon</b> waves from the far east end.',
    countries: ['PHL', 'IDN', 'MYS', 'SGP', 'BRN', 'VNM', 'LAO', 'KHM', 'THA', 'TLS'],
  },
  {
    id: 'australasia-melanesia',
    name: 'Australia & Melanesia',
    continent: 'Oceania',
    story:
      'Australia, with New Zealand to its southeast. Then hop east through the islands above it, each smaller than the last: <b>Papua New Guinea, Solomons, Vanuatu, Fiji</b>.',
    countries: ['AUS', 'NZL', 'PNG', 'SLB', 'VUT', 'FJI'],
  },
  {
    id: 'micronesia-polynesia',
    name: 'Pacific Islands',
    continent: 'Oceania',
    story:
      'Three rows. Along the top, west to east: <b>Pa-Mi-Ma</b> (Palau, Micronesia, Marshall). On the equator: <b>Nauru</b> and wide <b>Kiribati</b>. Below: <b>Tuvalu, Samoa, Tonga</b>.',
    countries: ['PLW', 'FSM', 'MHL', 'NRU', 'KIR', 'TUV', 'WSM', 'TON'],
  },
];

/** The default route for a first-time learner: build outward, easy first, scattered islands last. */
export const LEARNING_PATH: readonly string[] = [
  'south-america',
  'north-central-america',
  'caribbean',
  'lesser-antilles',
  'southern-europe',
  'western-europe',
  'central-eastern-europe',
  'northern-europe',
  'balkans',
  'levant-turkey',
  'arabia',
  'north-africa',
  'west-africa-coast',
  'west-africa-interior',
  'central-africa',
  'east-africa',
  'z-land',
  'southern-africa',
  'caucasus-central-asia',
  'south-asia',
  'east-asia',
  'southeast-asia',
  'australasia-melanesia',
  'micronesia-polynesia',
];

/** Regions that face each other across water, so "next to" still means something for islands. */
export const ACROSS_WATER: readonly (readonly [string, string])[] = [
  ['caribbean', 'north-central-america'],
  ['caribbean', 'lesser-antilles'],
  ['lesser-antilles', 'south-america'],
  ['southern-europe', 'north-africa'],
  ['northern-europe', 'western-europe'],
  ['southeast-asia', 'australasia-melanesia'],
  ['micronesia-polynesia', 'australasia-melanesia'],
  ['micronesia-polynesia', 'southeast-asia'],
  ['east-africa', 'arabia'],
  ['southern-africa', 'z-land'],
];

/** Continents in the order the course card lists them. */
export const CONTINENT_ORDER: readonly LearnContinent[] = ['S. America', 'N. America', 'Europe', 'Africa', 'Asia', 'Oceania'];

/** Continent names spelled out, for headings. */
export const CONTINENT_NAMES: Record<LearnContinent, string> = {
  'S. America': 'South America',
  'N. America': 'North America',
  Europe: 'Europe',
  Africa: 'Africa',
  Asia: 'Asia',
  Oceania: 'Oceania',
};

/** Shorter names for map labels, where the full name is long. */
export const LABEL_NAMES: Record<string, string> = {
  USA: 'United States',
  BIH: 'Bosnia & Herz.',
  ARE: 'UAE',
  CAF: 'Central African Rep.',
  TTO: 'Trinidad & Tobago',
  STP: 'São Tomé & Príncipe',
  VCT: 'St. Vincent',
  ATG: 'Antigua',
  KNA: 'St. Kitts',
};

/**
 * What a close-up of one country frames, as [[west, south], [east, north]].
 * For countries whose whole shape would zoom the view out too far.
 * Kiribati keeps its western groups, which are on this side of the map's edge.
 */
export const FOCUS_BOX: Record<string, [[number, number], [number, number]]> = {
  USA: [[-125, 24], [-67, 49]],
  RUS: [[28, 43], [60, 70]],
  KIR: [[169, -5], [-170, 4]],
};

/** Archipelagos whose biggest island is not the country: their close-ups frame every island. */
export const FOCUS_WHOLE = new Set(['IDN', 'PHL', 'JPN', 'MYS', 'NZL', 'PNG', 'SLB', 'VUT', 'FJI']);

/** Map labels moved off the label point (screen pixels), where the neighbors crowd them. */
export const LABEL_NUDGE: Record<string, [number, number]> = {
  CHL: [-30, -34],
  ARG: [8, 6],
  GUY: [-14, -8],
  SUR: [14, 8],
};
