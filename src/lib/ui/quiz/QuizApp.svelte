<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { COUNTRIES } from '#lib/countries.ts';
  import { playCorrect, playWrong } from '#lib/audio/tones.ts';
  import { prepareName, speakName, stopName } from '#lib/audio/names.ts';
  import { NameMatcher } from '#lib/games/names.ts';
  import {
    answer,
    buildPool,
    countryListEmpty,
    isComplete,
    nextQuestion,
    startRound,
    type AnswerResult,
    type Guess,
    type QuizCountry,
    type RoundRules,
    type RoundState,
  } from '#lib/games/quiz.ts';
  import type { RippleAnchor } from '#lib/map/effects.ts';
  import type { Rect } from '#lib/map/flatMap.ts';
  import { loadIslandPanels, type IslandPanel } from '#lib/map/islandPanels.ts';
  import { loadMapData, loadMapDetail, type MapData } from '#lib/map/mapData.ts';
  import { PALETTES, type Mark } from '#lib/map/palette.ts';
  import { MapStage, type ViewMode } from '#lib/map/stage.ts';
  import {
    bestTimeKey,
    quizSettingsSchema,
    quizStatsSchema,
    type QuizSettings,
    type QuizStats,
  } from '#lib/state/settings.ts';
  import { store } from '#lib/state/storage.ts';
  import { setThemeChoice, startTheme, themeState } from '#lib/state/themeState.svelte.ts';
  import SiteHeader from '../SiteHeader.svelte';
  import IslandPanels from './IslandPanels.svelte';
  import OptionsCard from './OptionsCard.svelte';
  import SettingsDialog from './SettingsDialog.svelte';
  import ResultsPanel, { type RoundResults } from './ResultsPanel.svelte';
  import { inRegions, isWholeWorld, type RegionChip } from '#lib/games/regions.ts';
  import { LEVEL_SIZE } from '#lib/games/fame.ts';

  /** Pause after an answer before the next question (ms): short, so fast players keep their rhythm. */
  const FEEDBACK_DELAY = 100;
  /** Clicks this soon (ms) after a new question appears are ignored, so a double-click can't answer it by accident. */
  const CLICK_GUARD = 200;
  /** When the current question appeared, and when the mouse button or finger last went down (performance.now()). */
  let questionShownAt = 0;
  let lastPressAt = 0;
  /** Delay before the "here it was" ripple after a wrong answer (ms). */
  const TARGET_RIPPLE_DELAY = 350;
  const ANSWER_RIPPLE_LIFE = 2600;
  const MISS_RIPPLE_LIFE = 900;
  const TICKER_LINES = 6;
  /** With "Fade", how long an answered country keeps its color (ms). */
  const FADE_AFTER = 2500;
  /** A short pause after the last answer, so its feedback shows before the results window opens. */
  const RESULTS_DELAY = 700;
  /** How long the text box flashes red after a wrong typed answer (ms). */
  const FLASH_MS = 450;
  /** Settings that apply at once; changing any other one restarts the round. */
  const LIVE_SETTINGS: readonly (keyof QuizSettings)[] = ['view', 'panelsOpen', 'sound', 'answered'];

  interface Props {
    /**
     * The page's own regions (a region's page, or every continent on the world
     * page): each visit starts on them, the map framed on them, and a choice of
     * regions or level made in Settings lasts only for the visit.
     */
    regions?: RegionChip[];
  }
  let { regions }: Props = $props();

  let settings = $state<QuizSettings>(quizSettingsSchema.defaults());
  /**
   * On a region's page, the regions and level saved for the main quiz,
   * kept as they were: that page's own choice of regions is never saved.
   */
  let savedScope: Pick<QuizSettings, 'regions' | 'level'> | null = null;
  let stats = $state<QuizStats>(quizStatsSchema.defaults());
  const theme = $derived(themeState.name);
  let round = $state.raw<RoundState | null>(null);
  let status = $state<'loading' | 'ready' | 'error'>('loading');
  let errorMessage = $state('');
  let settingsDialog: SettingsDialog;
  let resultsPanel: ResultsPanel;
  /** The last finished round's report. */
  let results = $state<RoundResults | null>(null);
  let resultsShown = $state(false);
  /** True for a round of only the countries missed last time (its time isn't a best time). */
  let retrying = $state(false);
  /** When the settings window opened, so the timers can skip the time it was open. */
  let pausedAt: number | null = null;
  let panelsOpen = $state<boolean[]>([true, true]);
  let panels = $state.raw<IslandPanel[]>([]);
  let mapHover = $state<number | null>(null);
  let panelHover = $state<number | null>(null);
  /** Answered countries already faded back to blank (with "Fade"). */
  let faded = $state.raw<ReadonlySet<number>>(new Set());
  /** Typed-answer box. */
  let typed = $state('');
  let flashing = $state(false);
  /** Ticks while the stopwatch runs, so it redraws. */
  let now = $state(0);
  /** When the round started (performance.now()). */
  let roundStartedAt = $state(0);
  let roundTime = $state<number | null>(null);
  let newBestTime = $state(false);

  let mapCanvas: HTMLCanvasElement;
  let globeCanvas: HTMLCanvasElement;
  let effectsCanvas: HTMLCanvasElement;
  let inputLayer: HTMLElement;
  let header: HTMLElement;
  let answerBox: HTMLInputElement | undefined = $state();
  let card: HTMLElement | undefined = $state();
  let panelsView: IslandPanels | undefined = $state();
  const markers = $state({}) as Record<'N' | 'S' | 'E' | 'W', HTMLElement>;

  let stage: MapStage | null = null;
  /** Not reactive on purpose: `status` turning 'ready' is what effects wait for. */
  let mapData: MapData | null = null;
  let quizCountries: QuizCountry[] = [];
  let feedbackTimer: ReturnType<typeof setTimeout> | null = null;
  let resultsTimer: ReturnType<typeof setTimeout> | null = null;
  let flashTimer: ReturnType<typeof setTimeout> | null = null;
  let fadeTimers: ReturnType<typeof setTimeout>[] = [];
  let clock: ReturnType<typeof setInterval> | null = null;
  const matcher = new NameMatcher(COUNTRIES.filter((c) => c.playable));

  /**
   * Phones (narrow, or short in landscape) always use the globe: the flat map
   * and its island panels don't fit. The saved View is kept for larger screens.
   */
  const phone = new MediaQuery('(max-width: 640px), (max-height: 500px)');
  /** Set if the globe can't run here (no WebGL); then even phones fall back to the map. */
  let globeFailed = $state(false);
  const view = $derived<ViewMode>(phone.current && !globeFailed ? 'globe' : settings.view);
  const palette = $derived(PALETTES[theme]);
  const typing = $derived(settings.questionType === 'type');
  /** Which island close-ups to show: on a region's page, only its own (the Caribbean for North America, the Pacific for Oceania), judged by the islands it has dots for. */
  const panelShown = $derived(panels.map((panel) => !regions || panel.dots.some((dot) => inRegions(COUNTRIES[dot.index], regions))));
  const showPanels = $derived(status === 'ready' && view === 'map' && panels.length > 0);
  const ticker = $derived(round ? round.log.slice(0, TICKER_LINES) : []);
  const bottomInset = $derived(card ? card.offsetHeight + 20 : 10);
  const noRegions = $derived(countryListEmpty(settings.regions, settings.level));
  /**
   * With the timer on, a new round waits for Begin: no question shows and the
   * clock doesn't run until the player is ready.
   */
  let waiting = $state(false);
  const asking = $derived(round !== null && !isComplete(round) && !waiting);
  const triesLeft = $derived(round ? settings.attempts - round.wrongTries : 0);
  const bestTime = $derived(stats.bestTimes[bestTimeKey(settings)] ?? null);
  /** What the map shows: answered marks (minus faded ones), and the country to name. */
  const displayMarks = $derived.by(() => {
    const marks = new Map<number, Mark>();
    if (!round) return marks;
    for (const [index, mark] of round.marks) if (!faded.has(index)) marks.set(index, mark);
    // Before Begin, nothing gives the first question away.
    if (typing && !waiting && round.target && !round.locked) marks.set(round.target.index, 'target');
    return marks;
  });

  /** Say each new question's country aloud, once (not again on a retry). Never in Type the name, where it would give the answer away. */
  let spokenQuestion: unknown = null;
  $effect(() => {
    const question = asking && !typing && settings.sound && round?.target && !round.locked ? round.question : null;
    if (!question || question === spokenQuestion) return;
    spokenQuestion = question;
    void speakName(COUNTRIES[round!.target!.index].id);
    // Fetch the next question's name now, so it plays the moment that question appears.
    const next = round!.queue.at(-1);
    if (next) prepareName(COUNTRIES[next.country.index].id);
  });
  $effect(() => () => stopName());

  const fullName = (country: QuizCountry) => COUNTRIES[country.index].fullName;
  const nameOf = (country: QuizCountry) => (typing ? fullName(country) : country.name);

  function formatTime(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  /* ---------- layout ---------- */

  /** The free area for the map: below the header, clear of the options card. */
  function layout(): { area: Rect; avoid: Rect[] } {
    // The map's real size on the page; on phones the window's can differ.
    const width = inputLayer.clientWidth;
    const height = inputLayer.clientHeight;
    const headerBottom = header?.getBoundingClientRect().bottom ?? 0;
    const y0 = Math.max(110, headerBottom + 24);
    let y1 = height - 110;
    if (y1 - y0 < 200) y1 = height - 30;
    const avoid: Rect[] = [];
    if (card) {
      const r = card.getBoundingClientRect();
      avoid.push({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
    }
    return { area: { x0: 35, y0, x1: width - 35, y1 }, avoid };
  }

  /* ---------- the round ---------- */

  function clearTimers(): void {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = null;
    if (resultsTimer) clearTimeout(resultsTimer);
    resultsTimer = null;
    for (const timer of fadeTimers) clearTimeout(timer);
    fadeTimers = [];
  }

  function rules(): RoundRules {
    return { attempts: settings.attempts, reask: settings.afterMiss === 'reask', nameOf };
  }

  /** Start a new round; `only` limits it to those countries (Retry missed). */
  function restart(only: readonly QuizCountry[] | null = null): void {
    retrying = only !== null;
    resultsPanel?.close();
    // Cancels a pending "next question", so restarting mid-pause never skips one.
    clearTimers();
    // A restart from the settings window starts its timers fresh when the window closes.
    if (pausedAt !== null) pausedAt = performance.now();
    faded = new Set();
    roundTime = null;
    newBestTime = false;
    stage?.clearRipples();
    waiting = false;
    if (noRegions) {
      // Nothing to ask until some countries are picked.
      round = null;
      stage?.setMarks(new Map());
      stage?.setBeacon(null);
      return;
    }
    const pool = only ?? buildPool(quizCountries, settings.regions, settings.level);
    round = startRound(pool, stats.bestStreak, rules());
    if (settings.timer === 'round') {
      waiting = true;
      stage?.setBeacon(null);
      return;
    }
    roundStartedAt = performance.now();
    beginQuestion();
  }

  /** Start a timed round: show the first question and start the clock. */
  function begin(): void {
    if (!waiting) return;
    waiting = false;
    roundStartedAt = performance.now();
    beginQuestion();
  }

  function advance(): void {
    feedbackTimer = null;
    if (!round) return;
    round = nextQuestion(round);
    if (isComplete(round)) finishRound();
    beginQuestion();
  }

  /** Set up the map, timer and text box for the current question. */
  function beginQuestion(): void {
    questionShownAt = performance.now();
    typed = '';
    now = questionShownAt;
    const target = round?.target ?? null;
    if (typing && target) {
      const index = target.index;
      stage?.setBeacon(index, [() => (showPanels ? (panelsView?.dotOnScreen(index) ?? null) : null)]);
      stage?.focus(index);
      void tick().then(() => answerBox?.focus());
    } else {
      stage?.setBeacon(null);
    }
  }

  function finishRound(): void {
    if (!round) return;
    const next: QuizStats = { ...stats, roundsCompleted: stats.roundsCompleted + 1 };
    const key = bestTimeKey(settings);
    // Only a perfect round can set a best time, so racing through with wrong answers never wins.
    const perfect = round.correct === round.answered;
    if (settings.timer === 'round' && round.answered > 0) {
      roundTime = performance.now() - roundStartedAt;
      const previous = stats.bestTimes[key];
      // A retry of the missed countries is a different, shorter round: it never sets a best time.
      if (!retrying && perfect && (previous === undefined || roundTime < previous)) {
        newBestTime = previous !== undefined;
        next.bestTimes = { ...stats.bestTimes, [key]: roundTime };
      }
    }
    saveStats(next);
    results = {
      correct: round.correct,
      answered: round.answered,
      longest: round.longest,
      attempts: round.rules.attempts,
      missed: round.missed.map(nameOf),
      outcomes: round.outcomes,
      reviewAsked: round.reviewAsked,
      reviewCorrect: round.reviewCorrect,
      time: roundTime,
      bestTime: retrying ? null : (next.bestTimes[key] ?? null),
      newBestTime,
      timeCounts: perfect && !retrying,
      setLabel: retrying ? `Retry of ${round.answered} missed` : countryListLabel(),
      modeLabel: typing ? 'Type the name' : 'Click the country',
    };
    resultsTimer = setTimeout(() => {
      resultsTimer = null;
      void resultsPanel.open();
    }, RESULTS_DELAY);
  }

  /** The country list in words, e.g. "All 197 countries", "Top 50", "Africa and Asia". */
  function countryListLabel(): string {
    if (settings.level !== 'All') return `Top ${LEVEL_SIZE[settings.level]} countries`;
    const { regions } = settings;
    if (isWholeWorld(regions)) return 'All 197 countries';
    if (regions.length <= 3) return regions.join(', ').replace(/, ([^,]*)$/, ' and $1');
    return `${regions.length} regions`;
  }

  /** A new round of only the countries missed in the last one. */
  function retryMissed(): void {
    if (!round || round.missed.length === 0) return;
    restart(round.missed);
  }

  /** Where a country is for ripples: its island-panel dot when the panel shows it, else its place on the map. */
  function anchorOf(index: number): RippleAnchor {
    const dot = showPanels ? panelsView?.dotOnScreen(index) : null;
    return dot ? { kind: 'screen', ...dot } : stage!.anchorFor(index);
  }

  /** Apply an answer to the round. `at` is where the player clicked, if they did. */
  function submit(guess: Guess, at: RippleAnchor | null): void {
    if (!round || !stage || waiting || isComplete(round) || round.locked) return;
    show(answer(round, guess), at);
  }

  /** Show what an answer (or time running out) did: ripples, sounds, and the next question. */
  function show({ round: next, result }: { round: RoundState; result: AnswerResult }, clickedAt: RippleAnchor | null): void {
    if (!stage || result.kind === 'ignored') return;
    const startedAt = performance.now();
    round = next;
    const guessAnchor = (guess: Guess | null) => (guess?.kind === 'country' ? anchorOf(guess.country.index) : null);
    if (result.kind === 'correct') {
      stage.addRipple({ anchor: clickedAt ?? anchorOf(result.target.index), start: startedAt, life: ANSWER_RIPPLE_LIFE, color: palette.correct, label: `✓ ${nameOf(result.target)}` });
      if (settings.sound) playCorrect();
    } else {
      const at = clickedAt ?? guessAnchor(result.guess);
      if (at && result.guess?.kind === 'country') {
        stage.addRipple({ anchor: at, start: startedAt, life: ANSWER_RIPPLE_LIFE, color: palette.wrong, label: `✗ ${nameOf(result.guess.country)}` });
      }
      if (result.kind === 'miss') {
        stage.addRipple({
          anchor: anchorOf(result.target.index),
          labelBelow: at?.kind === 'screen',
          start: startedAt + (at ? TARGET_RIPPLE_DELAY : 0),
          life: ANSWER_RIPPLE_LIFE,
          color: palette.correct,
          label: `→ ${nameOf(result.target)}`,
        });
      }
      if (typing) flash();
      if (settings.sound) playWrong();
    }
    if (round.best > stats.bestStreak) saveStats({ ...stats, bestStreak: round.best });
    if (result.kind === 'retry') return;
    if (settings.answered === 'fade') fadeLater(result.target.index);
    feedbackTimer = setTimeout(advance, FEEDBACK_DELAY);
  }

  function handlePick(index: number | null, anchor: RippleAnchor): void {
    // In Type the name, the map is only for looking.
    if (typing || !round || !stage || isComplete(round) || round.locked) return;
    const pressedAt = performance.now();
    // A click that began before this question appeared, or lands right after it, was meant for the last one.
    if (lastPressAt < questionShownAt || pressedAt - questionShownAt < CLICK_GUARD) return;
    const clicked = index === null ? null : quizCountries[index];
    if (!clicked || !clicked.playable || outside.has(clicked.index)) {
      // Open ocean, a territory or a country outside the chosen regions doesn't use a try.
      stage.addRipple({ anchor, start: pressedAt, life: MISS_RIPPLE_LIFE, color: palette.muted });
      return;
    }
    submit({ kind: 'country', country: clicked }, anchor);
  }

  function handleTyped(event: SubmitEvent): void {
    event.preventDefault();
    if (!round || round.locked) return;
    const match = matcher.match(typed, settings.typing);
    if (match.kind === 'empty') return;
    const guess: Guess = match.kind === 'country' ? { kind: 'country', country: quizCountries[match.index] } : { kind: 'unknown', text: typed };
    submit(guess, null);
  }

  /** Flash the text box red and clear it. */
  function flash(): void {
    typed = '';
    flashing = true;
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (flashing = false), FLASH_MS);
  }

  function fadeLater(index: number): void {
    fadeTimers.push(setTimeout(() => (faded = new Set([...faded, index])), FADE_AFTER));
  }

  /** Runs while the stopwatch is on, to redraw it. */
  function onClock(): void {
    // Frozen while the settings window is open.
    if (pausedAt !== null) return;
    now = performance.now();
  }

  /* ---------- settings ---------- */

  function saveStats(next: QuizStats): void {
    stats = next;
    void store.save(quizStatsSchema, next);
  }

  function changeSettings(patch: Partial<QuizSettings>): void {
    settings = { ...settings, ...patch };
    if (patch.panelsOpen) panelsOpen = patch.panelsOpen;
    void store.save(quizSettingsSchema, savedScope ? { ...settings, ...savedScope } : settings);
    if (patch.answered === 'keep') faded = new Set();
    if (patch.answered === 'fade' && round) faded = new Set(round.marks.keys());
    if (patch.view) beginQuestionMap();
    if (Object.keys(patch).some((key) => !LIVE_SETTINGS.includes(key as keyof QuizSettings))) restart();
  }

  /**
   * Every setting back to its default: all countries, clicking, one try, no
   * timer, and the theme following the device. Which island panels are open
   * is left alone. Only what actually changes is applied, so the round
   * restarts only if it needs to.
   */
  function resetSettings(): void {
    const defaults: QuizSettings = { ...quizSettingsSchema.defaults(), panelsOpen: settings.panelsOpen };
    const patch = Object.fromEntries(
      Object.entries(defaults).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(settings[key as keyof QuizSettings])),
    ) as Partial<QuizSettings>;
    if (Object.keys(patch).length) changeSettings(patch);
    if (themeState.choice !== 'auto') setThemeChoice('auto');
  }

  /** On a region's page, start with that region filling the view. */
  function frameRegion(): void {
    if (!regions || isWholeWorld(regions) || !stage || !mapData) return;
    const map = mapData;
    // Country label points, not outlines: an outline can take in far-off islands (France's reaches the Caribbean).
    // Countries spanning much of the map (Russia, the US with its Aleutians, Kiribati) are left to the others.
    const countries = COUNTRIES.filter((c) => {
      if (!c.playable || !inRegions(c, regions)) return false;
      const [x0, , x1] = map.countries[c.index].bbox;
      return x1 - x0 < map.width / 4;
    });
    const points = countries.map((c) => map.countries[c.index].label);
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    if (stage.view === 'globe') {
      // Turn the globe to the country nearest the middle of the region.
      const cx = (box.x0 + box.x1) / 2;
      const cy = (box.y0 + box.y1) / 2;
      const distance = (p: [number, number]) => (p[0] - cx) ** 2 + (p[1] - cy) ** 2;
      const middle = countries.reduce((best, c) => (distance(map.countries[c.index].label) < distance(map.countries[best.index].label) ? c : best));
      stage.focus(middle.index);
      return;
    }
    // Labels sit inside their countries, so grow the box to take in the coasts around them.
    const padX = (box.x1 - box.x0) * 0.12 + 8;
    const padY = (box.y1 - box.y0) * 0.12 + 8;
    stage.flyTo({ x0: box.x0 - padX, y0: box.y0 - padY, x1: box.x1 + padX, y1: box.y1 + padY }, 1, 0);
  }

  /** Re-aim the target ring after the view or panels change. */
  function beginQuestionMap(): void {
    if (!typing || waiting || !round?.target) return;
    const index = round.target.index;
    void tick().then(() => {
      stage?.setBeacon(index, [() => (showPanels ? (panelsView?.dotOnScreen(index) ?? null) : null)]);
      stage?.focus(index);
    });
  }

  /** The view being switched to, so a second call while the globe loads doesn't start another switch. */
  let switchingTo: ViewMode | null = null;

  async function switchView(next: ViewMode): Promise<void> {
    if (!stage || (switchingTo ?? stage.view) === next) return;
    switchingTo = next;
    try {
      await stage.setView(next);
    } catch {
      globeFailed = true;
      settings = { ...settings, view: 'map' };
    } finally {
      switchingTo = null;
    }
  }

  function openSettings(): void {
    pausedAt = performance.now();
    settingsDialog.open();
  }

  function settingsClosed(): void {
    if (pausedAt !== null) {
      // Time spent in the settings window doesn't count towards the round.
      roundStartedAt += performance.now() - pausedAt;
      pausedAt = null;
    }
    if (typing && asking) answerBox?.focus();
  }

  function togglePanel(i: number): void {
    panelsOpen = panelsOpen.map((open, j) => (j === i ? !open : open));
    changeSettings({ panelsOpen });
  }

  /* ---------- start-up ---------- */

  let panelsLoading: Promise<void> | null = null;

  /** Load the island close-ups, once. The map works without them if that fails. */
  function loadPanels(): Promise<void> {
    panelsLoading ??= loadIslandPanels().then(
      (loaded) => void (panels = loaded),
      () => {},
    );
    return panelsLoading;
  }

  onMount(() => {
    let cancelled = false;
    startTheme();

    (async () => {
      const [savedSettings, savedStats] = await Promise.all([store.load(quizSettingsSchema), store.load(quizStatsSchema)]);
      settings = savedSettings;
      if (regions) {
        savedScope = { regions: savedSettings.regions, level: savedSettings.level };
        settings = { ...savedSettings, regions: [...regions], level: 'All' };
      }
      stats = savedStats;
      const wide = window.innerWidth > 900;
      panelsOpen = savedSettings.panelsOpen.length === 2 ? savedSettings.panelsOpen : [wide, wide];
      await tick();
      try {
        // The island close-ups go with the flat map, so a globe-only phone never downloads them.
        const [map] = await Promise.all([loadMapData(), view === 'map' ? loadPanels() : null]);
        if (cancelled) return;
        quizCountries = COUNTRIES.map((c) => ({
          index: c.index,
          id: c.id,
          name: c.name,
          continent: c.continent,
          playable: c.playable,
          area: map.countries[c.index].area,
        }));
        mapData = map;
        stage = new MapStage(
          { mapCanvas, globeCanvas, effectsCanvas, input: inputLayer, markers },
          map,
          PALETTES[theme],
          {
            onPick: handlePick,
            onHover: (index) => (mapHover = index),
            layout,
          },
          view,
        );
        // The globe loads before anything shows, so the flat map never flashes up first.
        if (view === 'globe') await switchView('globe');
        if (cancelled) return;
        status = 'ready';
        if (import.meta.env.DEV) {
          // Development-only hook for checking clicks in the browser; stripped from production builds.
          (window as unknown as Record<string, unknown>).__atlas = {
            stage,
            countryIndex: (name: string) => COUNTRIES.findIndex((c) => c.name === name),
            round: () => round,
          };
        }
        restart();
        frameRegion();
      } catch (error) {
        status = 'error';
        errorMessage = error instanceof Error ? error.message : String(error);
      }
    })();

    const onResize = () => stage?.resize();
    window.addEventListener('resize', onResize);
    const onPress = () => (lastPressAt = performance.now());
    window.addEventListener('pointerdown', onPress, { capture: true });
    return () => {
      cancelled = true;
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerdown', onPress, { capture: true });
      clearTimers();
      if (clock) clearInterval(clock);
      stage?.destroy();
    };
  });

  $effect(() => {
    stage?.setExternalHover(panelHover);
  });

  // Follow the view: a change in Settings, or the screen crossing the phone size.
  // The flat map's sharper borders and island close-ups load the first time it is shown, never on a globe-only phone.
  $effect(() => {
    if (status !== 'ready' || view !== 'map' || !mapData) return;
    loadMapDetail(mapData, () => stage?.detailLoaded());
    void loadPanels();
  });

  $effect(() => {
    const next = view;
    if (status !== 'ready') return;
    void switchView(next).then(beginQuestionMap);
  });

  // On the flat map, the island panels' countries always keep a dot where they really are, so the
  // Caribbean and the Pacific stay visible on the world map; an open panel adds a close-up beside it.
  // (Reading status re-runs this once the map exists: the stage itself isn't reactive.)
  $effect(() => {
    const dotted = panels.flatMap((panel) => panel.dots.map((dot) => dot.index));
    if (status === 'ready') stage?.setIslandDots(dotted);
  });

  /**
   * Land outside the chosen regions (territories included): quiet grey that
   * can't be picked, so the round's part of the world stands out. A round of
   * the whole world has none.
   */
  const outside = $derived.by((): ReadonlySet<number> => {
    const out = COUNTRIES.filter((c) => !inRegions(c, settings.regions));
    return out.some((c) => c.playable) ? new Set(out.map((c) => c.index)) : new Set();
  });
  $effect(() => {
    const quiet = outside;
    if (status !== 'ready' || !stage) return;
    stage.setQuiet(quiet);
    const kept = quiet.size ? (index: number) => !quiet.has(index) : null;
    stage.setHoverable(kept);
    stage.setDotsShown(kept);
  });

  // Repaint the map when the theme changes, from here or from any other toggle.
  $effect(() => {
    const colors = palette;
    if (status === 'ready') stage?.setPalette(colors);
  });

  // Real stars behind the map, at night only.
  $effect(() => {
    const night = theme === 'dark';
    if (status === 'ready') stage?.setStars(night);
  });

  $effect(() => {
    // Read the marks first, so this re-runs when they change even before the map exists.
    const marks = displayMarks;
    stage?.setMarks(marks);
  });

  // The clock runs only while a timer is on and a question is being asked.
  $effect(() => {
    const running = settings.timer !== 'off' && asking;
    if (running && !clock) clock = setInterval(onClock, 100);
    if (!running && clock) {
      clearInterval(clock);
      clock = null;
    }
  });
</script>

<svelte:window
  onkeydown={(e) => {
    // Escape hides the results and Enter begins a timed round, unless a window (such as Settings) is open.
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && resultsShown) resultsPanel.close();
    // A focused button or field keeps its own Enter.
    if (e.key === 'Enter' && waiting && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)) begin();
  }}
