<script lang="ts" module>
  import type { Outcome } from '#lib/games/quiz.ts';

  /** Everything the results section shows about a finished round. */
  export interface RoundResults {
    correct: number;
    answered: number;
    longest: number;
    attempts: number;
    /** Names of the countries missed, in any order (shown alphabetically). */
    missed: string[];
    /** Each scored answer in the order asked. */
    outcomes: Outcome[];
    reviewAsked: number;
    reviewCorrect: number;
    /** Round time and best time in ms, when the timer was on. */
    time: number | null;
    bestTime: number | null;
    newBestTime: boolean;
    /** False when this round couldn't set a best time (not perfect, or a retry). */
    timeCounts: boolean;
    /** What was asked, e.g. "All 197 countries", and how, e.g. "Type the name". */
    setLabel: string;
    modeLabel: string;
  }
</script>

<script lang="ts">
  /**
   * The round's results, shown inside the quiz card: the card grows taller to
   * make room between its header and its score row. Once open, the figures
   * count up, the accuracy ring sweeps round in green (first try), yellow
   * (after a wrong try) and red (missed), and each answer rises into the strip.
   */
  import { tick } from 'svelte';

  interface Props {
    results: RoundResults | null;
    onRetryMissed: () => void;
    /** Told when the results open (true) and once they have fully closed (false). */
    onShownChange: (shown: boolean) => void;
  }

  let { results, onRetryMissed, onShownChange }: Props = $props();

  let shown = $state(false);
  let outer: HTMLElement;
  let heading: HTMLElement | undefined = $state();
  let strip: HTMLElement | undefined = $state();
  let missedList: HTMLElement | undefined = $state();
  let animations: Animation[] = [];
  let closing = false;

  const OPEN_MS = 520;
  const CLOSE_MS = 340;
  const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
  /** Counting starts once the card has mostly grown. */
  const COUNT_DELAY = 360;
  const COUNT_RING_MS = 900;
  const COUNT_FIGURE_MS = 650;
  const COUNT_STAGGER = 90;
  /** The strip fills within this time, however long the round. */
  const STRIP_MS = 840;

  const RADIUS = 38;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);

  /* ---------- counting ---------- */

  /** Milliseconds since counting began; Infinity shows every figure at its final value. */
  let elapsed = $state(Infinity);
  let countFrame = 0;

  function startCounting(): void {
    cancelAnimationFrame(countFrame);
    elapsed = 0;
    const startedAt = performance.now() + COUNT_DELAY;
    const end = Math.max(COUNT_RING_MS, STRIP_MS, 150 + COUNT_FIGURE_MS + COUNT_STAGGER * 4);
    const step = (now: number) => {
      elapsed = Math.max(0, now - startedAt);
      if (elapsed < end) countFrame = requestAnimationFrame(step);
      else elapsed = Infinity;
    };
    countFrame = requestAnimationFrame(step);
  }

  function stopCounting(): void {
    cancelAnimationFrame(countFrame);
    elapsed = Infinity;
  }

  const outcomes = $derived(results?.outcomes ?? []);
  const total = $derived(Math.max(outcomes.length, 1));
  const tally = (list: readonly Outcome[]) => ({
    first: list.filter((o) => o === 'first').length,
    retry: list.filter((o) => o === 'retry').length,
    miss: list.filter((o) => o === 'miss').length,
  });
  const final = $derived(tally(outcomes));
  const percent = $derived(Math.round(((final.first + final.retry) / total) * 100));

  const ringProgress = $derived(easeOut(elapsed / COUNT_RING_MS));
  const shownPercent = $derived(Math.round(percent * ringProgress));
  /** Gap between answers rising into the strip. */
  const stripStep = $derived(Math.min(70, STRIP_MS / total));
  const shownSoFar = $derived(elapsed === Infinity ? final : tally(outcomes.slice(0, Math.ceil(elapsed / stripStep))));

  /** The ring's three arcs, drawn one after another round the circle as it sweeps. */
  const arcs = $derived.by(() => {
    const swept = ringProgress * CIRCUMFERENCE * ((final.first + final.retry + final.miss) / total);
    let start = 0;
    return (['first', 'retry', 'miss'] as const).map((kind) => {
      const length = (final[kind] / total) * CIRCUMFERENCE;
      const drawn = Math.min(Math.max(swept - start, 0), length);
      const arc = { kind, dash: `${drawn} ${CIRCUMFERENCE}`, offset: -start };
      start += length;
      return arc;
    });
  });

  /** A figure's value part way through counting; `order` staggers the figures. */
  function counted(value: number, order: number): number {
    return Math.round(value * easeOut((elapsed - 150 - order * COUNT_STAGGER) / COUNT_FIGURE_MS));
  }

  /* ---------- opening and closing ---------- */

  function stopAnimations(): void {
    for (const animation of animations) animation.cancel();
    animations = [];
  }

  export async function open(): Promise<void> {
    if (shown && !closing) return;
    stopAnimations();
    closing = false;
    shown = true;
    onShownChange(true);
    await tick();
    heading?.focus({ preventScroll: true });
    if (reducedMotion()) {
      stopCounting();
      return;
    }
    const height = outer.offsetHeight;
    const bars = strip ? [...strip.children] : [];
    const names = missedList ? [...missedList.children].slice(0, 24) : [];
    animations = [
      outer.animate([{ height: '0px' }, { height: `${height}px` }], { duration: OPEN_MS, easing: EASE_OUT }),
      outer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 160, fill: 'backwards' }),
      ...bars.map((bar, i) =>
        bar.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], {
          duration: 220,
          delay: COUNT_DELAY + i * stripStep,
          easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)',
          fill: 'backwards',
        }),
      ),
      ...names.map((name, i) =>
        name.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], {
          duration: 240,
          delay: COUNT_DELAY + 620 + i * 60,
          easing: EASE_OUT,
          fill: 'backwards',
        }),
      ),
    ];
    startCounting();
  }

  /** Fold the results away, then let the card return to its usual size. */
  export function close(): void {
    if (!shown || closing) return;
    closing = true;
    stopAnimations();
    stopCounting();
    const done = () => {
      // The fold-away animations hold their end state; clear them so the next open starts fresh.
      stopAnimations();
      closing = false;
      shown = false;
      onShownChange(false);
    };
    if (reducedMotion()) return done();
    const height = outer.offsetHeight;
    animations = [
      outer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }),
      outer.animate([{ height: `${height}px` }, { height: '0px' }], {
        duration: CLOSE_MS,
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
        fill: 'forwards',
      }),
    ];
    void animations[1].finished.then(done).catch(() => {});
  }

  export function isShown(): boolean {
    return shown && !closing;
  }

  const missed = $derived(results ? [...results.missed].sort((a, b) => a.localeCompare(b)) : []);

  function formatTime(ms: number): string {
    const seconds = Math.round(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  const LABELS: Record<Outcome, string> = { first: 'First try', retry: 'Extra try', miss: 'Missed' };
</script>

<div class="results" class:shown bind:this={outer}>
  {#if results}
    <section class="inner" aria-labelledby="results-title">
      <header class="top">
        <h3 id="results-title" tabindex="-1" bind:this={heading}>Round complete</h3>
        <button class="btn hide" onclick={close}>Hide</button>
      </header>
      <p class="set">{results.setLabel} · {results.modeLabel}</p>

      <div class="score">
        <div class="ring" role="img" aria-label="{percent}% accuracy">
          <svg viewBox="0 0 88 88" aria-hidden="true">
            <circle class="track" cx="44" cy="44" r={RADIUS} />
            {#each arcs as arc (arc.kind)}
              <circle class="arc {arc.kind}" cx="44" cy="44" r={RADIUS} stroke-dasharray={arc.dash} stroke-dashoffset={arc.offset} />
            {/each}
          </svg>
          <span class="big" aria-hidden="true">{shownPercent}<span class="pct">%</span></span>
        </div>
        <ul class="key">
          {#each ['first', 'retry', 'miss'] as const as kind (kind)}
            {#if kind !== 'retry' || results.attempts > 1}
              <li><span class="swatch {kind}"></span>{LABELS[kind]} <b>{shownSoFar[kind]}</b></li>
            {/if}
          {/each}
        </ul>
      </div>

      {#if outcomes.length > 1}
        <p class="label">Answers in order</p>
        <div
          class="strip"
          class:dense={outcomes.length > 40}
          bind:this={strip}
          role="img"
          aria-label="Answers in order: {final.first} first try, {final.retry} extra try, {final.miss} missed. Tall bars are first try, middle bars extra try, short bars missed."
        >
          {#each outcomes as outcome, i (i)}<span class={outcome}></span>{/each}
        </div>
      {/if}

      <dl class="stats">
        <div><dt>Correct</dt><dd>{counted(results.correct, 0)}/{results.answered}</dd></div>
        <div><dt>Longest streak</dt><dd>{counted(results.longest, 1)}</dd></div>
        {#if results.time !== null}
          <div>
            <dt>Time</dt>
            <dd>
              {formatTime(counted(results.time, 2))}
              {#if results.newBestTime}<small class="best">New best</small>
              {:else if !results.timeCounts && results.bestTime === null}<small>Best: perfect rounds only</small>
              {:else if results.bestTime !== null}<small>Best {formatTime(results.bestTime)}</small>{/if}
            </dd>
          </div>
        {/if}
        {#if results.reviewAsked > 0}
          <div><dt>Review</dt><dd>{counted(results.reviewCorrect, 3)}/{results.reviewAsked}</dd></div>
        {/if}
      </dl>

      <p class="label">{missed.length ? `To review · ${missed.length}` : 'To review'}</p>
      {#if missed.length}
        <ul class="missed" bind:this={missedList}>
          {#each missed as name (name)}<li>{name}</li>{/each}
        </ul>
        <button class="btn wide" onclick={onRetryMissed}>Retry missed ({missed.length})</button>
      {:else}
        <p class="none">Nothing missed. Every country found.</p>
      {/if}
    </section>
  {/if}
</div>

<style>
  .results {
    display: none;
    overflow: hidden;
    border-bottom: 1px solid var(--divider);
  }
  .results.shown {
    display: block;
  }
  /* Scrolls inside the card when the screen is too short for all of it. */
  .inner {
    max-height: calc(100dvh - 190px);
    overflow-y: auto;
    padding: 10px 10px 12px;
  }
  @media (max-width: 900px) {
    .inner {
      max-height: calc(100dvh - 260px);
    }
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  h3 {
    margin: 0;
    font: 500 11px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    outline: none;
  }
  .hide {
    padding: 2px 7px;
    font-size: 10px;
  }
  .set {
    margin: 2px 0 0;
    font: 400 10px var(--mono);
    color: var(--dim);
  }
  .label,
  dt {
    margin: 0;
    font: 400 9px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--border);
  }
  .label {
    margin-top: 12px;
  }

  /* ---------- ring and key ---------- */
  .score {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 10px;
  }
  .ring {
    position: relative;
    flex: none;
    width: 76px;
    height: 76px;
  }
  .ring svg {
    display: block;
    width: 100%;
    height: 100%;
    transform: rotate(-90deg);
  }
  .ring circle {
    fill: none;
    stroke-width: 7;
  }
  .track {
    stroke: var(--divider);
  }
  .arc.first,
  .swatch.first,
  .strip .first {
    stroke: var(--correct);
    background: var(--correct);
  }
  .arc.retry,
  .swatch.retry,
  .strip .retry {
    stroke: var(--retry);
    background: var(--retry);
  }
  .arc.miss,
  .swatch.miss,
  .strip .miss {
    stroke: var(--wrong);
    background: var(--wrong);
  }
  .big {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font: 500 20px var(--mono);
    letter-spacing: -0.04em;
    font-variant-numeric: tabular-nums;
  }
  .pct {
    margin: 5px 0 0 1px;
    font-size: 10px;
    letter-spacing: 0;
    color: var(--dim);
  }
  .key {
    margin: 0;
    padding: 0;
    list-style: none;
    font: 400 11px/1.8 var(--mono);
  }
  .key b {
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
  .swatch {
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-right: 6px;
  }

  /* ---------- answers in order: tall first try, middle extra try, short missed ---------- */
  .strip {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    height: 16px;
    margin-top: 4px;
  }
  .strip.dense {
    gap: 1px;
  }
  .strip span {
    flex: 1 1 0;
    max-width: 10px;
    transform-origin: bottom;
  }
  .strip .first {
    height: 100%;
  }
  .strip .retry {
    height: 65%;
  }
  .strip .miss {
    height: 30%;
  }

  /* ---------- figures: a bordered grid like the score row ---------- */
  .stats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    margin: 12px 0 0;
    border: 1px solid var(--divider);
    overflow: hidden;
  }
  .stats div {
    padding: 5px 7px;
    box-shadow:
      1px 0 0 var(--divider),
      0 1px 0 var(--divider);
  }
  dd {
    margin: 0;
    font: 500 13px var(--mono);
    font-variant-numeric: tabular-nums;
  }
  dd small {
    display: block;
    font: 400 9px var(--mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--border);
  }
  dd .best {
    font-weight: 500;
    color: var(--sky);
  }

  .missed {
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
    font: 400 12px/1.6 var(--mono);
  }
  .none {
    margin: 4px 0 0;
    font: 400 11px var(--mono);
    color: var(--dim);
  }
  .wide {
    width: 100%;
    margin-top: 8px;
  }
</style>
