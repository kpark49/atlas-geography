<script lang="ts">
  /**
   * Learn: a guided course through the world map, one region at a time.
   *
   * Two screens share the map. The hub shows the world shaded by how well each
   * country is known; clicking a continent starts learning it, region by region
   * in a set order. A lesson works through one region: a first check, then new
   * countries met one by one and asked in harder forms as they grow stronger
   * (see #lib/learning/course.ts), then a final check that completes the region
   * and moves on to the next. Every few questions, one comes from a region of
   * the continent already finished, so it isn't forgotten.
   *
   * A region with a written script (#lib/learning/scripts.ts) is first taught by
   * that, played by ScriptedLesson: narrated lessons, practice, and a final
   * assessment in three parts.
   */
  import { onMount, tick, untrack } from 'svelte';
  import { prepareLine, speakLine, stopLine } from '#lib/audio/narration.ts';
  import { COUNTRIES, COUNTRY_BY_ID } from '#lib/countries.ts';
  import { playCorrect, playWrong } from '#lib/audio/tones.ts';
  import { NameMatcher } from '#lib/games/names.ts';
  import { shuffle } from '#lib/games/quiz.ts';
  import {
    COURSE_COUNTRIES,
    REGION_BY_ID,
    REGION_OF,
    REVISIT_EVERY,
    chooseNext,
    continentCountries,
    finishedAround,
    firstCheckHit,
    gradeFinal,
    isStale,
    isStarted,
    levelCounts,
    levelOf,
    markAnswer,
    meet,
    passMark,
    pickRevisit,
    questionFor,
    record,
    regionNeighbors,
    regionRecord,
    reviewDate,
    reviewPool,
    slipping,
    suggestRegion,
    type LearnGeo,
  } from '#lib/learning/course.ts';
  import { loadLearnMap, type LearnMap } from '#lib/learning/learnMap.ts';
  import { emptyProgress, learnProgressSchema, learnSettingsSchema, type LearnProgress } from '#lib/learning/progress.ts';
  import { CONTINENT_NAMES, CONTINENT_ORDER, LABEL_NUDGE, type LearnContinent, type LearnRegion } from '#lib/learning/regions.ts';
  import { bordersText, cueFor, labelOf, listOf, nameOf, pairNote } from '#lib/learning/teaching.ts';
  import type { AssessmentResult } from '#lib/learning/practice.ts';
  import { buildScene, countryLabel, landSide, stripes, type Scene } from '#lib/learning/scenes.ts';
  import { FRENCH_GUIANA, SCRIPTS, isTerritory, type Drawing } from '#lib/learning/scripts.ts';
  import type { RippleAnchor } from '#lib/map/effects.ts';
  import type { MapLabel, MapOverlay, Rect } from '#lib/map/flatMap.ts';
  import { loadMapData, loadMapDetail, type MapData } from '#lib/map/mapData.ts';
  import { PALETTES, markFill, type Mark } from '#lib/map/palette.ts';
  import { MapStage } from '#lib/map/stage.ts';
  import type { TerrainView } from '#lib/map/terrain.ts';
  import { store } from '#lib/state/storage.ts';
  import { startTheme, themeState, toggleTheme } from '#lib/state/themeState.svelte.ts';
  import SiteHeader from '../SiteHeader.svelte';
  import AssessmentResults from './AssessmentResults.svelte';
  import { ScriptedLesson, type LessonHost, type LessonView } from './scriptedLesson.ts';

  /* ---------- page state ---------- */

  let status = $state<'loading' | 'ready' | 'error'>('loading');
  let errorMessage = $state('');
  let progress = $state<LearnProgress>(emptyProgress());
  const theme = $derived(themeState.name);

  /** The text at the top: a small kicker, a title, and a line or two (may contain <b>). */
  let head = $state({ kicker: 'Loading atlas…', title: '', text: '' });
  /** The buttons along the bottom; the primary one also answers Enter. */
  let buttons = $state<{ label: string; run: () => void; primary?: boolean }[]>([]);
  /** Typing a country's name: the box shows above the buttons. */
  let answering = $state(false);
  let typed = $state('');
  let answerBox: HTMLInputElement | undefined = $state();
  /** Names to choose from, above the buttons (written lessons). */
  let nameList = $state.raw<{ names: { id: string; label: string }[]; run: (id: string) => void } | null>(null);
  /** An assessment in a written lesson is running, so the card must not list the names. */
  let testing = $state(false);
  let results = $state.raw<{ result: AssessmentResult; name: string; summary: string; before: number | null; reviewOn: number } | null>(null);

  let mode = $state<'hub' | 'lesson'>('hub');
  let upNext = $state<LearnRegion | null>(null);
  /** Hub: what the pointer is over, outlined, with a tip beside it. */
  /** Hub: the continent under the pointer, outlined, with a tip beside it. */
  let hovered = $state<LearnContinent | null>(null);
  let pointer = $state({ x: 0, y: 0 });

  interface Lesson {
    /** A course region, or null for a review of what's slipping. */
    region: LearnRegion | null;
    name: string;
    order: string[];
    pass: number;
    /** The continent being learned: where "Next" leads. */
    continent: LearnContinent | null;
  }
  let lesson = $state.raw<Lesson | null>(null);
  /**
   * The countries the current question is about, shown and clickable: the
   * lesson's region, or a finished region being revisited.
   */
  let scope = $state.raw<{ ids: readonly string[]; region: LearnRegion | null }>({ ids: [], region: null });
  const scopeLesson = () => (scope = { ids: lesson?.order ?? [], region: lesson?.region ?? null });
  /** Questions asked since the last revisit of a finished region. */
  let sinceRevisit = 0;
  /** The first check of a region, or its final check, while one is running. */
  let check = $state.raw<{ kind: 'first' | 'final'; queue: string[]; at: number; hits: number; missed: string[] } | null>(null);

  let cardOpen = $state(true);
  let header: HTMLElement | undefined = $state();
  let headerHeight = $state(0);
  /** Where the heading ends on screen (it sits 8px from the top; lower on phones). */
  const headerBottom = $derived((header?.offsetTop ?? 8) + headerHeight);
  let resetArmed = $state(false);
  let barHeight = $state(0);

  /* ---------- map ---------- */

  let mapCanvas: HTMLCanvasElement;
  let globeCanvas: HTMLCanvasElement;
  let effectsCanvas: HTMLCanvasElement;
  let inputLayer: HTMLDivElement;
  let stage: MapStage | null = null;
  let map: MapData;
  let learnMap: LearnMap;
  let matcher: NameMatcher;
  /** Also knows the territories a written lesson may ask to be named. */
  let lessonMatcher: NameMatcher;
  let near: Map<string, Set<string>>;
  const palette = $derived(PALETTES[theme]);

  const indexOf = (id: string) => COUNTRY_BY_ID.get(id)!.index;
  const inCourse = new Set(COURSE_COUNTRIES);
  const geo: LearnGeo = {
    neighbors: (id) => (COUNTRY_BY_ID.get(id)?.neighbors ?? []).filter((n) => inCourse.has(n)),
    center: (id) => map.countries[indexOf(id)].label,
  };

  /** What the current question does with a click on a country (null: clicks do nothing). */
  let onCountry: ((id: string, anchor: RippleAnchor) => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const later = (run: () => void, ms: number) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(run, ms);
  };
  const stopTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    line = null;
    stopLine();
  };

  /* ---------- narration ---------- */

  let sound = $state(true);
  /** The line on screen, until the lesson moves on from it. */
  let line: { text: string; then?: () => void; silentMs: number } | null = null;
  /** After a line is heard: a breath before the next, and never so soon that a short one's drawing is missed. */
  const BREATH = 450;
  const SHORTEST = 2600;

  function speak(text: string, then?: () => void, silentMs = 0): void {
    const said = { text, then, silentMs };
    line = said;
    const waitSilently = () => then && later(then, silentMs);
    if (!sound) return void waitSilently();
    const began = performance.now();
    void speakLine(text).then((outcome) => {
      if (line !== said || !sound || outcome === 'stopped') return;
      if (outcome === 'silent') waitSilently();
      else if (then) later(then, Math.max(BREATH, Math.min(silentMs, SHORTEST) - (performance.now() - began)));
    });
  }

  function toggleSound(): void {
    sound = !sound;
    void store.save(learnSettingsSchema, { sound });
    if (!sound) stopLine();
    if (!line) return;
    // Take the current line again, so the lesson carries on the new way.
    if (line.then && timer) clearTimeout(timer);
    speak(line.text, line.then, line.silentMs);
  }

  const save = () => void store.save(learnProgressSchema, $state.snapshot(progress) as LearnProgress);

  /* ---------- views ---------- */

  const narrow = () => window.innerWidth <= 900;

  /** The free part of the screen the map should fill. */
  function room(): Rect {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (mode === 'hub') {
      return { x0: 30, x1: w - (!narrow() && cardOpen ? 290 : 30), y0: narrow() ? 200 : 170, y1: h - (narrow() ? 110 : 104) };
    }
    // An assessment's results stand to the left of the map.
    return { x0: !narrow() && results ? 440 : 30, x1: w - (!narrow() && cardOpen ? 290 : 30), y0: narrow() ? (nameList ? 190 : 300) : 185, y1: h - Math.max(answering ? 120 : 70, barHeight + 34) };
  }

  const union = (boxes: Rect[]): Rect => ({
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  });
  /** What a place's close-up frames. French Guiana is always inside its region's view, and other territories have no close-up of their own. */
  function placeBox(id: string): Rect[] {
    if (id === FRENCH_GUIANA) return [];
    const { focus } = learnMap;
    const [x0, y0, x1, y1] = map.countries[indexOf(id)].bbox;
    return [focus[indexOf(id)] ?? { x0, y0, x1, y1 }];
  }
  /** The least height of map (map units) a lesson zooms in to, so a tiny country keeps some of its surroundings. */
  const CLOSEST = 12;
  function atLeast(box: Rect, height: number): Rect {
    const grow = Math.max(0, height - (box.y1 - box.y0)) / 2;
    return { x0: box.x0 - grow, x1: box.x1 + grow, y0: box.y0 - grow, y1: box.y1 + grow };
  }
  const boxOf = (ids: readonly string[]) => union(ids.flatMap(placeBox));
  const scaleFor = (box: Rect, padding: number) => {
    const r = room();
    return Math.min((r.x1 - r.x0) / Math.max(1, box.x1 - box.x0), (r.y1 - r.y0) / Math.max(1, box.y1 - box.y0)) * padding;
  };

  function fly(box: Rect, padding = 0.9, duration = 900): void {
    stage?.flyTo(box, padding, duration);
  }

  /** The whole region the question is about. */
  const whole = (duration = 900) => scope.ids.length && fly(boxOf(scope.ids), 0.9, duration);

  /** Move in on one country, but never so far that its neighbors drop out of sight. */
  function closeUp(id: string): void {
    if (!scope.ids.length) return;
    const all = boxOf(scope.ids);
    const one = learnMap.focus[indexOf(id)]!;
    const kAll = scaleFor(all, 0.9);
    const kOne = scaleFor(one, 0.34);
    if (kOne <= kAll * 1.15) return fly(all);
    const tiny = (one.x1 - one.x0) * (one.y1 - one.y0) < 20;
    const limit = kAll * (tiny ? 11 : 2.1);
    if (kOne <= limit) return fly(one, 0.34);
    // Widen the box around its middle so the zoom stops at the limit.
    const grow = kOne / limit;
    const cx = (one.x0 + one.x1) / 2;
    const cy = (one.y0 + one.y1) / 2;
    const hw = ((one.x1 - one.x0) / 2) * grow;
    const hh = ((one.y1 - one.y0) / 2) * grow;
    fly({ x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh }, 0.34);
  }

  /** Space between the heading and the top of the land in the opening view (px). */
  const WORLD_TOP_GAP = 28;

  /** Fly to the hub's world view. */
  function flyHub(duration = 900): void {
    if (narrow()) return fly(boxOf(COURSE_COUNTRIES), 0.92, duration);
    // The opening view on wide screens: centred, zoomed so the land runs from just
    // under the heading down to Antarctica's edge at the bottom of the screen.
    const ata = map.countries[indexOf('ATA')].bbox;
    const landTop = Math.min(...map.countries.filter((_, i) => i !== indexOf('ATA')).map((c) => c.bbox[1]));
    const top = Math.max(header?.getBoundingClientRect().bottom ?? 0, 0) + WORLD_TOP_GAP;
    const width = window.innerWidth;
    const k = (window.innerHeight - top) / (ata[3] - landTop);
    const centerX = map.width / 2;
    const box = { x0: centerX - width / 2 / k, x1: centerX + width / 2 / k, y0: landTop, y1: ata[3] };
    stage?.flyTo(box, 1, duration, { x0: 0, x1: width, y0: top, y1: window.innerHeight });
  }

  /* ---------- painting the map ---------- */

  /** What the map shows now, for the 3D view to copy. */
  let look: { marks: Map<number, Mark>; quiet: Set<number> } = { marks: new Map(), quiet: new Set() };
  /** The place the region's script teaches that is not a country. Its marks are painted separately, striped. */
  const territory = () => (lesson?.region ? SCRIPTS[lesson.region.id]?.territory : undefined);
  let territoryMark: Mark | null = null;
  let territoryStriped = false;

  /** A box around French Guiana that holds no other part of France. */
  function guianaBox(): Rect {
    const [x, y] = learnMap.landmarks.places.frenchGuiana;
    return { x0: x - 9, x1: x + 9, y0: y - 9, y1: y + 9 };
  }

  function territoryOverlays(): MapOverlay[] {
    const id = territory();
    if (mode !== 'lesson' || !id || !(territoryMark || territoryStriped)) return [];
    const path = id === FRENCH_GUIANA ? learnMap.frenchGuiana : (map.levels[1] ?? map.levels[0]).fills[indexOf(id)];
    const box = id === FRENCH_GUIANA ? guianaBox() : placeBox(id)[0];
    // Closer stripes and shorter dashes on a small territory.
    const scale = Math.min(1.5, (box.x1 - box.x0) / 18);
    return [
      ...(territoryMark ? [{ path, fill: markFill(palette, territoryMark) }] : []),
      // Stripes and a dashed edge: this one is not a country.
      { path: stripes(box, 1.8 * scale), clip: path, color: palette.coast, width: 1, alpha: 0.7 },
      { path, color: palette.ink, width: 1.4, dash: [1.2 * scale, 0.8 * scale] },
    ];
  }

  /** Hub shading by level; countries not started stay plain land. */
  const STATUS_MARKS: (Mark | null)[] = [null, 'weak', 'fair', 'solid'];

  /**
   * Color every country. In the hub, by how well it is known; in a lesson the
   * region is plain land, answers are marked, and `can` lists the countries a
   * click may choose (only they light up under the pointer).
   */
  function paint(answers: Record<string, Mark> = {}, can: readonly string[] = []): void {
    if (!stage) return;
    const marks = new Map<number, Mark>();
    const pool = new Set(scope.ids);
    // In a lesson, land outside it is quiet grey background.
    const quiet = new Set<number>();
    for (const country of COUNTRIES) {
      const id = country.id;
      if (!inCourse.has(id)) {
        if (mode === 'lesson') {
          // While a territory can be an answer, it looks like any other land.
          if (!can.includes(id)) quiet.add(country.index);
        }
        else marks.set(country.index, 'faint');
        continue;
      }
      if (mode === 'hub') {
        const mark = STATUS_MARKS[levelOf(progress, id)];
        if (mark) marks.set(country.index, mark);
      } else if (answers[id]) marks.set(country.index, answers[id]);
      else if (!pool.has(id)) quiet.add(country.index);
    }
    // French Guiana is drawn as part of France.
    if (can.includes(FRENCH_GUIANA)) quiet.delete(indexOf('FRA'));
    territoryMark = answers[territory() ?? ''] ?? null;
    look = { marks, quiet };
    stage.setMarks(marks);
    stage.setQuiet(quiet);
    // Small countries get a dot only while their own region is being learned.
    const dotted = new Set(mode === 'lesson' ? scope.ids.map(indexOf) : []);
    stage.setDotsShown((index) => dotted.has(index));
    const clickable = new Set(can.map((id) => indexOf(id === FRENCH_GUIANA ? 'FRA' : id)));
    stage.setPickableToo(mode === 'lesson' && territory() && territory() !== FRENCH_GUIANA ? [indexOf(territory()!)] : []);
    stage.setHoverable(mode === 'hub' ? () => false : (index) => clickable.has(index));
    drawOverlays();
  }

  /** Your map's line weights, in pixels: lighter than a lesson's, so the colors carry the map. */
  const HUB_LINES = { border: 0.35, coast: 0.35 };
  /** Your map's continent outlines: every continent, the suggested one, and the one under the pointer. */
  const HUB_OUTLINES = {
    continent: { width: 0.9, alpha: 0.5 },
    upNext: { width: 1.3, alpha: 1 },
    hover: { width: 1.1, alpha: 0.7 },
  };
  /** How strongly the lit continent is tinted blue. */
  const HUB_LIT_FILL = 0.3;
  const LESSON_LINES = { border: 0.7, coast: 0.65 };
  $effect(() => {
    const lines = mode === 'hub' ? HUB_LINES : LESSON_LINES;
    if (status === 'ready') stage?.setLineWidths(lines);
  });

  /**
   * A continent's countries, tinted (its outline is loose lines, not closed loops, so it can't be filled).
   * The map draws French Guiana as part of France; here it goes with South America instead.
   */
  function continentTint(cont: LearnContinent): MapOverlay[] {
    const { fills } = map.levels[2] ?? map.levels[1] ?? map.levels[0];
    const tint = { fill: palette.target, alpha: HUB_LIT_FILL };
    const { x0, x1, y0, y1 } = guianaBox();
    const guiana = new Path2D();
    guiana.rect(x0, y0, x1 - x0, y1 - y0);
    const land = new Path2D();
    for (const id of continentCountries(cont)) if (id !== 'FRA') land.addPath(fills[indexOf(id)]);
    const list: MapOverlay[] = [{ path: land, ...tint }];
    const france = fills[indexOf('FRA')];
    if (cont === 'S. America') list.push({ path: france, clip: guiana, ...tint });
    if (cont === 'Europe') {
      const elsewhere = new Path2D(guiana);
      elsewhere.rect(0, 0, map.width, map.height);
      list.push({ path: france, clip: elsewhere, ...tint });
    }
    return list;
  }

  /** A ring around each lit country too small to notice, in a written lesson. */
  function tinyRings(): MapOverlay[] {
    if (mode !== 'lesson' || !player) return [];
    const scale = scaleFor(sceneView, 0.9);
    return scope.ids.flatMap((id) => {
      if (look.marks.get(indexOf(id)) !== 'target' || landSide(id, map) * scale > 12) return [];
      const { x, y } = countryLabel(id, map, learnMap);
      const path = new Path2D();
      path.arc(x, y, 12 / scale, 0, Math.PI * 2);
      return [{ path, color: palette.target, width: 1.6 }];
    });
  }

  /* Answers in a final assessment: a place turns green or red, then fades back to blank. */
  const FLASH_HOLD = 1000;
  const FLASH_FADE = 900;
  let flashes: { path: Path2D; right: boolean; start: number }[] = [];

  function flash(id: string, right: boolean): void {
    const path = id === FRENCH_GUIANA ? learnMap.frenchGuiana : (map.levels[1] ?? map.levels[0]).fills[indexOf(id)];
    flashes = [...flashes, { path, right, start: performance.now() }];
    runScenes();
  }

  function flashOverlays(now: number): MapOverlay[] {
    flashes = mode === 'lesson' ? flashes.filter((f) => now - f.start < FLASH_HOLD + FLASH_FADE) : [];
    return flashes.map(({ path, right, start }) => ({
      path,
      fill: markFill(palette, right ? 'correct' : 'wrong'),
      color: right ? palette.correct : palette.wrong,
      width: 1.2,
      alpha: Math.min(1, 1 - (now - start - FLASH_HOLD) / FLASH_FADE),
    }));
  }

  function drawOverlays(): void {
    if (!stage) return;
    const ink = palette.ink;
    const list: MapOverlay[] = [];
    if (mode === 'hub') {
      for (const path of learnMap.continents.values()) list.push({ path, color: ink, ...HUB_OUTLINES.continent });
      // One continent is lit at a time: the one under the pointer, or else the one up next.
      const lit = hovered ?? upNext?.continent;
      if (lit) {
        list.push(...continentTint(lit));
        list.push({ path: learnMap.continents.get(lit)!, color: palette.target, ...(lit === upNext?.continent ? HUB_OUTLINES.upNext : HUB_OUTLINES.hover) });
      }
    }
    if (mode === 'lesson' && scope.region) {
      // The region's own edge, crisp against the quiet land around it.
      list.push({ path: learnMap.regions.get(scope.region.id)!, color: palette.coast, width: 0.8 });
    }
    const now = performance.now();
    list.push(...territoryOverlays(), ...tinyRings(), ...flashOverlays(now));
    const labels = [...baseLabels];
    for (const s of scenes) {
      const alpha = sceneAlpha(s, now);
      if (alpha <= 0) continue;
      const drawn = s.scene.at(calm() ? s.scene.length : now - s.start);
      for (const overlay of drawn.overlays) list.push({ ...overlay, alpha: (overlay.alpha ?? 1) * alpha });
      for (const item of drawn.labels) {
        // A drawing may name a country that is named already.
        if (!labels.some((l) => l.text === item.text && l.x === item.x && l.y === item.y)) labels.push({ ...item, alpha: (item.alpha ?? 1) * alpha });
      }
    }
    stage.setOverlays(list);
    stage.setLabels(labels);
  }

  /** Names on the map, apart from those that belong to a drawing. */
  let baseLabels: MapLabel[] = [];

  /** Name these countries on the map. */
  function label(ids: readonly string[], more: readonly MapLabel[] = []): void {
    baseLabels = [
      ...ids.map((id) => {
        if (id === FRENCH_GUIANA) return { x: learnMap.landmarks.places.frenchGuiana[0], y: learnMap.landmarks.places.frenchGuiana[1], text: 'French Guiana', dx: 52, dy: -10 };
        const [dx, dy] = LABEL_NUDGE[id] ?? [0, 0];
        return { ...countryLabel(id, map, learnMap), dx, dy };
      }),
      ...more,
    ];
    drawOverlays();
  }

  /* Drawings over the map in a written lesson. They fade in, move, and some fade out again by themselves. */

  const SCENE_FADE = 450;
  let scenes: { drawing: Drawing; key: string; scene: Scene; start: number }[] = [];
  let sceneFrame = 0;
  let sceneTimer: ReturnType<typeof setTimeout> | null = null;
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function sceneAlpha({ scene, start }: (typeof scenes)[number], now: number): number {
    const age = now - start;
    const left = scene.hold === undefined ? Infinity : scene.hold - age;
    if (calm()) return left > 0 ? 1 : 0;
    return Math.max(0, Math.min(1, age / SCENE_FADE, left / SCENE_FADE));
  }

  /** What the lesson on screen keeps in view: drawings are sized and placed to suit it. */
  let sceneView: Rect = { x0: 0, y0: 0, x1: 1, y1: 1 };
  const makeScene = (drawing: Drawing) => buildScene(drawing, { map, learnMap, theme, palette, view: sceneView });

  /** Show exactly these drawings; ones already up carry on undisturbed. */
  function setDrawings(drawings: readonly Drawing[]): void {
    const now = performance.now();
    scenes = drawings.map((drawing) => {
      const key = JSON.stringify([drawing, sceneView]);
      return scenes.find((s) => s.key === key) ?? { drawing, key, scene: makeScene(drawing), start: now };
    });
    runScenes();
  }

  /** Redraw while a drawing is moving or fading, and wake up again when one is due to fade out. */
  function runScenes(): void {
    cancelAnimationFrame(sceneFrame);
    if (sceneTimer) clearTimeout(sceneTimer);
    drawOverlays();
    const now = performance.now();
    const ends = scenes.flatMap((s) => (s.scene.hold === undefined ? [] : [s.start + s.scene.hold]));
    const moving = flashes.length > 0 || scenes.some((s) => now - s.start < Math.max(SCENE_FADE, s.scene.length) + 50) || ends.some((end) => now > end - SCENE_FADE && now < end + 50);
    if (moving) sceneFrame = requestAnimationFrame(runScenes);
    else {
      const wait = Math.min(...ends.filter((end) => end > now).map((end) => end - SCENE_FADE - now));
      if (Number.isFinite(wait)) sceneTimer = setTimeout(runScenes, wait + 10);
    }
  }

  function clearScenes(): void {
    cancelAnimationFrame(sceneFrame);
    if (sceneTimer) clearTimeout(sceneTimer);
    scenes = [];
  }

  /* The Andes in 3D, over the flat map. */

  const TERRAIN_FADE = 500;
  let terrainLayer: HTMLDivElement;
  let terrainLabel: HTMLSpanElement;
  let terrainShown = $state(false);
  /** Counts requests, so one overtaken while loading or waiting is dropped. */
  let terrainRequest = 0;
  let terrain: { view: TerrainView; canvas: HTMLCanvasElement } | null = null;

  async function showTerrain(): Promise<void> {
    const request = ++terrainRequest;
    try {
      const { TerrainView } = await import('#lib/map/terrain.ts');
      // It starts from where the flat map comes to rest.
      while (request === terrainRequest && stage?.flying) await new Promise((r) => setTimeout(r, 50));
      if (request !== terrainRequest || !stage) return;
      dropTerrain();
      const canvas = document.createElement('canvas');
      terrainLayer.prepend(canvas);
      const land = new Path2D();
      for (const id of scope.ids) land.addPath((map.levels[1] ?? map.levels[0]).fills[indexOf(id)]);
      try {
        const view = new TerrainView(canvas, {
          map,
          look: { marks: look.marks, quiet: look.quiet, hover: null, palette, overlays: [{ path: learnMap.regions.get(scope.region!.id)!, color: palette.coast, width: 1.2 }] },
          view: stage.visibleBox(),
          crest: learnMap.landmarks.crest,
          land,
          onFrame: ({ x, y }) => (terrainLabel.style.transform = `translate(${x}px, ${y}px) translate(18px, -50%)`),
        });
        terrain = { view, canvas };
        terrainShown = true;
      } catch (error) {
        canvas.remove();
        throw error;
      }
    } catch {
      // No WebGL, or the code didn't load: the range is drawn on the flat map instead.
      if (request === terrainRequest) setDrawings([{ draw: 'andes' }]);
    }
  }

  function dropTerrain(): void {
    terrain?.view.destroy();
    terrain?.canvas.remove();
    terrain = null;
  }

  /** Fade back to the flat map. */
  function hideTerrain(): void {
    const request = ++terrainRequest;
    if (!terrain) return;
    terrainShown = false;
    setTimeout(() => {
      if (request === terrainRequest) dropTerrain();
    }, TERRAIN_FADE);
  }

  /** Clear the question: no clicks, plain colors, no names. */
  function wipe(): void {
    stopTimer();
    clearScenes();
    hideTerrain();
    results = null;
    testing = false;
    territoryStriped = false;
    onCountry = null;
    nameList = null;
    answering = false;
    typed = '';
    paint();
    label([]);
  }

  function say(kicker: string, title: string, text = ''): void {
    head = { kicker, title, text };
  }
  const note = (text: string) => (head = { ...head, text });

  /* ---------- the hub ---------- */

  function showHub(): void {
    wipe();
    check = null;
    lesson = null;
    scopeLesson();
    mode = 'hub';
    upNext = suggestRegion(progress, near);
    hovered = null;
    paint();
    // A signpost above the suggested region.
    if (upNext) {
      const box = boxOf(upNext.countries);
      const signpost: MapLabel = { x: (box.x0 + box.x1) / 2, y: box.y0, dy: -14, text: 'Up next', accent: true };
      baseLabels = [signpost];
      drawOverlays();
    }
    say('Learn', 'Your map', 'Click a continent to start learning it, one region at a time.');
    const next = upNext;
    buttons = [
      ...(next ? [{ label: `${isStarted(progress, next) ? 'Continue' : 'Start'} · ${next.name}`, run: () => enter(next.id), primary: true }] : []),
      ...(slipping(progress, Date.now()).length >= 3 ? [{ label: 'Review what’s slipping', run: () => startReview() }] : []),
    ];
    void tick().then(() => flyHub());
  }

  /** Learn a continent: its next region in order, or once it is all done, a review of it. */
  function startContinent(cont: LearnContinent): void {
    const next = suggestRegion(progress, near, cont);
    if (next) enter(next.id);
    else startReview(cont);
  }

  /** The continent at a spot on the map: its country's, except that French Guiana (part of France) is in South America. */
  function continentAt(index: number | null, anchor: RippleAnchor | null): LearnContinent | null {
    if (index === null) return null;
    const id = COUNTRIES[index].id;
    if (id === 'FRA' && anchor?.kind === 'place') {
      const { x0, x1, y0, y1 } = guianaBox();
      if (anchor.mapX > x0 && anchor.mapX < x1 && anchor.mapY > y0 && anchor.mapY < y1) return 'S. America';
    }
    return REGION_OF.get(id)?.continent ?? null;
  }

  function hubClick(index: number | null, anchor: RippleAnchor): void {
    const cont = continentAt(index, anchor);
    if (cont) startContinent(cont);
  }

  function hubHover(index: number | null, anchor: RippleAnchor | null): void {
    if (mode !== 'hub') return;
    const next = continentAt(index, anchor);
    if (next === hovered) return;
    hovered = next;
    drawOverlays();
  }

  const tip = $derived.by(() => {
    if (!hovered) return null;
    const ids = continentCountries(hovered);
    const next = suggestRegion(progress, near, hovered);
    return { name: CONTINENT_NAMES[hovered], solid: levelCounts(progress, ids)[3], size: ids.length, next: next?.name ?? 'Review' };
  });

  /* ---------- lessons ---------- */

  function enter(regionId: string): void {
    const region = REGION_BY_ID.get(regionId)!;
    stopTimer();
    hovered = null;
    mode = 'lesson';
    lastView = '';
    inView = null;
    results = null;
    progress.current = regionId;
    const order = [...region.countries];
    lesson = { region, name: region.name, order, pass: passMark(order.length), continent: region.continent };
    scopeLesson();
    sinceRevisit = 0;
    save();
    paint();
    whole();
    const script = SCRIPTS[regionId];
    const untouched = !regionRecord(progress, regionId).tested && !isStarted(progress, region);
    player = script ? new ScriptedLesson(host, regionId, order) : null;
    if (untouched && player) player.intro();
    else if (untouched) welcome();
    else if (scriptLeft(region)) next();
    else if (order.some((id) => isStale(progress, id, Date.now()))) returning();
    else next();
  }

  /** Practise what's slipping, everywhere or in one finished continent. */
  function startReview(cont: LearnContinent | null = null): void {
    const now = Date.now();
    const seen = (id: string) => progress.countries[id]?.seen ?? 0;
    let pool = cont ? slipping(progress, now, continentCountries(cont)).slice(0, 12) : reviewPool(progress, now);
    // A finished continent with nothing slipping still practises its longest-unseen countries.
    if (!pool.length && cont) pool = continentCountries(cont).filter((id) => levelOf(progress, id) > 0).sort((a, b) => seen(a) - seen(b)).slice(0, 12);
    if (!pool.length) return;
    stopTimer();
    player = null;
    inView = null;
    hovered = null;
    mode = 'lesson';
    lesson = { region: null, name: cont ? `${CONTINENT_NAMES[cont]} review` : 'Review', order: pool, pass: 0, continent: cont };
    scopeLesson();
    paint();
    whole();
    next();
  }

  /** Back to the world map. */
  function leave(): void {
    check = null;
    save();
    showHub();
  }

  function welcome(): void {
    wipe();
    whole();
    say(
      `Learn · ${lesson!.name}`,
      'Let’s see what you know',
      `A quick check of all ${lesson!.order.length} countries, then lessons built around the ones you miss. A guess is fine, because a miss is where learning starts. Press <b>No idea</b> if you have none.`,
    );
    buttons = [
      { label: 'Start the check', run: startFirstCheck, primary: true },
      {
        label: 'Skip to lessons',
        run: () => {
          regionRecord(progress, lesson!.region!.id).tested = true;
          save();
          next();
        },
      },
    ];
  }

  function returning(): void {
    wipe();
    whole();
    say(`Learn · ${lesson!.name}`, 'Welcome back', 'A few countries haven’t come up in a while, so they’ll come back first.');
    buttons = [{ label: 'Continue', run: next, primary: true }];
  }

  /* 1. The first check: what is already known. */

  function startFirstCheck(): void {
    check = { kind: 'first', queue: shuffle(lesson!.order), at: 0, hits: 0, missed: [] };
    firstCheckQuestion();
  }

  function firstCheckQuestion(): void {
    wipe();
    const c = check!;
    if (c.at >= c.queue.length) return firstCheckResults();
    const id = c.queue[c.at];
    say(`First check · ${c.at + 1} of ${c.queue.length}`, `Click ${nameOf(id)}`);
    const answer = (picked: string | null) => {
      onCountry = null;
      if (picked === id) {
        c.hits++;
        firstCheckHit(progress, id, c.hits, Date.now());
        paint({ [id]: 'correct' });
        note('Got it.');
      } else note('Noted. We’ll cover it.');
      save();
      buttons = [];
      c.at++;
      later(firstCheckQuestion, 600);
    };
    paint({}, lesson!.order);
    onCountry = (picked) => answer(picked);
    buttons = [{ label: 'No idea', run: () => answer(null) }];
  }

  function firstCheckResults(): void {
    const { hits, queue } = check!;
    regionRecord(progress, lesson!.region!.id).tested = true;
    check = null;
    save();
    paint();
    say(
      'First check complete',
      `You knew ${hits} of ${queue.length}`,
      hits === queue.length
        ? 'Excellent. Next you’ll practise naming them from their shapes.'
        : 'Lessons start with the big anchor countries and move from neighbor to neighbor.',
    );
    buttons = [{ label: 'Start learning', run: next, primary: true }];
  }

  /* 2. The practice loop. */

  const allSolid = () => lesson!.order.every((id) => levelOf(progress, id) === 3);

  function next(): void {
    check = null;
    const region = lesson!.region;
    const r = region ? regionRecord(progress, region.id) : null;
    scopeLesson();
    if (region && scriptLeft(region)) return player!.start();
    if (r && !r.done && !r.offered && (SCRIPTS[region!.id] || allSolid())) return offerFinal();
    wipe();
    const now = Date.now();
    // Every few questions, one from a finished region of the continent, so it stays learned.
    const finished = region ? finishedAround(progress, region) : [];
    const revisit = sinceRevisit >= REVISIT_EVERY - 1 ? pickRevisit(progress, finished, now) : null;
    const id = revisit ?? chooseNext(progress, lesson!.order, now);
    if (revisit) {
      const home = REGION_OF.get(revisit)!;
      scope = { ids: home.countries, region: home };
      sinceRevisit = 0;
      paint();
    } else if (levelOf(progress, id) > 0) sinceRevisit++;
    progress.last = id;
    const stale = isStale(progress, id, now);
    const contrast = progress.contrast?.ask === id ? progress.contrast.with : null;
    if (contrast) progress.contrast = null;
    save();
    const kind = questionFor(levelOf(progress, id));
    if (kind === 'meet') meetCountry(id);
    else if (kind === 'pick') pickOne(id, contrast);
    else if (kind === 'find') findIt(id);
    else typeIt(id);
    if (revisit) head = { ...head, kicker: `Revisit · ${REGION_OF.get(id)!.name}` };
    else if (stale) head = { ...head, kicker: `Revisit · ${head.kicker.split(' · ').pop()}` };
    if (kind !== 'meet' && !progress.mixedNoteShown && COURSE_COUNTRIES.filter((c) => levelOf(progress, c) > 0).length >= 4) {
      progress.mixedNoteShown = true;
      save();
      mixedNote = true;
    }
  }
  /** Shown once: mixed questions feel harder, and that is why they work. */
  let mixedNote = $state(false);

  function meetCountry(id: string): void {
    paint({ [id]: 'target' });
    closeUp(id);
    label([id, ...geo.neighbors(id).filter((n) => levelOf(progress, n) > 0)]);
    const borders = geo.neighbors(id).length ? `<br><small>Borders ${bordersText(id, geo)}</small>` : '';
    say('New country', nameOf(id), cueFor(id, geo) + borders);
    buttons = [
      {
        label: 'Got it',
        run: () => {
          meet(progress, id, Date.now());
          save();
          next();
        },
        primary: true,
      },
    ];
  }

  /** Mark an answer to a practice question and show what it was. */
  function settle(id: string, right: boolean, picked: string | null, helped: boolean, typedAnswer = false): void {
    onCountry = null;
    answering = false;
    mixedNote = false;
    markAnswer(progress, id, { right, picked, helped, typed: typedAnswer }, Date.now());
    save();
    whole();
    const wrong = !right && picked && picked !== id;
    paint(wrong ? { [id]: 'correct', [picked]: 'wrong' } : { [id]: 'correct' });
    label(wrong ? [id, picked] : [id]);
    if (right) {
      const teach = helped || record(progress, id).streak <= 1;
      say(helped ? 'Right, with a hint' : 'Correct', nameOf(id), teach ? cueFor(id, geo) : '');
      if (teach) buttons = [{ label: 'Continue', run: next, primary: true }];
      else {
        buttons = [];
        later(next, 1100);
      }
      return;
    }
    say(
      picked ? `Not quite · that was ${nameOf(picked)}` : typedAnswer ? 'Not quite · it was' : 'Here it is',
      nameOf(id),
      (picked ? `<b>Tell them apart:</b> ${pairNote(id, picked, geo)}<br>` : '') + cueFor(id, geo),
    );
    buttons = [{ label: 'Continue', run: next, primary: true }];
  }

  /** The map quiz's answer feedback: two rings with a tick or cross, and its sounds. */
  const RIPPLE_LIFE = 2600;
  function ripple(at: RippleAnchor | string, right: boolean): void {
    const anchor = typeof at === 'string' ? anchorOf(at) : at;
    stage?.addRipple({ anchor, start: performance.now(), life: RIPPLE_LIFE, color: right ? palette.correct : palette.wrong, label: right ? '✓' : '✗' });
    if (!sound) return;
    if (right) playCorrect();
    else playWrong();
  }
  /** A place's spot on the flat map, the only one lessons use (so longitude and latitude don't matter). */
  function anchorOf(id: string): RippleAnchor {
    const [mapX, mapY] = id === FRENCH_GUIANA ? learnMap.landmarks.places.frenchGuiana : [countryLabel(id, map, learnMap).x, countryLabel(id, map, learnMap).y];
    return { kind: 'place', mapX, mapY, lon: 0, lat: 0 };
  }

  /** Weak: pick it from three highlighted countries. */
  function pickOne(id: string, contrast: string | null): void {
    const pool = scope.ids;
    const center = geo.center(id);
    const distance = (x: string) => Math.hypot(geo.center(x)[0] - center[0], geo.center(x)[1] - center[1]);
    const withContrast = contrast && pool.includes(contrast) ? contrast : null;
    const others = shuffle(geo.neighbors(id).filter((x) => pool.includes(x) && x !== withContrast)).slice(0, withContrast ? 1 : 2);
    if (withContrast) others.unshift(withContrast);
    const rest = pool.filter((x) => x !== id && !others.includes(x)).sort((a, b) => distance(a) - distance(b));
    while (others.length < 2 && rest.length) others.push(rest.shift()!);
    const set = [id, ...others];
    let helped = false;
    if (scope.region) whole();
    else fly(boxOf(set));
    say('Learning · pick from three', `Which one is ${nameOf(id)}?`, 'Click one of the blue countries.');
    paint(Object.fromEntries(set.map((x) => [x, 'target' as Mark])), set);
    onCountry = (picked, anchor) => {
      if (!set.includes(picked)) return;
      ripple(anchor, picked === id);
      settle(id, picked === id, picked, helped);
    };
    buttons = [
      {
        label: 'Hint',
        run: () => {
          helped = true;
          note(cueFor(id, geo));
        },
      },
    ];
  }

  /** Getting there: find it on the map unaided. */
  function findIt(id: string): void {
    whole();
    let hints = 0;
    paint({}, scope.ids);
    say('Recall · find it', `Click ${nameOf(id)}`);
    onCountry = (picked, anchor) => {
      ripple(anchor, picked === id);
      settle(id, picked === id, picked, hints > 0);
    };
    buttons = [
      {
        label: 'Hint',
        run: () => {
          hints++;
          if (hints === 1) note(geo.neighbors(id).length ? `It borders ${bordersText(id, geo)}.` : 'It is an island country.');
          else note(cueFor(id, geo));
        },
      },
      { label: 'I don’t know', run: () => settle(id, false, null, false) },
    ];
  }

  /** Solid: name it from its shape. */
  function typeIt(id: string): void {
    whole();
    paint({ [id]: 'target' });
    let hints = 0;
    say('Strong · name it', 'Which country is this?');
    answering = true;
    typed = '';
    const name = nameOf(id);
    const submit = () => {
      const match = matcher.match(typed, 'Forgiving');
      if (match.kind === 'empty') return note('Type a name first.');
      const guess = match.kind === 'country' ? COUNTRIES[match.index].id : null;
      ripple(id, guess === id);
      settle(id, guess === id, guess, hints > 0, true);
    };
    submitTyped = submit;
    buttons = [
      { label: 'Check', run: submit, primary: true },
      {
        label: 'Hint',
        run: () => {
          hints++;
          // Hints never give away an accented letter the player would have to type.
          const first = name.normalize('NFD')[0];
          note(hints === 1 ? `It starts with <b>${first}</b>.` : `<b>${name.slice(0, 3)}…</b>, ${name.length} letters.`);
          answerBox?.focus();
        },
      },
      { label: 'I don’t know', run: () => settle(id, false, null, false) },
    ];
    void tick().then(() => answerBox?.focus());
  }
  let submitTyped: () => void = () => {};

  /* 2b. Written lessons: ScriptedLesson decides what happens, this page shows it. */

  let player = $state.raw<ScriptedLesson | null>(null);
  const scriptLeft = (region: LearnRegion) => {
    const r = progress.regions[region.id];
    return !!SCRIPTS[region.id] && !r?.done && (r?.lesson ?? 0) < SCRIPTS[region.id].lessons.length;
  };

  /** What a written lesson keeps in view, and the last view flown to. */
  let inView: { box: Rect; padding: number } | null = null;
  let lastView = '';
  function fitView(): void {
    if (mode !== 'lesson' || !inView) return;
    const view = JSON.stringify([inView.box, room()]);
    if (view === lastView) return;
    lastView = view;
    fly(inView.box, inView.padding);
  }
  // The buttons can grow into several rows (the name list): move the map clear of them.
  $effect(() => {
    void barHeight;
    untrack(fitView);
  });
  function showView({ marks = {}, can = [], names = [], drawings = [], room: later = [], terrain: tilted = false, territory: striped = false, view }: LessonView): void {
    territoryStriped = striped;
    sceneView = atLeast(boxOf(view ?? scope.ids), CLOSEST);
    paint(marks, can);
    label(names, territoryTag(striped));
    setDrawings(drawings);
    // The whole region, plus whatever this narration's drawings need. It holds still between lines.
    const frames = [...drawings, ...later].flatMap((d) => makeScene(d).frame ?? []);
    inView = { box: union([sceneView, ...frames]), padding: frames.length ? 0.96 : 0.9 };
    void tick().then(fitView);
    if (tilted) void tick().then(showTerrain);
    else hideTerrain();
  }

  function territoryTag(striped: boolean): MapLabel[] {
    const id = territory();
    if (!striped || !id) return [];
    if (id === FRENCH_GUIANA) return [{ x: learnMap.landmarks.places.frenchGuiana[0], y: learnMap.landmarks.places.frenchGuiana[1], text: 'Territory', dx: 48, dy: -8 }];
    const [x, y] = map.countries[indexOf(id)].label;
    return [{ x, y, text: 'Territory', dy: id === 'PRI' ? -18 : 0 }];
  }

  const host: LessonHost = {
    get progress() {
      return progress;
    },
    save,
    show: showView,
    say,
    note: (text) => void note(text),
    setButtons: (list) => (buttons = list),
    setNames: (names, run = () => {}) => (nameList = names && { names, run }),
    setTyping(submit) {
      answering = !!submit;
      typed = '';
      submitTyped = () => submit?.(typed);
      if (submit) void tick().then(() => answerBox?.focus());
    },
    submitTyping: () => submitTyped(),
    matchName(text) {
      const match = lessonMatcher.match(text, 'Forgiving');
      if (match.kind === 'empty') return '';
      return match.kind === 'country' ? (COUNTRIES[match.index]?.id ?? FRENCH_GUIANA) : null;
    },
    onPick: (run) => (onCountry = run),
    ripple,
    flash,
    later,
    speak,
    prepare: (text) => {
      if (sound) prepareLine(text);
    },
    clear() {
      stopTimer();
      onCountry = null;
      nameList = null;
      answering = false;
      buttons = [];
      results = null;
    },
    setTesting: (on) => (testing = on),
    next,
    finish: finishAssessment,
  };

  /** Grade a written lesson's assessment and show how it went. */
  function finishAssessment(result: AssessmentResult): void {
    const { region, order, name, continent: course } = lesson!;
    const missed = result.missed.map((m) => m.id);
    gradeFinal(progress, region!, missed, Date.now(), Math.random, result.passed);
    save();
    const { final } = SCRIPTS[region!.id];
    const before = progress.regions[region!.id]?.before;
    say('Final assessment', name);
    results = {
      result,
      name,
      summary: result.passed ? final.passed : final.notYet,
      before: before ? Object.values(before).filter(Boolean).length : null,
      reviewOn: reviewDate(progress, order, Date.now()),
    };
    speak(result.passed ? final.passed : final.notYet);
    showView({ marks: Object.fromEntries(order.map((id) => [id, (missed.includes(id) ? 'wrong' : 'correct') as Mark])), names: missed });
    const nextRegion = suggestRegion(progress, near, course) ?? suggestRegion(progress, near);
    buttons = result.passed
      ? [
          ...(nextRegion ? [{ label: `Next · ${nextRegion.name}`, run: () => enter(nextRegion.id), primary: true }] : []),
          { label: 'Back to the map', run: leave, primary: !nextRegion },
          ...(result.practice.length ? [{ label: 'Practice these countries', run: () => practiseRegion() }] : []),
        ]
      : [
          { label: 'Review these countries', run: () => player!.review(result.practice), primary: true },
          { label: 'Back to the map', run: leave },
        ];
  }

  /** From a finished written lesson into the adaptive loop. */
  function practiseRegion(): void {
    inView = null;
    next();
  }

  /* 3. Finishing a region. */

  function offerFinal(): void {
    if (player) return player.final();
    wipe();
    whole();
    regionRecord(progress, lesson!.region!.id).offered = true;
    save();
    const { order, pass, name } = lesson!;
    say('Ready to finish', `All ${order.length} are strong`, `Take the final check to complete ${name}: find ${pass} of the ${order.length} to pass.`);
    buttons = [
      { label: 'Take the final check', run: startFinal, primary: true },
      { label: 'Keep practicing', run: next },
    ];
  }

  function startFinal(): void {
    if (player) return player.final();
    check = { kind: 'final', queue: shuffle(lesson!.order), at: 0, hits: 0, missed: [] };
    finalQuestion();
  }

  function finalQuestion(): void {
    wipe();
    const c = check!;
    if (c.at >= c.queue.length) return finishFinal();
    const id = c.queue[c.at];
    whole();
    say(`Final check · ${c.at + 1} of ${c.queue.length}`, `Click ${nameOf(id)}`);
    paint({}, lesson!.order);
    const answer = (picked: string | null, anchor: RippleAnchor | null) => {
      onCountry = null;
      const hit = picked === id;
      if (!hit) c.missed.push(id);
      if (anchor) ripple(anchor, hit);
      paint(hit || !picked ? { [id]: 'correct' } : { [id]: 'correct', [picked]: 'wrong' });
      label(picked && !hit ? [id, picked] : [id]);
      note(hit ? 'Correct.' : picked ? `That was ${nameOf(picked)}.` : 'Here it is.');
      buttons = [];
      c.at++;
      later(finalQuestion, hit ? 700 : 1500);
    };
    onCountry = (picked, anchor) => answer(picked, anchor);
    buttons = [{ label: 'I don’t know', run: () => answer(null, null) }];
  }

  function finishFinal(): void {
    const { missed } = check!;
    const { region, order, pass } = lesson!;
    check = null;
    const passed = gradeFinal(progress, region!, missed, Date.now());
    save();
    const score = order.length - missed.length;
    if (passed) return complete(score, missed);
    wipe();
    say('Final check · not yet', `You found ${score} of ${order.length}`, `You need ${pass} to pass. <b>${listOf(missed.map(nameOf))}</b> will come back in practice.`);
    buttons = [
      { label: 'Back to practice', run: next, primary: true },
      { label: 'Try again', run: startFinal },
    ];
  }

  function complete(score: number, missed: string[]): void {
    wipe();
    whole();
    const { order, name, continent: course } = lesson!;
    paint(Object.fromEntries(order.map((id) => [id, (missed.includes(id) ? 'wrong' : 'correct') as Mark])));
    label(missed);
    const nextRegion = suggestRegion(progress, near, course);
    const named = order.filter((id) => progress.countries[id]?.named).length;
    say(
      'Region complete',
      name,
      `You found <b>${score} of ${order.length}</b>.` +
        (missed.length ? ` ${listOf(missed.map(nameOf))} will come back in practice.` : '') +
        ` Names mastered by typing: <b>${named} of ${order.length}</b>.` +
        (nextRegion ? `<br>Up next: <b>${nextRegion.name}</b>.` : course ? `<br>That is all of ${CONTINENT_NAMES[course]}.` : '<br>That is every region.'),
    );
    buttons = [
      ...(nextRegion ? [{ label: `Next · ${nextRegion.name}`, run: () => enter(nextRegion.id), primary: true }] : []),
      { label: 'Back to the map', run: leave, primary: !nextRegion },
      { label: 'Keep practicing', run: next },
    ];
  }

  /* ---------- the progress card ---------- */

  const cardTitle = $derived(
    mode === 'hub'
      ? `${levelCounts(progress, COURSE_COUNTRIES)[3]} / ${COURSE_COUNTRIES.length} solid`
      : lesson
        ? `${lesson.order.filter((id) => levelOf(progress, id) === 3).length} / ${lesson.order.length} strong`
        : '',
  );
  /** Names stay hidden until the first check is done, so the list doesn't give answers away. */
  const lessonListShown = $derived(
    !!lesson && !testing && (!lesson.region || progress.regions[lesson.region.id]?.tested || isStarted(progress, lesson.region)),
  );

  /** Widths (%) of the solid, getting there and weak parts of a progress bar. */
  function bar(ids: readonly string[]): { width: number; mark: 'solid' | 'fair' | 'weak' }[] {
    const counts = levelCounts(progress, ids);
    return ([3, 2, 1] as const).map((level) => ({ width: (100 * counts[level]) / ids.length, mark: (['weak', 'fair', 'solid'] as const)[level - 1] }));
  }

  function toggleFinal(): void {
    if (testing) {
      // Back to the lesson, or with none left, to the world map.
      testing = false;
      if (lesson?.region && scriptLeft(lesson.region)) next();
      else leave();
    } else if (check?.kind === 'final') next();
    else startFinal();
  }

  function startOver(): void {
    if (!resetArmed) {
      resetArmed = true;
      setTimeout(() => (resetArmed = false), 3500);
      return;
    }
    resetArmed = false;
    progress = emptyProgress();
    save();
    showHub();
  }

  // Repaint the map when the theme changes, from here or from any other toggle.
  $effect(() => {
    const colors = palette;
    if (status !== 'ready' || !stage) return;
    stage.setPalette(colors);
    untrack(() => {
      // Drawings carry their theme's colors, so remake them in place.
      scenes = scenes.map((s) => ({ ...s, scene: makeScene(s.drawing) }));
      drawOverlays();
      if (terrain) void showTerrain();
    });
  });

  /* ---------- start-up ---------- */

  /** A written lesson handles clicks itself, until it is finished. */
  const scriptPlaying = () => !!player && !!lesson?.region && (testing || !progress.regions[lesson.region.id]?.done);

  function handlePick(index: number | null, anchor: RippleAnchor): void {
    const id = index === null ? null : COUNTRIES[index].id;
    if (mode === 'hub') return hubClick(index, anchor);
    // The map data draws French Guiana as part of France: tell the two apart by where the click fell.
    if (id === 'FRA' && scope.ids.includes('SUR') && !(anchor.kind === 'place' && anchor.mapX > 400)) {
      if (scriptPlaying()) onCountry?.(FRENCH_GUIANA, anchor);
      else if (onCountry) note('That’s French Guiana, part of France. Try again.');
      return;
    }
    if (id && onCountry && (inCourse.has(id) || (id === territory() && scriptPlaying()))) onCountry(id, anchor);
  }

  onMount(() => {
    let cancelled = false;
    startTheme();
    cardOpen = !narrow();

    (async () => {
      progress = await store.load(learnProgressSchema);
      sound = (await store.load(learnSettingsSchema)).sound;
      try {
        const [mapData, learn] = await Promise.all([loadMapData(), loadLearnMap()]);
        if (cancelled) return;
        map = mapData;
        learnMap = learn;
        matcher = new NameMatcher(COUNTRIES.filter((c) => c.playable));
        lessonMatcher = new NameMatcher([
          ...COUNTRIES.filter((c) => c.playable),
          ...COUNTRIES.filter((c) => isTerritory(c.id)),
          { index: -1, name: 'French Guiana', fullName: 'French Guiana', aliases: ['French Guyana', 'Guyane', 'Guyane française'] },
        ]);
        near = regionNeighbors(geo);
        stage = new MapStage({ mapCanvas, globeCanvas, effectsCanvas, input: inputLayer }, map, PALETTES[theme], {
          onPick: handlePick,
          onHover: hubHover,
          layout: () => ({ area: room(), avoid: [] }),
        });
        stage.setFramed(false);
        stage.setMaxZoom(40);
        // Tiny island countries get a dot, as on the quiz map with its close-up panels closed (shown only in their region's lessons).
        stage.setIslandDots(map.countries.flatMap((c, i) => (c.globeDot ? [i] : [])));
        loadMapDetail(map, () => stage?.detailLoaded());
        status = 'ready';
        if (import.meta.env.DEV) {
          (window as unknown as Record<string, unknown>).__learn = { stage, progress: () => progress, lesson: () => lesson, player: () => player, enter, pick: (id: string) => handlePick(indexOf(id === FRENCH_GUIANA ? 'FRA' : id), { kind: 'screen', x: 0, y: 0 }) };
        }
        showHub();
        // Start on the world, then let the hub settle on its view.
        flyHub(0);
      } catch (error) {
        status = 'error';
        errorMessage = error instanceof Error ? error.message : String(error);
        say('Map did not load', 'Please refresh', errorMessage);
      }
    })();

    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      stage?.resize();
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!stage) return;
        lastView = '';
        terrain?.view.resize();
        if (mode === 'hub') flyHub(0);
        else whole(0);
      }, 150);
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
      stopTimer();
      clearScenes();
      terrainRequest++;
      dropTerrain();
      stage?.destroy();
    };
  });
