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
   * that: pairs of countries, each followed by a quiz, then the final check.
   */
  import { onMount, tick, untrack } from 'svelte';
  import { COUNTRIES, COUNTRY_BY_ID } from '#lib/countries.ts';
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
    reviewPool,
    slipping,
    suggestRegion,
    teachingOrder,
    type LearnGeo,
  } from '#lib/learning/course.ts';
  import { loadLearnMap, type LearnMap } from '#lib/learning/learnMap.ts';
  import { emptyProgress, learnProgressSchema, type LearnProgress } from '#lib/learning/progress.ts';
  import { CONTINENT_NAMES, CONTINENT_ORDER, LABEL_NUDGE, type LearnContinent, type LearnRegion } from '#lib/learning/regions.ts';
  import { bordersText, cueFor, labelOf, listOf, nameOf, pairNote } from '#lib/learning/teaching.ts';
  import { buildScene, type Scene } from '#lib/learning/scenes.ts';
  import { MAX_RETRIES, SCRIPTS, quizFor, requeue, type SceneName, type ScriptQuestion } from '#lib/learning/scripts.ts';
  import type { RippleAnchor } from '#lib/map/effects.ts';
  import type { MapLabel, MapOverlay, Rect } from '#lib/map/flatMap.ts';
  import { loadMapData, loadMapDetail, type MapData } from '#lib/map/mapData.ts';
  import { PALETTES, type Mark } from '#lib/map/palette.ts';
  import { MapStage } from '#lib/map/stage.ts';
  import { store } from '#lib/state/storage.ts';
  import { startTheme, themeState, toggleTheme } from '#lib/state/themeState.svelte.ts';
  import SiteHeader from '../SiteHeader.svelte';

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

  /* ---------- map ---------- */

  let mapCanvas: HTMLCanvasElement;
  let globeCanvas: HTMLCanvasElement;
  let effectsCanvas: HTMLCanvasElement;
  let inputLayer: HTMLDivElement;
  let stage: MapStage | null = null;
  let map: MapData;
  let learnMap: LearnMap;
  let matcher: NameMatcher;
  let near: Map<string, Set<string>>;
  const palette = $derived(PALETTES[theme]);

  const indexOf = (id: string) => COUNTRY_BY_ID.get(id)!.index;
  const inCourse = new Set(COURSE_COUNTRIES);
  const geo: LearnGeo = {
    neighbors: (id) => (COUNTRY_BY_ID.get(id)?.neighbors ?? []).filter((n) => inCourse.has(n)),
    area: (id) => map.countries[indexOf(id)].area,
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
  };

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
    return { x0: 30, x1: w - (!narrow() && cardOpen ? 290 : 30), y0: narrow() ? 300 : 185, y1: h - (answering ? 120 : 70) };
  }

  const union = (boxes: Rect[]): Rect => ({
    x0: Math.min(...boxes.map((b) => b.x0)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  });
  const boxOf = (ids: readonly string[]) => union(ids.map((id) => learnMap.focus[indexOf(id)]!));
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
        if (mode === 'lesson') quiet.add(country.index);
        else marks.set(country.index, 'faint');
        continue;
      }
      if (mode === 'hub') {
        const mark = STATUS_MARKS[levelOf(progress, id)];
        if (mark) marks.set(country.index, mark);
      } else if (answers[id]) marks.set(country.index, answers[id]);
      else if (!pool.has(id)) quiet.add(country.index);
    }
    stage.setMarks(marks);
    stage.setQuiet(quiet);
    // Small countries get a dot only while their own region is being learned.
    const dotted = new Set(mode === 'lesson' ? scope.ids.map(indexOf) : []);
    stage.setDotsShown((index) => dotted.has(index));
    const clickable = new Set(can.map(indexOf));
    stage.setHoverable(mode === 'hub' ? () => false : (index) => clickable.has(index));
    drawOverlays();
  }

  /** Your map's line weights, in pixels: lighter than a lesson's, so the colors carry the map. */
  const HUB_LINES = { border: 0.35, coast: 0.35, continent: 1.3, upNext: 1.8, hover: 1.8 };
  const LESSON_LINES = { border: 0.7, coast: 0.65 };
  $effect(() => {
    const lines = mode === 'hub' ? HUB_LINES : LESSON_LINES;
    if (status === 'ready') stage?.setLineWidths(lines);
  });

  function drawOverlays(): void {
    if (!stage) return;
    const ink = palette.ink;
    const list: MapOverlay[] = [];
    if (mode === 'hub') {
      for (const path of learnMap.continents.values()) list.push({ path, color: ink, width: HUB_LINES.continent, alpha: 0.5 });
      if (upNext) list.push({ path: learnMap.continents.get(upNext.continent)!, color: palette.target, width: HUB_LINES.upNext });
      if (hovered) list.push({ path: learnMap.continents.get(hovered)!, color: ink, width: HUB_LINES.hover });
    }
    if (mode === 'lesson' && scope.region) {
      // The region's own edge, crisp against the quiet land around it.
      list.push({ path: learnMap.regions.get(scope.region.id)!, color: palette.coast, width: 0.8 });
    }
    const now = performance.now();
    for (const s of scenes) {
      const alpha = sceneAlpha(s, now);
      if (alpha > 0) for (const overlay of s.scene.overlays) list.push({ ...overlay, alpha: (overlay.alpha ?? 1) * alpha });
    }
    stage.setOverlays(list);
  }

  /** Name these countries on the map. */
  function label(ids: readonly string[], more: readonly MapLabel[] = []): void {
    stage?.setLabels([
      ...ids.map((id) => {
        const [x, y] = map.countries[indexOf(id)].label;
        const [dx, dy] = LABEL_NUDGE[id] ?? [0, 0];
        return { x, y, text: labelOf(id), dx, dy };
      }),
      ...more,
    ]);
  }

  /* Drawings over the map in a written lesson. They fade in, and some fade out again by themselves. */

  const SCENE_FADE = 450;
  let scenes: { name: SceneName; scene: Scene; start: number }[] = [];
  let sceneFrame = 0;
  let sceneTimer: ReturnType<typeof setTimeout> | null = null;

  function sceneAlpha({ scene, start }: (typeof scenes)[number], now: number): number {
    const age = now - start;
    const left = scene.hold === undefined ? Infinity : scene.hold - age;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return left > 0 ? 1 : 0;
    return Math.max(0, Math.min(1, age / SCENE_FADE, left / SCENE_FADE));
  }

  const makeScene = (name: SceneName) =>
    buildScene(name, learnMap, theme, palette, (id) => (map.levels[1] ?? map.levels[0]).fills[indexOf(id)], (id) => learnMap.focus[indexOf(id)]!);

  function showScene(name: SceneName): Scene {
    const scene = makeScene(name);
    scenes.push({ name, scene, start: performance.now() });
    runScenes();
    return scene;
  }

  /** Redraw while a drawing is fading, and wake up again when one is due to fade out. */
  function runScenes(): void {
    cancelAnimationFrame(sceneFrame);
    if (sceneTimer) clearTimeout(sceneTimer);
    drawOverlays();
    const now = performance.now();
    const ends = scenes.flatMap((s) => (s.scene.hold === undefined ? [] : [s.start + s.scene.hold]));
    const fading = scenes.some((s) => now - s.start < SCENE_FADE) || ends.some((end) => now > end - SCENE_FADE && now < end);
    if (fading) sceneFrame = requestAnimationFrame(runScenes);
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

  /** Clear the question: no clicks, plain colors, no names. */
  function wipe(): void {
    stopTimer();
    clearScenes();
    onCountry = null;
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
      stage?.setLabels([signpost]);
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

  function hubClick(id: string | null): void {
    const region = id ? REGION_OF.get(id) : undefined;
    if (region) startContinent(region.continent);
  }

  function hubHover(index: number | null): void {
    if (mode !== 'hub') return;
    const next = index === null ? null : (REGION_OF.get(COUNTRIES[index].id)?.continent ?? null);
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
    progress.current = regionId;
    const order = teachingOrder(region, geo);
    lesson = { region, name: region.name, order, pass: passMark(order.length), continent: region.continent };
    scopeLesson();
    sinceRevisit = 0;
    save();
    paint();
    whole();
    const script = SCRIPTS[regionId];
    const untouched = !regionRecord(progress, regionId).tested && !isStarted(progress, region);
    if (untouched && script) greet();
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
      SCRIPTS[lesson!.region!.id]
        ? 'Click the ones you know. Not sure? Press <b>No idea</b>.'
        : `A quick check of all ${lesson!.order.length} countries, then lessons built around the ones you miss. A guess is fine, because a miss is where learning starts. Press <b>No idea</b> if you have none.`,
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
        : SCRIPTS[lesson!.region!.id]
          ? hits
            ? 'We’ll skip the introductions for those, and still quiz you on them.'
            : 'We’ll take them two at a time.'
          : 'Lessons start with the big anchor countries and move from neighbor to neighbor.',
    );
    buttons = [{ label: 'Start learning', run: next, primary: true }];
  }

  /* 2. The practice loop. */

  const allSolid = () => lesson!.order.every((id) => levelOf(progress, id) === 3);

  function next(): void {
    check = null;
    asking = null;
    const region = lesson!.region;
    const r = region ? regionRecord(progress, region.id) : null;
    scopeLesson();
    if (region && scriptLeft(region)) return startScriptLesson();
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
    if (asking) return settleScripted(asking, right, picked, helped, typedAnswer);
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

  function ripple(anchor: RippleAnchor, right: boolean): void {
    stage?.addRipple({ anchor, start: performance.now(), life: 900, color: right ? palette.correct : palette.wrong });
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

  /* 2b. Written lessons (scripts.ts). */

  /** The scripted question on screen. Clicks straight after meeting a country are only a warm-up, so they aren't `counted`. */
  let asking: { question: ScriptQuestion; counted: boolean } | null = null;
  /** What is left of the current lesson: introductions, warm-up clicks, then its quiz. */
  let steps: (() => void)[] = [];
  let quiz: { queue: ScriptQuestion[]; misses: Map<string, number> } = { queue: [], misses: new Map() };

  const scriptLeft = (region: LearnRegion) => {
    const r = progress.regions[region.id];
    return !!SCRIPTS[region.id] && !r?.done && (r?.lesson ?? 0) < SCRIPTS[region.id].lessons.length;
  };
  const script = () => SCRIPTS[lesson!.region!.id];
  const scriptLesson = () => regionRecord(progress, lesson!.region!.id).lesson;

  /** "Lesson 2 of 6"; the closing mix has no new countries, so it isn't numbered. */
  function lessonTag(): string {
    const { lessons } = script();
    return lessons[scriptLesson()].meet.length ? `Lesson ${scriptLesson() + 1} of ${lessons.filter((l) => l.meet.length).length}` : 'Last mix';
  }

  /** A first-ever lesson opens with a welcome. */
  function greet(): void {
    if (COURSE_COUNTRIES.some((id) => levelOf(progress, id) > 0)) return introduce();
    wipe();
    whole();
    say('Learn', script().welcome.title, script().welcome.text);
    buttons = [{ label: 'Start', run: introduce, primary: true }];
  }

  /** The region at a glance, one line at a time, each with its drawing. */
  function introduce(): void {
    wipe();
    whole();
    paint(Object.fromEntries(lesson!.order.map((id) => [id, 'target' as Mark])));
    const { intro } = script();
    say('Learn', lesson!.name);
    buttons = [{ label: 'Skip intro', run: welcome }];
    const line = (at: number) => {
      const { text, scene } = intro[at];
      note([head.text, text].filter(Boolean).join(' '));
      if (scene) {
        showScene(scene);
        label([], scenes.flatMap((s) => s.scene.labels));
      }
      if (at + 1 < intro.length) later(() => line(at + 1), 2600);
      else buttons = [{ label: 'Continue', run: welcome, primary: true }];
    };
    line(0);
  }

  /** Begin, or come back to, the current lesson. Countries already known skip their introduction. */
  function startScriptLesson(): void {
    const current = script().lessons[scriptLesson()];
    const fresh = current.meet.filter((id) => levelOf(progress, id) === 0);
    const { aside } = current;
    steps = [
      ...fresh.flatMap((id) => [() => meetScripted(id), () => ask({ id, kind: 'click' }, false)]),
      ...(aside ? [() => sayAside(aside)] : []),
      () => {
        quiz = { queue: quizFor(current, fresh.at(-1) ?? null), misses: new Map() };
        quizNext();
      },
    ];
    step();
  }
  const step = () => steps.shift()?.();

  function meetScripted(id: string): void {
    wipe();
    paint({ [id]: 'target' });
    const name = script().scenes[id];
    const scene = name ? showScene(name) : null;
    if (scene?.frame) fly(union([boxOf(scope.ids), scene.frame]), 0.95);
    else whole();
    label([id], scene?.labels);
    say(`${lessonTag()} · New country`, nameOf(id), cueFor(id, geo));
    buttons = [
      {
        label: 'Got it',
        run: () => {
          meet(progress, id, Date.now());
          save();
          step();
        },
        primary: true,
      },
    ];
  }

  function sayAside({ title, text, scene }: { title: string; text: string; scene?: SceneName }): void {
    wipe();
    whole();
    if (scene) label([], showScene(scene).labels);
    say(lessonTag(), title, text);
    buttons = [{ label: 'Got it', run: step, primary: true }];
  }

  function quizNext(): void {
    const question = quiz.queue.shift();
    if (question) return ask(question, true);
    regionRecord(progress, lesson!.region!.id).lesson++;
    save();
    next();
  }

  function ask(question: ScriptQuestion, counted: boolean): void {
    wipe();
    asking = { question, counted };
    progress.last = question.id;
    if (question.kind === 'click') findIt(question.id);
    else if (question.kind === 'type') typeIt(question.id);
    else chooseName(question.id);
    head = { ...head, kicker: counted ? `${lessonTag()} · Quiz` : lessonTag() };
  }

  /** Easier than typing: pick the highlighted country's name from three. */
  function chooseName(id: string): void {
    whole();
    paint({ [id]: 'target' });
    const met = shuffle(scope.ids.filter((x) => x !== id && levelOf(progress, x) > 0));
    const beside = geo.neighbors(id);
    // Neighbors first: they are the ones worth telling apart.
    met.sort((a, b) => Number(beside.includes(b)) - Number(beside.includes(a)));
    say('', 'Which country is this?');
    buttons = shuffle([id, ...met.slice(0, 2)]).map((x) => ({ label: nameOf(x), run: () => settle(id, x === id, x, false) }));
  }

  /** Score a scripted answer. A miss shows the country, has it clicked, and brings it back two questions later. */
  function settleScripted({ question, counted }: NonNullable<typeof asking>, right: boolean, picked: string | null, helped: boolean, typedAnswer: boolean): void {
    const { id } = question;
    asking = null;
    onCountry = null;
    answering = false;
    buttons = [];
    if (counted) markAnswer(progress, id, { right, picked, helped, typed: typedAnswer }, Date.now());
    save();
    whole();
    const advance = counted ? quizNext : step;
    if (right) {
      paint({ [id]: 'correct' });
      label([id]);
      say(head.kicker, `Yes, ${nameOf(id)}`);
      later(advance, 1000);
      return;
    }
    if (counted) {
      const misses = (quiz.misses.get(id) ?? 0) + 1;
      quiz.misses.set(id, misses);
      if (misses <= MAX_RETRIES) quiz.queue = requeue(quiz.queue, question, scope.ids.filter((x) => levelOf(progress, x) > 0));
    }
    const other = picked && scope.ids.includes(picked) ? picked : null;
    paint(other ? { [id]: 'correct', [other]: 'wrong' } : { [id]: 'correct' }, [id]);
    label(other ? [id, other] : [id]);
    say(picked ? `Not quite · that’s ${nameOf(picked)}` : 'Here it is', `Click ${nameOf(id)}`, script().reminders[id] ?? cueFor(id, geo));
    onCountry = (clicked, anchor) => {
      if (clicked !== id) return;
      onCountry = null;
      ripple(anchor, true);
      later(advance, 500);
    };
  }

  /* 3. Finishing a region. */

  function offerFinal(): void {
    wipe();
    whole();
    regionRecord(progress, lesson!.region!.id).offered = true;
    save();
    const { order, pass, name } = lesson!;
    if (SCRIPTS[lesson!.region!.id]) say('Final check', `Find all ${order.length}`, `Nothing stays filled in. Find ${pass} to complete ${name}.`);
    else say('Ready to finish', `All ${order.length} are strong`, `Take the final check to complete ${name}: find ${pass} of the ${order.length} to pass.`);
    buttons = [
      { label: 'Take the final check', run: startFinal, primary: true },
      { label: 'Keep practicing', run: next },
    ];
  }

  function startFinal(): void {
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
    !!lesson && (!lesson.region || progress.regions[lesson.region.id]?.tested || isStarted(progress, lesson.region)),
  );

  /** Widths (%) of the solid, getting there and weak parts of a progress bar. */
  function bar(ids: readonly string[]): { width: number; mark: 'solid' | 'fair' | 'weak' }[] {
    const counts = levelCounts(progress, ids);
    return ([3, 2, 1] as const).map((level) => ({ width: (100 * counts[level]) / ids.length, mark: (['weak', 'fair', 'solid'] as const)[level - 1] }));
  }

  function toggleFinal(): void {
    if (check?.kind === 'final') next();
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
      scenes = scenes.map((s) => ({ ...s, scene: makeScene(s.name) }));
      drawOverlays();
    });
  });

  /* ---------- start-up ---------- */

  function handlePick(index: number | null, anchor: RippleAnchor): void {
    const id = index === null ? null : COUNTRIES[index].id;
    if (mode === 'hub') return hubClick(id && inCourse.has(id) ? id : null);
    // The map data draws French Guiana as part of France: a click there is no wrong answer.
    if (id === 'FRA' && scope.ids.includes('SUR')) {
      if (asking) note('That’s French Guiana, part of France. Try again.');
      return;
    }
    if (id && inCourse.has(id) && onCountry) onCountry(id, anchor);
  }

  onMount(() => {
    let cancelled = false;
    startTheme();
    cardOpen = !narrow();

    (async () => {
      progress = await store.load(learnProgressSchema);
      try {
        const [mapData, learn] = await Promise.all([loadMapData(), loadLearnMap()]);
        if (cancelled) return;
        map = mapData;
        learnMap = learn;
        matcher = new NameMatcher(COUNTRIES.filter((c) => c.playable));
        near = regionNeighbors(geo);
        stage = new MapStage({ mapCanvas, globeCanvas, effectsCanvas, input: inputLayer }, map, PALETTES[theme], {
          onPick: handlePick,
          onHover: hubHover,
          layout: () => ({ area: room(), avoid: [] }),
        });
        stage.setFramed(false);
        // Tiny island countries get a dot, as on the quiz map with its close-up panels closed (shown only in their region's lessons).
        stage.setIslandDots(map.countries.flatMap((c, i) => (c.globeDot ? [i] : [])));
        loadMapDetail(map, () => stage?.detailLoaded());
        status = 'ready';
        if (import.meta.env.DEV) {
          (window as unknown as Record<string, unknown>).__learn = { stage, progress: () => progress, lesson: () => lesson, pick: (id: string) => handlePick(indexOf(id), { kind: 'screen', x: 0, y: 0 }) };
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
    <button class="btn back" onclick={leave}>← Map</button>
  {/if}

  {#if mode === 'hub' && status === 'ready'}
    <div class="legend" aria-label="Key">
      <span><i class="muted"></i>Not started</span>
      <span><i class="weak"></i>Weak</span>
      <span><i class="fair"></i>Getting there</span>
      <span><i class="solid"></i>Solid</span>
    </div>
  {/if}

  <div class="bar">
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
            <div class="line">Appears after the first check</div>
          {/if}
        {/if}
      </div>
      {#if mode === 'lesson' && lesson?.region && lessonListShown}
        <div class="foot">
          <button class="btn wide" onclick={toggleFinal}>{check?.kind === 'final' ? 'Leave final check' : 'Take final check'}</button>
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
