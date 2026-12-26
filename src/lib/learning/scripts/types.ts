/** What a written lesson is made of (see ../scripts.ts). Types and the territories, with no app imports. */
import type { PictureName } from '../pictures.ts';

/** French Guiana's id in lessons. The map data draws it as part of France. */
export const FRENCH_GUIANA = 'GUF';

/** Places lessons ask about that are not countries, so they never enter saved progress. */
export const TERRITORIES: Readonly<Record<string, { name: string; status: string }>> = {
  [FRENCH_GUIANA]: { name: 'French Guiana', status: 'part of France' },
  PRI: { name: 'Puerto Rico', status: 'a United States territory' },
  GRL: { name: 'Greenland', status: 'an autonomous territory of Denmark' },
};
export const isTerritory = (id: string): boolean => id in TERRITORIES;

/** A point on the flat map, in map units. */
export type MapPoint = readonly [number, number];

/** Which side of the map something sits on; the side nearer its country when left out. */
export type Side = 'left' | 'right';
export type Tint = 'yellow' | 'orange' | 'green';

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
  /** A small illustration beside the map, with a line to the country it stands for. */
  | { draw: 'picture'; name: PictureName; of: string; caption: string; side?: Side }
  /** A memory word beside the map, with a line to its country. */
  | { draw: 'sign'; big: string; small?: string; of: string; side?: Side }
  /** Arrows from country to country, one after another, each named. */
  | { draw: 'route'; ids: readonly string[] }
  /** A letter or two written large on each country. */
  | { draw: 'tags'; tags: Readonly<Record<string, string>> }
  /** Countries filled in a color of their own, to set them apart. */
  | { draw: 'tint'; ids: readonly string[]; color: Tint; unnamed?: boolean }
  /** The equator, right across the view. */
  | { draw: 'equator-line' }
  | { draw: 'mongol-empire' }
  | { draw: 'andes' | 'amazon' | 'chili' | 'bowl' | 'machu-picchu' | 'equator' | 'panama' | 'france' };

export interface Beat {
  text: string;
  /** Countries highlighted during this line; the narration's `lit` when left out. */
  lit?: readonly string[];
  drawings?: readonly Drawing[];
  /** Tilt into the 3D view of the Andes. */
  terrain?: boolean;
  /** Countries to keep in view for this line, to move in on a small one. */
  view?: readonly string[];
}

export interface Narration {
  kind: 'narrate';
  title: string;
  lit?: readonly string[];
  beats: readonly Beat[];
  /** The country this introduces. */
  teaches?: string;
  /** Places named on the map meanwhile; the country it introduces when left out. */
  names?: readonly string[];
  /** Countries to keep in view, when the lesson's own view doesn't suit. */
  view?: readonly string[];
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
  view?: readonly string[];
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
  view?: readonly string[];
}

/** Click a chain of countries in order, one end to the other. */
export interface Order {
  kind: 'order';
  prompt: string;
  ids: readonly string[];
  view?: readonly string[];
}

export type LessonStep = Narration | Recall | Practice | Order;

export interface ScriptLesson {
  name: string;
  meet: readonly string[];
  steps: readonly LessonStep[];
  /** Countries to keep in view; the whole region when left out. */
  view?: readonly string[];
}

export interface RegionScript {
  /** Where its lessons fall in the continent's course, when that has several regions: "Lesson 5 of 12". */
  numbering?: { first: number; of: number };
  /** A place taught and asked about here that is not a country. */
  territory?: string;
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