/>

<div class="quiz">
  <canvas class="layer" bind:this={mapCanvas} aria-hidden="true"></canvas>
  <canvas class="layer" bind:this={globeCanvas} style="display: none" aria-hidden="true"></canvas>
  <canvas class="layer effects" bind:this={effectsCanvas} aria-hidden="true"></canvas>
  <div class="input" bind:this={inputLayer} role="application" aria-label={typing ? "World map. The country to name is highlighted." : "World map. Click a country to answer."}></div>

  {#each ['N', 'S', 'E', 'W'] as const as direction (direction)}
    <div class="compass" bind:this={markers[direction]} aria-hidden="true">{direction}</div>
  {/each}

  <header class="header" bind:this={header}>
    <div aria-live="polite">
      {#if status === 'error'}
        <small>Map did not load</small>
        <strong>Please refresh</strong>
        <small>{errorMessage}</small>
      {:else if status === 'loading'}
        <small>Loading atlas…</small>
      {:else if noRegions}
        <small>No countries selected</small>
        <strong class="ask">Pick some countries</strong>
      {:else if !round || round.size === 0}
        <small>No countries</small>
        <strong class="ask">Nothing to ask</strong>
        <small>Pick more countries in Settings</small>
      {:else if waiting}
        <!-- Blank until the player presses Begin. -->
      {:else if isComplete(round)}
        <!-- The scorecard has the figures; this only brings it back. -->
        {#if !resultsShown}
          <button class="results-link" onclick={() => resultsPanel.open()}>See results</button>
        {/if}
      {:else if round.target}
        <small>
          {#if round.question?.review}<span class="tag">Review</span>{/if}
          {typing ? 'Type the name' : 'Click on'}
        </small>
        {#if typing}
          <strong class="ask">Name the highlighted country</strong>
        {:else}
          <strong>{round.target.name}</strong>
        {/if}
        <small>
          {round.number} / {round.size}
          {#if triesLeft < settings.attempts}· {triesLeft} {triesLeft === 1 ? 'try' : 'tries'} left{/if}
        </small>
      {/if}
    </div>
    {#if status === 'ready' && asking && round}
      {#if typing}
        <form class="answer" onsubmit={handleTyped}>
          <input
            bind:this={answerBox}
            bind:value={typed}
            class:flash={flashing}
            aria-label="Country name"
            placeholder="Country name"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            enterkeyhint="go"
          />
        </form>
      {/if}
    {/if}
  </header>

  <SiteHeader variant="float" current="map" />
  <ul class="ticker" aria-label="Recent answers">
    {#each ticker as entry, i (round!.log.length - i)}
      <li style:opacity={(1 - i * 0.17).toFixed(2)} style:color={entry.correct ? palette.correct : palette.wrong}>
        {entry.text}
      </li>
    {/each}
  </ul>

  <!-- While the results show, everything but the quiz card is dimmed; a click there hides them. -->
  <div class="results-scrim" class:on={resultsShown} aria-hidden="true" onclick={() => resultsPanel.close()}></div>
  <OptionsCard
    bind:element={card}
    score={round ? `${round.correct}/${round.answered}` : '0/0'}
    streak={round?.streak ?? 0}
    best={Math.max(stats.bestStreak, round?.best ?? 0)}
    time={settings.timer === 'round' && round
      ? formatTime(roundTime ?? (waiting ? 0 : Math.max(0, now - roundStartedAt)))
      : null}
    bestTime={settings.timer === 'round' && bestTime !== null ? formatTime(bestTime) : null}
    onSettings={openSettings}
    onRestart={() => restart()}
    ready={waiting}
    onBegin={begin}
  >
    <ResultsPanel
      bind:this={resultsPanel}
      {results}
      onRetryMissed={retryMissed}
      onShownChange={(shown) => (resultsShown = shown)}
    />
  </OptionsCard>
  <SettingsDialog
    bind:this={settingsDialog}
    {settings}
    {theme}
    globeOnly={phone.current && !globeFailed}
    panelsShown={panelsOpen.some(Boolean)}
    onChange={changeSettings}
    onTheme={setThemeChoice}
    onClose={settingsClosed}
    onReset={resetSettings}
  />

  {#if showPanels}
    <IslandPanels
      bind:this={panelsView}
      {panels}
      shown={panelShown}
      open={panelsOpen.map((open, i) => open && panelShown[i])}
      marks={displayMarks}
      hover={panelHover ?? mapHover}
      {palette}
      {bottomInset}
      playable={(index) => COUNTRIES[index]?.playable ?? false}
      onToggle={togglePanel}
      onPick={(index, x, y) => handlePick(index, { kind: 'screen', x, y })}
      onHover={(index) => (panelHover = index)}
    />
  {/if}
</div>

<style>
  .quiz {
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: var(--bg);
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
  .compass {
    position: absolute;
    z-index: 1;
    left: 0;
    top: 0;
    transform: translate(-99px, -99px);
    font: 500 13px var(--mono);
    color: var(--border);
    pointer-events: none;
  }
  .header {
    position: absolute;
    z-index: 2;
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    text-align: center;
    pointer-events: none;
    width: max-content;
    min-width: 260px;
    max-width: min(620px, calc(100% - 540px));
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
    font: 500 clamp(26px, 3.6vw, 46px) / 1.15 var(--serif);
    color: var(--ink);
    margin: 2px 0 3px;
    overflow-wrap: break-word;
  }
  .header .ask {
    font-size: clamp(20px, 2.6vw, 32px);
  }
  .tag {
    display: inline-block;
    margin-right: 6px;
    padding: 1px 5px;
    border: 1px solid var(--sky);
    color: var(--sky);
    letter-spacing: 0.12em;
  }
  .answer {
    margin: 8px auto 2px;
    pointer-events: auto;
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
    transition:
      background 0.15s,
      border-color 0.15s;
  }
  .answer input:focus-visible {
    border-color: var(--sky);
    box-shadow: 0 0 0 1px var(--sky);
  }
  /* A wrong answer: red, with a short shake (the box also clears). */
  .answer input.flash {
    border-color: var(--wrong);
    box-shadow: 0 0 0 1px var(--wrong);
    background: color-mix(in srgb, var(--wrong) 14%, var(--surface));
    animation: shake 0.3s;
  }
  @keyframes shake {
    25% {
      transform: translateX(-4px);
    }
    75% {
      transform: translateX(4px);
    }
  }
  .results-scrim {
    position: absolute;
    inset: 0;
    /* Over the map, panels and prompt; under the quiz card (z-index 4). */
    z-index: 3;
    background: rgba(8, 12, 24, 0.45);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.4s ease;
  }
  .results-scrim.on {
    opacity: 1;
    pointer-events: auto;
  }
  .results-link {
    margin-top: 8px;
    padding: 0;
    border: 0;
    background: none;
    pointer-events: auto;
    cursor: pointer;
    font: 400 11px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--sky);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  /* Below the site header's mark and links, lined up with them. */
  .ticker {
    position: absolute;
    z-index: 2;
    top: 96px;
    left: 20px;
    margin: 0;
    padding: 0;
    list-style: none;
    font: 400 11px var(--mono);
    pointer-events: none;
  }
  .ticker li {
    margin: 0 0 6px;
    white-space: nowrap;
    transition: opacity 0.6s;
    text-shadow:
      0 0 3px var(--halo),
      0 0 6px var(--halo);
  }
  @media (max-width: 900px) {
    .header {
      max-width: calc(100% - 24px);
    }
    .ticker {
      top: 120px;
    }
  }
  @media (max-width: 640px) {
    .header {
      top: 56px;
    }
    .ticker {
      top: 162px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .ticker li {
      transition: none;
    }
    .answer input.flash {
      animation: none;
    }
  }
</style>
