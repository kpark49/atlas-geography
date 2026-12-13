<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { COUNTRIES } from '#lib/countries.ts';
  import { playCorrect, playWrong } from '#lib/audio/tones.ts';
  import {
    answer,
    buildPool,
    isComplete,
    letterHint,
    nextQuestion,
    startRound,
    type QuizCountry,
    type RoundState,
  } from '#lib/games/quiz.ts';
  import type { RippleAnchor } from '#lib/map/effects.ts';
  import type { Rect } from '#lib/map/flatMap.ts';
  import { loadIslandPanels, type IslandPanel } from '#lib/map/islandPanels.ts';
  import { loadMapData } from '#lib/map/mapData.ts';
  import { PALETTES, type ThemeName } from '#lib/map/palette.ts';
  import { MapStage, type ViewMode } from '#lib/map/stage.ts';
  import {
    appSettingsSchema,
    quizSettingsSchema,
    quizStatsSchema,
    type QuizSettings,
    type QuizStats,
  } from '#lib/state/settings.ts';
  import { store } from '#lib/state/storage.ts';
  import IslandPanels from './IslandPanels.svelte';
  import OptionsCard from './OptionsCard.svelte';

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

  let settings = $state<QuizSettings>(quizSettingsSchema.defaults());
  let stats = $state<QuizStats>(quizStatsSchema.defaults());
  let theme = $state<ThemeName>('light');
  let round = $state.raw<RoundState | null>(null);
  let status = $state<'loading' | 'ready' | 'error'>('loading');
  let errorMessage = $state('');
  let cardHidden = $state(false);
  let panelsOpen = $state<boolean[]>([true, true]);
  let panels = $state.raw<IslandPanel[]>([]);
  let mapHover = $state<number | null>(null);
  let panelHover = $state<number | null>(null);

  let mapCanvas: HTMLCanvasElement;
  let globeCanvas: HTMLCanvasElement;
  let effectsCanvas: HTMLCanvasElement;
  let inputLayer: HTMLElement;
  let header: HTMLElement;
  let card: HTMLElement | undefined = $state();
  let panelsView: IslandPanels | undefined = $state();
  const markers = $state({}) as Record<'N' | 'S' | 'E' | 'W', HTMLElement>;

  let stage: MapStage | null = null;
  let quizCountries: QuizCountry[] = [];
  let feedbackTimer: ReturnType<typeof setTimeout> | null = null;

  const palette = $derived(PALETTES[theme]);
  const showPanels = $derived(status === 'ready' && settings.panels && settings.view === 'map' && panels.length > 0);
  const ticker = $derived(round ? round.log.slice(0, TICKER_LINES) : []);
  const bottomInset = $derived(card ? card.offsetHeight + 20 : 10);

  /* ---------- layout ---------- */

  /** The free area for the map: below the header, clear of the options card. */
  function layout(): { area: Rect; avoid: Rect[] } {
    const width = window.innerWidth;
    const height = window.innerHeight;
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

  function clearFeedbackTimer(): void {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = null;
  }

  function restart(): void {
    // Cancels a pending "next question", so restarting mid-pause never skips one.
    clearFeedbackTimer();
    round = startRound(buildPool(quizCountries, settings.region, settings.level), stats.bestStreak);
    stage?.setMarks(round.marks);
    stage?.clearRipples();
    questionShownAt = performance.now();
  }

  function advance(): void {
    feedbackTimer = null;
    if (!round) return;
    round = nextQuestion(round);
    questionShownAt = performance.now();
    if (isComplete(round)) saveStats({ ...stats, roundsCompleted: stats.roundsCompleted + 1 });
  }

  function handlePick(index: number | null, anchor: RippleAnchor): void {
    if (!round || !stage || isComplete(round) || round.locked) return;
    const now = performance.now();
    // A click that began before this question appeared, or lands right after it, was meant for the last one.
    if (lastPressAt < questionShownAt || now - questionShownAt < CLICK_GUARD) return;
    const clicked = index === null ? null : quizCountries[index];
    const outcome = answer(round, clicked);
    if (outcome.result.kind === 'ignored') {
      stage.addRipple({ anchor, start: now, life: MISS_RIPPLE_LIFE, color: palette.muted });
      return;
    }
    round = outcome.round;
    stage.setMarks(round.marks);
    const result = outcome.result;
    if (result.kind === 'correct') {
      stage.addRipple({ anchor, start: now, life: ANSWER_RIPPLE_LIFE, color: palette.correct, label: `✓ ${result.target.name}` });
      if (settings.sound) playCorrect();
    } else {
      stage.addRipple({ anchor, start: now, life: ANSWER_RIPPLE_LIFE, color: palette.wrong, label: `✗ ${result.clicked.name}` });
      const dot = showPanels ? panelsView?.dotOnScreen(result.target.index) : null;
      stage.addRipple({
        anchor: dot ? { kind: 'screen', ...dot } : stage.anchorFor(result.target.index),
        labelBelow: anchor.kind === 'screen',
        start: now + TARGET_RIPPLE_DELAY,
        life: ANSWER_RIPPLE_LIFE,
        color: palette.correct,
        label: `→ ${result.target.name}`,
      });
      if (settings.sound) playWrong();
    }
    if (round.best > stats.bestStreak) saveStats({ ...stats, bestStreak: round.best });
    feedbackTimer = setTimeout(advance, FEEDBACK_DELAY);
  }

  /* ---------- settings ---------- */

  function saveStats(next: QuizStats): void {
    stats = next;
    void store.save(quizStatsSchema, next);
  }

  function changeSettings(patch: Partial<QuizSettings>): void {
    settings = { ...settings, ...patch };
    void store.save(quizSettingsSchema, settings);
    if ('region' in patch || 'level' in patch) restart();
    if (patch.view) void switchView(patch.view);
  }

  async function switchView(view: ViewMode): Promise<void> {
    if (!stage || stage.view === view) return;
    try {
      await stage.setView(view);
    } catch {
      settings = { ...settings, view: 'map' };
    }
  }

  function toggleTheme(): void {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.toggle('dark', theme === 'dark');
    void store.save(appSettingsSchema, { theme });
    stage?.setPalette(PALETTES[theme]);
  }

  async function toggleCard(): Promise<void> {
    cardHidden = !cardHidden;
    await tick();
    stage?.refit();
  }

  function togglePanel(i: number): void {
    panelsOpen = panelsOpen.map((open, j) => (j === i ? !open : open));
    changeSettings({ panelsOpen });
  }

  /* ---------- start-up ---------- */

  onMount(() => {
    let cancelled = false;
    theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    cardHidden = window.innerWidth <= 640;

    (async () => {
      const [savedSettings, savedStats] = await Promise.all([store.load(quizSettingsSchema), store.load(quizStatsSchema)]);
      settings = savedSettings;
      stats = savedStats;
      const wide = window.innerWidth > 900;
      panelsOpen = savedSettings.panelsOpen.length === 2 ? savedSettings.panelsOpen : [wide, wide];
      await tick();
      try {
        const [map, islandPanels] = await Promise.all([
          loadMapData(() => stage?.detailLoaded()),
          loadIslandPanels().catch(() => [] as IslandPanel[]),
        ]);
        if (cancelled) return;
        quizCountries = COUNTRIES.map((c) => ({
          index: c.index,
          id: c.id,
          name: c.name,
          continent: c.continent,
          playable: c.playable,
          area: map.countries[c.index].area,
        }));
        panels = islandPanels;
        stage = new MapStage(
          { mapCanvas, globeCanvas, effectsCanvas, input: inputLayer, markers },
          map,
          PALETTES[theme],
          {
            onPick: handlePick,
            onHover: (index) => (mapHover = index),
            layout,
          },
        );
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
        if (settings.view === 'globe') await switchView('globe');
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
      clearFeedbackTimer();
      stage?.destroy();
    };
  });

  $effect(() => {
    stage?.setExternalHover(panelHover);
  });
</script>

<div class="quiz">
  <canvas class="layer" bind:this={mapCanvas} aria-hidden="true"></canvas>
  <canvas class="layer" bind:this={globeCanvas} style="display: none" aria-hidden="true"></canvas>
  <canvas class="layer effects" bind:this={effectsCanvas} aria-hidden="true"></canvas>
  <div class="input" bind:this={inputLayer} role="application" aria-label="World map. Click a country to answer."></div>

  {#each ['N', 'S', 'E', 'W'] as const as direction (direction)}
    <div class="compass" bind:this={markers[direction]} aria-hidden="true">{direction}</div>
  {/each}

  <header class="header" bind:this={header} aria-live="polite">
    {#if status === 'error'}
      <small>Map did not load</small>
      <strong>Please refresh</strong>
      <small>{errorMessage}</small>
    {:else if status === 'loading' || !round}
      <small>Loading atlas…</small>
    {:else if isComplete(round)}
      <small>Round complete</small>
      <strong>{round.correct} / {round.answered}</strong>
      <small>Restart to play again</small>
    {:else if round.target}
      <small>Click on</small>
      <strong>{round.target.name}</strong>
      <small>
        {round.number} / {round.size}
        {#if settings.hints}· {letterHint(round.target.name)} · {round.target.continent}{/if}
      </small>
    {/if}
  </header>

  <a class="wordmark" href="/">Atlas</a>
  <ul class="ticker" aria-label="Recent answers">
    {#each ticker as entry, i (round!.answered - i)}
      <li style:opacity={(1 - i * 0.17).toFixed(2)} style:color={entry.correct ? palette.correct : palette.wrong}>
        {entry.text}
      </li>
    {/each}
  </ul>

  <OptionsCard
    bind:element={card}
    {settings}
    {theme}
    score={round ? `${round.correct}/${round.answered}` : '0/0'}
    streak={round?.streak ?? 0}
    best={Math.max(stats.bestStreak, round?.best ?? 0)}
    hidden={cardHidden}
    onChange={changeSettings}
    onTheme={toggleTheme}
    onToggleHidden={toggleCard}
    onRestart={restart}
  />

  {#if showPanels}
    <IslandPanels
      bind:this={panelsView}
      {panels}
      open={panelsOpen}
      marks={round?.marks ?? new Map()}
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
  .wordmark {
    position: absolute;
    z-index: 2;
    top: 8px;
    left: 18px;
    font: 500 34px/1.2 var(--serif);
    letter-spacing: -0.01em;
    color: inherit;
    text-decoration: none;
  }
  .ticker {
    position: absolute;
    z-index: 2;
    top: 62px;
    left: 18px;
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
  }
</style>
