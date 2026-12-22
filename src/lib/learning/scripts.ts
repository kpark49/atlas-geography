/**
 * Written lessons: a region taught from a script, with narration, drawings,
 * retrieval after each country and cumulative practice, then a three-part
 * final assessment. A region without a script is taught by the adaptive loop
 * in course.ts alone; one with a script moves to that loop once it is finished.
 *
 * The narration here is the owner's exact wording: change it only on request.
 * This file is plain data plus types; practice.ts builds the question orders
 * and ScriptedLesson (ui/learn) plays it.
 */

/** French Guiana's id in lessons. It is asked about but is not a country, so it never enters saved progress. */
export const FRENCH_GUIANA = 'GUF';

/** A point on the flat map, in map units. */
export type MapPoint = readonly [number, number];

/** Something drawn over the map while a line is on screen (see scenes.ts). */
export type Drawing =
  /** A memory word: `big` prominent, `small` under or over it, with a line to `to` when it sits out at sea. */
  | { draw: 'word'; big: string; small?: string; above?: string; at: MapPoint; size: number; to?: string }
  /** Trace a country's border. */
  | { draw: 'trace'; id: string }
  /** Light up a second country for a moment, named. */
  | { draw: 'beside'; id: string; stay?: boolean }
  | { draw: 'arrow'; from: string; to: string }
  /** Areas written on the countries, largest first. */
  | { draw: 'sizes'; ids: readonly string[] }
  /** Pick out where these countries meet the sea. */
  | { draw: 'coast'; ids: readonly string[]; seas: readonly { name: string; at: MapPoint }[] }
  | { draw: 'andes' | 'amazon' | 'chili' | 'bowl' | 'machu-picchu' | 'equator' | 'panama' | 'france' };

export interface Beat {
  text: string;
  /** Countries highlighted during this line; the narration's `lit` when left out. */
  lit?: readonly string[];
  drawings?: readonly Drawing[];
  /** Tilt into the 3D view of the Andes. */
  terrain?: boolean;
}

export interface Narration {
  kind: 'narrate';
  title: string;
  lit?: readonly string[];
  beats: readonly Beat[];
  /** The country this introduces. */
  teaches?: string;
}

/** Find one country straight after meeting it. A hint is offered after a pause, and a miss shows it again, then asks again. */
export interface Recall {
  kind: 'recall';
  id: string;
  prompt: string;
  right: string;
  wrong: string;
  /** Shown again briefly after a miss. */
  recap: readonly Drawing[];
}

export interface PracticeQuestion {
  id: string;
  /** Asked as "Find Brazil." unless worded here. */
  prompt?: string;
}

/** Find several, in random order, with no hints or memory pictures. */
export interface Practice {
  kind: 'practice';
  name: string;
  questions: readonly PracticeQuestion[];
  /** Asked after the others, also in random order. */
  extra?: readonly PracticeQuestion[];
}

export type LessonStep = Narration | Recall | Practice;

export interface ScriptLesson {
  name: string;
  meet: readonly string[];
  steps: readonly LessonStep[];
}

export interface RegionScript {
  intro: Narration;
  assessment: Narration;
  assessed: string;
  lessons: readonly ScriptLesson[];
  feedback: {
    right: string;
    /** Said after a miss in practice. */
    reminders: Readonly<Record<string, string>>;
  };
  final: {
    locate: readonly string[];
    complete: readonly string[];
    passed: string;
    notYet: string;
    /** For "name this one": the countries most easily mistaken for each, likeliest first. */
    lookalikes: Readonly<Record<string, readonly string[]>>;
  };
}

const finds = (...ids: string[]): PracticeQuestion[] => ids.map((id) => ({ id }));
const done = (title: string, text: string): Narration => ({ kind: 'narrate', title, beats: [{ text }] });