</script>

<svelte:window
  onkeydown={(e) => {
    if (status !== 'ready') return;
    if (e.key === 'Escape') {
      if (mode === 'lesson') leave();
      return;
    }
    if (e.key !== 'Enter' || e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
    buttons.find((b) => b.primary)?.run();
  }}
/>

<div class="learn" class:lesson={mode === 'lesson'}>
  <canvas class="layer" bind:this={mapCanvas} aria-hidden="true"></canvas>
  <canvas class="layer" bind:this={globeCanvas} style="display: none" aria-hidden="true"></canvas>
  <div class="layer terrain" class:shown={terrainShown} bind:this={terrainLayer} aria-hidden="true">
    <span bind:this={terrainLabel}>Andes Mountains</span>
  </div>
  <canvas class="layer effects" bind:this={effectsCanvas} aria-hidden="true"></canvas>
  <div
    class="input"
    bind:this={inputLayer}
    role="application"
    aria-label={mode === 'hub' ? 'World map. Click a continent to start learning it.' : 'Map of the region being learned.'}
    onpointermove={(e) => (pointer = { x: e.clientX, y: e.clientY })}
  ></div>

  {#if mode === 'lesson'}
    <!-- The map fades out under the heading, so the text always reads clearly. -->
    <div class="fade" style:height="{headerBottom + 70}px" aria-hidden="true"></div>
  {/if}

  <header class="header" aria-live="polite" bind:this={header} bind:offsetHeight={headerHeight}>
    <small>{head.kicker}</small>
    {#if head.title}<strong>{head.title}</strong>{/if}
    <!-- Teaching text is the app's own, with <b> for emphasis. -->
    {#if head.text}<p>{@html head.text}</p>{/if}
    {#if mixedNote}
      <p class="aside">Questions are now mixed, not one country at a time. It feels harder, and that is why it sticks.</p>
    {/if}
  </header>

  <SiteHeader variant="float" current="learn" />
  {#if mode === 'lesson'}
    <div class="back">
      <button class="btn" onclick={leave}>← Map</button>
      <button class="btn" aria-pressed={sound} onclick={toggleSound}>Sound {sound ? 'on' : 'off'}</button>
    </div>
  {/if}

  {#if mode === 'hub' && status === 'ready'}
    <div class="legend" aria-label="Key">
      <span><i class="muted"></i>Not started</span>
      <span><i class="weak"></i>Weak</span>
      <span><i class="fair"></i>Getting there</span>
      <span><i class="solid"></i>Solid</span>
    </div>
  {/if}

  {#if results}
    <AssessmentResults {...results} />
  {/if}

  <div class="bar" bind:offsetHeight={barHeight}>
    {#if nameList}
      <div class="buttons names" role="group" aria-label="Country names">
        {#each nameList.names as { id, label } (id)}
          <button class="btn" onclick={() => nameList?.run(id)}>{label}</button>
        {/each}
      </div>
    {/if}
    {#if answering}
      <form
        class="answer"
        onsubmit={(e) => {
          e.preventDefault();
          submitTyped();
        }}
      >
        <input
          bind:this={answerBox}
          bind:value={typed}
          aria-label="Country name"
          placeholder="Country name"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          enterkeyhint="go"
        />
      </form>
    {/if}
    <div class="buttons">
      {#each buttons as button (button.label)}
        <button class="btn" class:go={button.primary} onclick={button.run}>{button.label}</button>
      {/each}
    </div>
  </div>

  {#if tip && mode === 'hub'}
    <div class="tip" style:left="{Math.min(pointer.x + 14, (typeof window === 'undefined' ? 1200 : window.innerWidth) - 200)}px" style:top="{pointer.y + 16}px">
      <b>{tip.name}</b> · {tip.solid} / {tip.size} solid<br />Click to learn · {tip.next}
    </div>
  {/if}

  <section class="card" aria-label="Progress">
    <div class="head">
      <h2>{status === 'ready' ? cardTitle : 'Progress'}</h2>
      <button class="btn small" aria-expanded={cardOpen} onclick={() => (cardOpen = !cardOpen)}>{cardOpen ? 'Hide' : 'Show'}</button>
    </div>
    {#if cardOpen && status === 'ready'}
      <div class="body">
        {#if mode === 'hub'}
          {#each CONTINENT_ORDER as cont (cont)}
            <button
              class="row"
              class:next={upNext?.continent === cont}
              onclick={() => startContinent(cont)}
              onmouseenter={() => {
                hovered = cont;
                drawOverlays();
              }}
              onmouseleave={() => {
                hovered = null;
                drawOverlays();
              }}
            >
              <span class="name">{CONTINENT_NAMES[cont]}</span>
              <span class="progress">{#each bar(continentCountries(cont)) as part (part.mark)}<i class={part.mark} style:width="{part.width}%"></i>{/each}</span>
            </button>
          {/each}
        {:else if lesson}
          {#if lessonListShown}
            <div class="line">
              <span>{lesson.name}</span>
              <span>{lesson.region && progress.regions[lesson.region.id]?.done ? 'Complete ✓' : 'In progress'}</span>
            </div>
            {#each lesson.order as id (id)}
              {@const level = levelOf(progress, id)}
              {@const word = ['Not started', 'Weak', 'Getting there', 'Solid'][level]}
              <div class="line">
                <span>{level ? nameOf(id) : '· · ·'}{progress.countries[id]?.named ? ' ★' : ''}</span>
                <i class="pip {['muted', 'weak', 'fair', 'solid'][level]}" role="img" aria-label={word} title={word}></i>
              </div>
            {/each}
            {#if lesson.order.some((id) => progress.countries[id]?.named)}
              <div class="line">★ name typed correctly</div>
            {/if}
          {:else}
            <div class="line">{testing ? 'Hidden during the assessment' : player ? 'Appears after the initial assessment' : 'Appears after the first check'}</div>
          {/if}
        {/if}
      </div>
      {#if mode === 'lesson' && lesson?.region && (lessonListShown || (testing && progress.regions[lesson.region.id]?.tested))}
        <div class="foot">
          <button class="btn wide" onclick={toggleFinal}>{testing ? 'Leave assessment' : check?.kind === 'final' ? 'Leave final check' : player ? 'Take final assessment' : 'Take final check'}</button>
        </div>
      {/if}
      <div class="foot split">
        <button class="btn" onclick={toggleTheme}>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
        <button class="btn" onclick={startOver}>{resetArmed ? 'Sure?' : 'Start over'}</button>
      </div>
    {/if}
  </section>
</div>

<style>
  .learn {
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: var(--ocean);
    -webkit-user-select: none;
    user-select: none;
  }
  .layer {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
  }
  .effects {
    z-index: 3;
    pointer-events: none;
  }
  /* The 3D view of the Andes, cross-faded over the flat map. */
  .terrain {
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.5s;
  }
  .terrain.shown {
    opacity: 1;
  }
  .terrain :global(canvas) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .terrain span {
    position: absolute;
    top: 0;
    left: 0;
    font: 600 18px var(--serif);
    color: var(--ink);
    white-space: nowrap;
    text-shadow:
      0 0 3px var(--halo),
      0 0 6px var(--halo),
      0 0 10px var(--halo);
  }
  .names {
    max-width: 620px;
  }
  .input {
    position: absolute;
    inset: 0;
    z-index: 1;
    cursor: var(--map-cursor);
    touch-action: none;
  }
  .input:global(.dragging) {
    cursor: grabbing;
  }
  .fade {
    position: absolute;
    z-index: 2;
    top: 0;
    left: 0;
    right: 0;
    background: linear-gradient(to bottom, var(--ocean) 0, var(--ocean) calc(100% - 140px), transparent);
    pointer-events: none;
    transition: height 0.3s;
  }

  /* The prompt, as in the quiz: kicker, serif title, a line of teaching text. */
  .header {
    position: absolute;
    z-index: 2;
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    width: min(640px, calc(100% - 620px));
    min-width: 300px;
    text-align: center;
    pointer-events: none;
    text-shadow:
      0 0 3px var(--halo),
      0 0 6px var(--halo),
      0 0 10px var(--halo);
  }
  .header small {
    display: block;
    font: 500 10px var(--sans);
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--dim);
  }
  .header strong {
    display: block;
    font: 500 clamp(26px, 3.4vw, 42px) / 1.15 var(--serif);
    color: var(--ink);
    margin: 2px 0 4px;
    overflow-wrap: break-word;
  }
  .header p {
    margin: 0 auto;
    max-width: 560px;
    font: 400 15px/1.45 var(--sans);
    color: var(--ink);
  }
  .header p :global(b) {
    font-weight: 500;
  }
  .header p :global(small) {
    display: block;
    margin-top: 4px;
    font: 400 13px var(--sans);
    letter-spacing: 0;
    text-transform: none;
    color: var(--dim);
  }
  .header .aside {
    margin-top: 8px;
    font-size: 12px;
    color: var(--dim);
  }

  /* Below the site header's mark and links. */
  .back {
    position: absolute;
    z-index: 2;
    display: flex;
    gap: 8px;
    top: 92px;
    left: 20px;
  }

  /* Buttons along the bottom, the main one filled. */
  .bar {
    position: absolute;
    z-index: 4;
    left: 50%;
    bottom: 16px;
    transform: translateX(-50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    width: max-content;
    max-width: calc(100% - 24px);
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }
  .bar .btn {
    padding: 8px 14px;
  }
  .btn.go {
    background: var(--ink);
    color: var(--surface);
    border-color: var(--ink);
  }
  .answer input {
    width: min(280px, 80vw);
    padding: 8px 10px;
    font: 500 15px var(--mono);
    text-align: center;
    color: var(--ink);
    background: var(--surface);
    border: 1px solid var(--ink);
    border-radius: 0;
    outline: none;
    -webkit-user-select: text;
    user-select: text;
  }
  .answer input:focus-visible {
    border-color: var(--sky);
    box-shadow: 0 0 0 1px var(--sky);
  }

  .legend {
    position: absolute;
    z-index: 2;
    left: 50%;
    bottom: 62px;
    transform: translateX(-50%);
    display: flex;
    gap: 14px;
    font: 400 10px var(--mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--dim);
    white-space: nowrap;
    pointer-events: none;
  }
  .legend i {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 5px;
    vertical-align: -1px;
    border: 1px solid var(--coast);
  }
  .muted {
    background: var(--land);
  }
  .weak {
    background: var(--no-fill);
  }
  .fair {
    background: var(--fair-fill);
  }
  .solid {
    background: var(--ok-fill);
  }

  .tip {
    position: fixed;
    z-index: 5;
    padding: 5px 8px;
    background: var(--surface);
    border: 1px solid var(--ink);
    font: 400 11px var(--mono);
    white-space: nowrap;
    pointer-events: none;
  }
  .tip b {
    font-weight: 500;
  }

  /* The progress card, styled like the quiz card. */
  .card {
    position: absolute;
    z-index: 4;
    top: 12px;
    right: 16px;
    width: 250px;
    background: var(--surface);
    border: 1px solid var(--ink);
  }
  .card .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 10px;
  }
  .card h2 {
    margin: 0;
    font: 500 11px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .small {
    padding: 3px 7px;
  }
  .body {
    border-top: 1px solid var(--divider);
    padding: 8px 10px;
    max-height: calc(100vh - 190px);
    overflow-y: auto;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    width: calc(100% + 8px);
    margin: 0 -4px;
    padding: 3px 4px;
    border: 0;
    background: none;
    color: var(--dim);
    text-align: left;
    cursor: pointer;
  }
  .row:hover {
    background: var(--divider);
  }
  .row .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font: 400 12px var(--sans);
  }
  .row.next .name::before {
    content: '→ ';
    color: var(--sky);
  }
  .progress {
    display: flex;
    flex: none;
    width: 54px;
    height: 8px;
    border: 1px solid var(--border);
    background: var(--off);
  }
  .progress i {
    display: block;
    height: 100%;
  }
  .line {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 2.5px 0;
    font: 400 11px var(--mono);
    color: var(--dim);
  }
  .line span:first-child {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* One square per country, in the map key's colors: blank, red, yellow, green. */
  .pip {
    flex: none;
    width: 10px;
    height: 10px;
    border: 1px solid var(--coast);
  }
  .foot {
    border-top: 1px solid var(--divider);
    padding: 8px 10px;
  }
  .foot.split {
    display: flex;
    gap: 6px;
  }
  .foot .btn {
    flex: 1;
    padding: 6px 4px;
    font-size: 10px;
  }
  .wide {
    width: 100%;
  }

  @media (max-width: 900px) {
    .header {
      width: calc(100% - 20px);
      min-width: 0;
      top: 108px;
    }
    .card {
      top: 8px;
      right: 8px;
      width: 188px;
    }
    .back {
      top: 58px;
    }
    .legend {
      gap: 8px;
      font-size: 9px;
      bottom: 100px;
    }
  }
</style>