const BIG_BRAZIL: Drawing = { draw: 'word', big: 'BIG', small: 'BRAZIL', at: [331, 277], size: 24 };
const LARGE_ENTINA: Drawing = { draw: 'word', big: 'LARGE', small: '-ENTINA', at: [365, 376], size: 13, to: 'ARG' };
const LANDLOCKED: Drawing = { draw: 'word', big: 'LANDLOCKED', at: [375, 343], size: 6.5, to: 'PRY' };
const UNDER_PARAGUAY: Drawing = { draw: 'word', big: 'UNDER', small: 'PARAGUAY', at: [365, 360], size: 11, to: 'URY' };
const EQUATOR: Drawing = { draw: 'word', big: 'EQUATOR', at: [233, 242], size: 7.5 };
const FOUR_WEST = ['CHL', 'BOL', 'PER', 'ECU'];
const NORTH = ['COL', 'VEN', 'GUY', 'SUR', FRENCH_GUIANA];
const TWELVE = ['BRA', 'ARG', 'PRY', 'URY', 'CHL', 'BOL', 'PER', 'ECU', 'COL', 'VEN', 'GUY', 'SUR'];

export const SCRIPTS: Readonly<Record<string, RegionScript>> = {
  'south-america': {
    intro: {
      kind: 'narrate',
      title: 'South America',
      lit: TWELVE,
      beats: [
        { text: 'Welcome to South America! This continent contains twelve countries and stretches from the tropical north to the cold, narrow tip of the south.' },
        { text: 'Along its western edge, you’ll find the <b>Andes Mountains</b>, the longest continental mountain range in the world.', terrain: true },
        { text: 'Across much of its northern interior lies the <b>Amazon rainforest</b>, the largest tropical rainforest on Earth.', drawings: [{ draw: 'amazon' }] },
        { text: 'Let’s learn where each country is located.' },
      ],
    },
    assessment: {
      kind: 'narrate',
      title: 'What do you know?',
      beats: [
        { text: 'Before we begin, let’s see how many countries you already recognize. You’ll be given the names of countries to locate on the map.' },
        { text: 'Don’t worry if you aren’t familiar with all of them. This is simply an opportunity to see what you already know.' },
        { text: 'If you’d prefer to skip the assessment, you can go straight to the lessons.' },
      ],
    },
    assessed: 'Great! Let’s begin learning the countries of South America.',
    lessons: [
      {
        name: 'Brazil and Argentina',
        meet: ['BRA', 'ARG'],
        steps: [
          {
            kind: 'narrate',
            title: 'Brazil',
            teaches: 'BRA',
            lit: ['BRA'],
            beats: [
              { text: 'Let’s start with the biggest country in South America: Brazil!', drawings: [{ draw: 'trace', id: 'BRA' }] },
              {
                text: 'Brazil is the largest country on the continent. It occupies a huge portion of eastern South America and borders ten other South American countries.',
                drawings: [{ draw: 'sizes', ids: ['BRA', 'ARG', 'PER', 'COL'] }],
              },
              { text: 'An easy way to remember Brazil is to think <b>BIG Brazil</b>.', drawings: [BIG_BRAZIL] },
              { text: 'When you think of Brazil, think <b>BIG</b>!', drawings: [BIG_BRAZIL] },
            ],
          },
          {
            kind: 'recall',
            id: 'BRA',
            prompt: 'Where is Brazil?',
            right: 'That’s right! Brazil is the biggest country in South America.',
            wrong: 'Not quite! Remember <b>BIG Brazil</b>. Look for the enormous country occupying much of the eastern side of the continent.',
            recap: [BIG_BRAZIL],
          },
          {
            kind: 'narrate',
            title: 'Argentina',
            teaches: 'ARG',
            lit: ['ARG'],
            beats: [
              { text: 'Next, let’s move to the second-largest country in South America: Argentina.', drawings: [{ draw: 'trace', id: 'ARG' }] },
              { text: 'Argentina occupies much of the southern portion of the continent, directly below Bolivia and Paraguay.', drawings: [{ draw: 'sizes', ids: ['BRA', 'ARG', 'PER', 'COL'] }] },
              { text: 'Here’s an easy way to remember it: think <b>LARGE Argentina</b>.', drawings: [LARGE_ENTINA] },
              { text: 'Argentina is the second-largest country in South America, so remember <b>LARGE-entINA</b>.', drawings: [LARGE_ENTINA] },
            ],
          },
          {
            kind: 'recall',
            id: 'ARG',
            prompt: 'Can you find Argentina?',
            right: 'Exactly! Argentina is the second-largest country in South America.',
            wrong: 'Not quite! Remember <b>LARGE Argentina</b>. Look toward the southern portion of the continent.',
            recap: [LARGE_ENTINA],
          },
          { kind: 'practice', name: 'Practice', questions: finds('BRA', 'ARG') },
          done('Great work!', 'You’ve learned the two largest countries in South America. Let’s move on.'),
        ],
      },
      {
        name: 'Paraguay and Uruguay',
        meet: ['PRY', 'URY'],
        steps: [
          {
            kind: 'narrate',
            title: 'Paraguay and Uruguay',
            lit: ['PRY', 'URY'],
            beats: [
              { text: 'Next, we have Paraguay and Uruguay.' },
              { text: 'These two countries are easy to confuse because their names have similar endings.', lit: ['PRY'], drawings: [{ draw: 'trace', id: 'PRY' }] },
              { text: 'However, their geographical positions are quite different.', lit: ['URY'], drawings: [{ draw: 'trace', id: 'URY' }] },
              { text: 'Let’s take a closer look.' },
            ],
          },
          {
            kind: 'narrate',
            title: 'Paraguay',
            teaches: 'PRY',
            lit: ['PRY'],
            beats: [
              { text: 'First, we have Paraguay.', drawings: [{ draw: 'trace', id: 'PRY' }] },
              {
                text: 'Paraguay is a landlocked country in the interior of South America. It sits between Brazil, Argentina, and Bolivia.',
                drawings: [
                  { draw: 'trace', id: 'PRY' },
                  { draw: 'beside', id: 'BRA' },
                  { draw: 'beside', id: 'ARG' },
                  { draw: 'beside', id: 'BOL' },
                ],
              },
              { text: 'Because it doesn’t have access to the ocean, remember Paraguay as one of the continent’s <b>landlocked</b> countries.', drawings: [LANDLOCKED] },
            ],
          },
          {
            kind: 'narrate',
            title: 'Uruguay',
            teaches: 'URY',
            lit: ['URY'],
            beats: [
              { text: 'Now, just southeast of Paraguay, we have Uruguay.', drawings: [{ draw: 'beside', id: 'PRY' }, { draw: 'arrow', from: 'PRY', to: 'URY' }] },
              { text: 'Unlike Paraguay, Uruguay has an Atlantic coastline.', drawings: [{ draw: 'coast', ids: ['URY'], seas: [{ name: 'Atlantic Ocean', at: [365, 365] }] }] },
              { text: 'Here’s an easy way to distinguish the two: Uruguay is <b>UNDER</b> Paraguay.', drawings: [UNDER_PARAGUAY, { draw: 'beside', id: 'PRY', stay: true }] },
              { text: 'Think of Uruguay as sitting below Paraguay, toward the southeastern coast.', drawings: [UNDER_PARAGUAY, { draw: 'beside', id: 'PRY', stay: true }] },
            ],
          },
          { kind: 'practice', name: 'Tell them apart', questions: finds('URY', 'PRY', 'BRA', 'PRY', 'ARG', 'URY') },
          done('Excellent!', 'You’ve now learned four countries. Let’s move west and explore the countries along the Andes.'),
        ],
      },
      {
        name: 'Along the Andes',
        meet: FOUR_WEST,
        steps: [
          {
            kind: 'narrate',
            title: 'Along the Andes',
            lit: FOUR_WEST,
            beats: [
              { text: 'Next, we’re moving to the western side of South America.' },
              { text: 'These four countries are located along or near the <b>Andes Mountains</b> and the Pacific coast.', terrain: true },
              { text: 'Let’s learn how to distinguish them, starting in the south and working our way north.' },
            ],
          },
          {
            kind: 'narrate',
            title: 'Chile',
            teaches: 'CHL',
            lit: ['CHL'],
            beats: [
              { text: 'First, we have Chile.', drawings: [{ draw: 'trace', id: 'CHL' }] },
              { text: 'Chile is an incredibly long and narrow country stretching along the western edge of South America.', drawings: [{ draw: 'trace', id: 'CHL' }] },
              { text: 'To remember its shape, imagine a <b>long, red, dried chili pepper</b>.', drawings: [{ draw: 'chili' }] },
              { text: 'Chile looks like a chili! That’s an easy way to remember it.' },
            ],
          },
          {
            kind: 'narrate',
            title: 'Bolivia',
            teaches: 'BOL',
            lit: ['BOL'],
            beats: [
              { text: 'Moving north and slightly east, we have Bolivia.', drawings: [{ draw: 'trace', id: 'BOL' }] },
              { text: 'Bolivia is a landlocked country located in the western interior of South America.', drawings: [{ draw: 'trace', id: 'BOL' }] },
              { text: 'To remember its location, imagine a <b>round bowl</b> sitting over the country.', drawings: [{ draw: 'bowl' }] },
              { text: 'Think <b>BOWL-ivia</b>!', drawings: [{ draw: 'bowl' }, { draw: 'word', big: 'BOWLivia', at: [256, 328], size: 9 }] },
            ],
          },
          {
            kind: 'narrate',
            title: 'Peru',
            teaches: 'PER',
            lit: ['PER'],
            beats: [
              { text: 'Next, we have Peru.', drawings: [{ draw: 'trace', id: 'PER' }] },
              { text: 'Peru is home to <b>Machu Picchu</b>, an ancient Inca citadel built high in the Andes Mountains.', drawings: [{ draw: 'machu-picchu' }] },
              { text: 'To remember Peru, picture Machu Picchu perched on top of a mountain ridge.', terrain: true },
              { text: 'Whenever you think of Peru, think <b>Machu Picchu</b>!', drawings: [{ draw: 'machu-picchu' }] },
            ],
          },
          {
            kind: 'narrate',
            title: 'Ecuador',
            teaches: 'ECU',
            lit: ['ECU'],
            beats: [
              { text: 'Finally, we have Ecuador, which sits directly north of Peru.', drawings: [{ draw: 'beside', id: 'PER' }] },
              { text: 'Here’s a particularly useful memory trick: Ecuador’s name comes from the Spanish word for <b>equator</b>.', drawings: [{ draw: 'equator' }, EQUATOR] },
              { text: 'The equator actually passes through the country, making its location easy to remember.', drawings: [{ draw: 'equator' }, EQUATOR] },
              { text: 'Ecuador equals <b>equator</b>!', drawings: [{ draw: 'equator' }, EQUATOR] },
            ],
          },
          { kind: 'practice', name: 'One at a time', questions: finds('CHL', 'BOL', 'PER', 'ECU') },
          { kind: 'practice', name: 'All eight', questions: finds('BRA', 'ECU', 'ARG', 'CHL', 'PRY', 'PER', 'URY', 'BOL') },
          done('Great work!', 'You’ve now learned eight of South America’s twelve countries. We’re almost there. Let’s finish with the northern portion of the continent.'),
        ],
      },
      {
        name: 'The north',
        meet: ['COL', 'VEN', 'GUY', 'SUR'],
        steps: [
          {
            kind: 'narrate',
            title: 'The north',
            lit: NORTH,
            beats: [
              {
                text: 'Now we’re moving to the northern part of South America.',
                drawings: [{ draw: 'coast', ids: NORTH, seas: [{ name: 'Caribbean Sea', at: [283, 203] }, { name: 'Atlantic Ocean', at: [348, 222] }] }],
              },
              {
                text: 'Here, we’ll learn five neighboring regions: Colombia, Venezuela, Guyana, Suriname, and French Guiana.',
                drawings: [{ draw: 'coast', ids: NORTH, seas: [{ name: 'Caribbean Sea', at: [283, 203] }, { name: 'Atlantic Ocean', at: [348, 222] }] }],
              },
              { text: 'Let’s start on the western side and work our way east.' },
            ],
          },
          {
            kind: 'narrate',
            title: 'Colombia',
            teaches: 'COL',
            lit: ['COL'],
            beats: [
              { text: 'First, we have Colombia.', drawings: [{ draw: 'trace', id: 'COL' }] },
              { text: 'Colombia sits at the northwestern corner of South America, where the continent connects to Central America through Panama.', drawings: [{ draw: 'panama' }] },
              { text: 'Think of Colombia as the <b>GATEWAY</b> into South America.', drawings: [{ draw: 'panama' }, { draw: 'word', big: 'GATEWAY', at: [285, 202], size: 9 }] },
              { text: 'This is a particularly useful country to remember because it marks the northern entrance to the continent.' },
            ],
          },
          {
            kind: 'narrate',
            title: 'Venezuela',
            teaches: 'VEN',
            lit: ['VEN'],
            beats: [
              { text: 'Directly east of Colombia, we have Venezuela.', drawings: [{ draw: 'beside', id: 'COL' }] },
              {
                text: 'An easy way to remember its position is to think of Venezuela as sitting immediately to the <b>right of Colombia</b>.',
                drawings: [{ draw: 'beside', id: 'COL', stay: true }, { draw: 'arrow', from: 'COL', to: 'VEN' }],
              },
            ],
          },
          {
            kind: 'narrate',
            title: 'Guyana',
            teaches: 'GUY',
            lit: ['GUY'],
            beats: [
              { text: 'Moving east along the northern Atlantic coast, we have Guyana.', drawings: [{ draw: 'beside', id: 'VEN' }, { draw: 'arrow', from: 'VEN', to: 'GUY' }] },
              {
                text: 'Guyana was formerly known as <b>British Guiana</b>, which gives us a useful historical association to remember its name.',
                drawings: [{ draw: 'word', above: 'FORMERLY', big: 'BRITISH GUIANA', at: [352, 216], size: 6.5, to: 'GUY' }],
              },
            ],
          },
          {
            kind: 'narrate',
            title: 'Suriname',
            teaches: 'SUR',
            lit: ['SUR'],
            beats: [
              { text: 'Immediately east of Guyana is Suriname.', drawings: [{ draw: 'beside', id: 'GUY' }] },
              { text: 'Suriname was formerly known as <b>Dutch Guiana</b>.', drawings: [{ draw: 'word', above: 'FORMERLY', big: 'DUTCH GUIANA', at: [352, 216], size: 6.5, to: 'SUR' }] },
              {
                text: 'Remember the sequence: British Guiana, then Dutch Guiana.',
                drawings: [{ draw: 'beside', id: 'GUY', stay: true }, { draw: 'word', above: 'FORMERLY', big: 'DUTCH GUIANA', at: [352, 216], size: 6.5, to: 'SUR' }],
              },
            ],
          },
          {
            kind: 'narrate',
            title: 'French Guiana',
            lit: [FRENCH_GUIANA],
            beats: [
              { text: 'Finally, at the eastern end of this group, we have French Guiana.', drawings: [{ draw: 'beside', id: 'SUR' }] },
              {
                text: 'There is an important distinction here. Unlike Guyana and Suriname, French Guiana is <b>not an independent country</b>.',
                drawings: [{ draw: 'word', big: 'FRENCH GUIANA', at: [355, 213], size: 6.5, to: FRENCH_GUIANA }],
              },
              { text: 'It is an overseas department and region of <b>France</b>.', drawings: [{ draw: 'word', big: 'FRENCH GUIANA', at: [355, 213], size: 6.5, to: FRENCH_GUIANA }, { draw: 'france' }] },
              {
                text: 'This means that although it occupies a distinct geographical area in South America, it remains part of France.',
                drawings: [{ draw: 'word', big: 'FRENCH GUIANA', at: [355, 213], size: 6.5, to: FRENCH_GUIANA }, { draw: 'france' }],
              },
            ],
          },
          {
            kind: 'practice',
            name: 'The north',
            questions: finds('COL', 'VEN', 'GUY', 'SUR', FRENCH_GUIANA),
            extra: [
              { id: 'GUY', prompt: 'Identify the region immediately east of Venezuela.' },
              { id: 'VEN', prompt: 'Identify the country immediately east of Colombia.' },
              { id: 'SUR', prompt: 'Identify the former Dutch Guiana.' },
              { id: FRENCH_GUIANA, prompt: 'Identify the region that is part of France.' },
            ],
          },
          { kind: 'practice', name: 'All twelve', questions: finds(...TWELVE, FRENCH_GUIANA) },
          {
            kind: 'narrate',
            title: 'Fantastic!',
            beats: [{ text: 'You’ve now covered all twelve countries of South America, along with French Guiana.' }, { text: 'Let’s see how much you can remember without any hints.' }],
          },
        ],
      },
    ],
    feedback: {
      right: 'Exactly! You found it.',
      reminders: {
        BRA: 'Remember <b>BIG Brazil</b>. Look for the enormous country occupying much of the eastern side of the continent.',
        ARG: 'Remember <b>LARGE Argentina</b>. Look toward the southern portion of the continent.',
        PRY: 'Remember, Paraguay is the <b>landlocked</b> country.',
        URY: 'Remember, Uruguay sits <b>below and southeast of Paraguay</b>, along the Atlantic coast.',
        CHL: 'Remember, Chile looks like a long, dried <b>chili</b> pepper.',
        BOL: 'Remember <b>BOWL-ivia</b>, landlocked in the western interior.',
        PER: 'Remember, Peru is home to <b>Machu Picchu</b>, high in the Andes.',
        ECU: 'Remember, Ecuador equals <b>equator</b>. It sits directly north of Peru.',
        COL: 'Remember, Colombia is the <b>gateway</b> into South America.',
        VEN: 'Remember, Venezuela is immediately to the <b>right of Colombia</b>.',
        GUY: 'Remember, Guyana was <b>British Guiana</b>. It sits just east of Venezuela.',
        SUR: 'Remember, Suriname was <b>Dutch Guiana</b>. It sits just east of Guyana.',
        GUF: 'Remember, French Guiana is <b>part of France</b>, at the eastern end of the group.',
      },
    },
    final: {
      locate: [
        'You’ve reached the final assessment!',
        'You’ll now be asked to locate each country on the map. There will be no hints, labels, or memory images. Take your time and see how many you can identify.',
      ],
      complete: [
        'One last challenge!',
        'This time, you’ll identify all twelve countries without being given their names. There are no hints and no word bank. See if you can complete the entire map from memory.',
      ],
      passed: 'Excellent work! You’ve completed South America. Your geographical knowledge has improved, and you’re ready to move on to another continent.',
      notYet: 'You’re making progress! A few countries still need reinforcement. Let’s review those locations before your next assessment.',
      lookalikes: {
        BRA: ['ARG', 'COL', 'PER', 'BOL'],
        ARG: ['CHL', 'URY', 'PRY', 'BRA'],
        PRY: ['URY', 'BOL', 'ARG'],
        URY: ['PRY', 'ARG', 'SUR', 'GUY'],
        CHL: ['ARG', 'PER', 'BOL', 'ECU'],
        BOL: ['PRY', 'PER', 'CHL', 'ECU'],
        PER: ['ECU', 'BOL', 'COL', 'CHL'],
        ECU: ['PER', 'COL', 'BOL', 'VEN'],
        COL: ['VEN', 'ECU', 'PER', 'GUY'],
        VEN: ['COL', 'GUY', 'SUR', 'ECU'],
        GUY: ['SUR', 'VEN', 'COL', 'URY'],
        SUR: ['GUY', 'VEN', 'COL', 'URY'],
      },
    },
  },
};
