<script lang="ts" module>
  /** Everything the results window shows about a finished round. */
  export interface RoundResults {
    correct: number;
    answered: number;
    longest: number;
    firstTry: number;
    attempts: number;
    /** Names of the countries missed, in any order (shown alphabetically). */
    missed: string[];
    reviewAsked: number;
    reviewCorrect: number;
    /** Round time and best time in ms, when the timer was on. */
    time: number | null;
    bestTime: number | null;
    newBestTime: boolean;
    /** Each scored answer in the order asked: true if right. */
    outcomes: boolean[];
    /** What was asked, e.g. "All 197 countries", and how, e.g. "Click the country". */
    setLabel: string;
    modeLabel: string;
  }
</script>

<script lang="ts">
  /**
   * The end-of-round scorecard, drawn in the quiz card's style. It opens in
   * one smooth move out of the quiz card in the corner (`origin`) and folds
   * back into it when closed; the quiz card is hidden while the scorecard
   * stands in for it. Once open, the figures count up, the accuracy ring
   * sweeps round and each answer ticks into the strip in order.
   */
  import Icon from '../Icon.svelte';

  interface Props {
    results: RoundResults | null;
    /** The quiz card the scorecard grows out of and returns to. */
    origin: HTMLElement | undefined;
    onReplay: () => void;
    onRetryMissed: () => void;
    onSettings: () => void;
    /** Told when the scorecard opens (true) and once it has fully closed (false). */
    onShownChange: (shown: boolean) => void;
  }

  let { results, origin, onReplay, onRetryMissed, onSettings, onShownChange }: Props = $props();

  let dialog: HTMLDialogElement;
  let scrim: HTMLDivElement;
  let frame: HTMLDivElement;
  let card: HTMLElement;
  let strip: HTMLElement | undefined = $state();
  let missedList: HTMLElement | undefined = $state();
  let closing = false;
  let animations: Animation[] = [];

  const OPEN_MS = 460;
  const CLOSE_MS = 380;
  const EASE_OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
  /** When the counting starts, after the card has mostly settled. */
  const COUNT_DELAY = 380;
  /** The accuracy ring and percentage take this long; each figure below takes COUNT_FIGURE_MS. */
  const COUNT_RING_MS = 900;
  const COUNT_FIGURE_MS = 650;
  const COUNT_STAGGER = 90;
  /** The answer strip fills within this time, however long the round. */
  const STRIP_MS = 840;

  /** Ring geometry (viewBox 88). */
  const RADIUS = 38;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  type Box = { left: number; top: number; width: number; height: number };
  const px = (b: Box): Keyframe => ({ left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` });

  /* ---------- counting ---------- */

  /** Milliseconds since counting began; Infinity shows every figure at its final value. */
  let elapsed = $state(Infinity);
  let countFrame = 0;

  const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(Math.max(t, 0), 1), 3);

  function startCounting(): void {
    cancelAnimationFrame(countFrame);
    elapsed = 0;
    const startedAt = performance.now() + COUNT_DELAY;
    const tick = (now: number) => {
      elapsed = Math.max(0, now - startedAt);
      const done = COUNT_DELAY + Math.max(COUNT_RING_MS, STRIP_MS, COUNT_FIGURE_MS + COUNT_STAGGER * 5);
      if (now - startedAt < done) countFrame = requestAnimationFrame(tick);
      else elapsed = Infinity;
    };
    countFrame = requestAnimationFrame(tick);
  }

  function stopCounting(): void {
    cancelAnimationFrame(countFrame);
    elapsed = Infinity;
  }

  const percent = $derived(results && results.answered > 0 ? Math.round((results.correct / results.answered) * 100) : 0);
  const ringProgress = $derived(easeOut(elapsed / COUNT_RING_MS));
  const shownPercent = $derived(Math.round(percent * ringProgress));
  const outcomes = $derived(results?.outcomes ?? []);
  /** Gap between answers ticking into the strip. */
  const stripStep = $derived(Math.min(70, STRIP_MS / Math.max(outcomes.length, 1)));
  const shownAnswers = $derived(Math.min(outcomes.length, Math.ceil(elapsed / stripStep)));
  const shownCorrect = $derived(
    elapsed === Infinity ? (results?.correct ?? 0) : outcomes.slice(0, shownAnswers).filter(Boolean).length,
  );

  /** A figure's value part way through counting; `order` staggers the figures. */
  function counted(value: number, order: number): number {
    return Math.round(value * easeOut((elapsed - 150 - order * COUNT_STAGGER) / COUNT_FIGURE_MS));
  }

  /* ---------- opening and closing ---------- */

  function stopAnimations(): void {
    for (const animation of animations) animation.cancel();
    animations = [];
    frame.style.display = 'none';
  }

  /** Each answer in the strip grows up from the baseline, in order. */
  function animateDetails(): Animation[] {
    const bars = strip ? [...strip.children] : [];
    const names = missedList ? [...missedList.children].slice(0, 24) : [];
    const delayStart = COUNT_DELAY;
    return [
      ...bars.map((bar, i) =>
        bar.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], {
          duration: 220,
          delay: delayStart + i * stripStep,
          easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)',
          fill: 'backwards',
        }),
      ),
      ...names.map((name, i) =>
        name.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], {
          duration: 240,
          delay: delayStart + 600 + i * 60,
          easing: EASE_OUT,
          fill: 'backwards',
        }),
      ),
    ];
  }

  export function open(): void {
    if (dialog.open && !closing) return;
    stopAnimations();
    closing = false;
    if (!dialog.open) dialog.showModal();
    onShownChange(true);
    if (origin) origin.style.visibility = 'hidden';
    if (!origin || reducedMotion()) {
      stopCounting();
      return;
    }
    const from = origin.getBoundingClientRect();
    const to = card.getBoundingClientRect();
    frame.style.display = 'block';
    animations = [
      frame.animate([px(from), px(to)], { duration: OPEN_MS, easing: EASE_OUT, fill: 'both' }),
      scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: OPEN_MS, easing: EASE_OUT }),
      card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: OPEN_MS - 180, fill: 'backwards' }),
      ...animateDetails(),
    ];
    void animations[0].finished.then(() => (frame.style.display = 'none')).catch(() => {});
    startCounting();
  }

  /** Fold the scorecard back into the corner card, then close. */
  export function close(): void {
    if (!dialog.open || closing) return;
    closing = true;
    stopAnimations();
    stopCounting();
    if (!origin || reducedMotion()) {
      dialog.close();
      return;
    }
    const from = card.getBoundingClientRect();
    const to = origin.getBoundingClientRect();
    frame.style.display = 'block';
    animations = [
      card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }),
      frame.animate([px(from), px(to)], { duration: CLOSE_MS, delay: 60, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' }),
      scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CLOSE_MS + 60, easing: 'ease-in', fill: 'forwards' }),
    ];
    void animations[1].finished.then(() => dialog.close()).catch(() => {});
  }

  /** However the window closed, put the corner card back. */
  function closed(): void {
    stopAnimations();
    stopCounting();
    closing = false;
    if (origin) origin.style.visibility = '';
    onShownChange(false);
  }

  const missed = $derived(results ? [...results.missed].sort((a, b) => a.localeCompare(b)) : []);

  function formatTime(ms: number): string {
    const seconds = Math.round(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  /** Close the scorecard and run an action as it folds away. */
  function then(action: () => void): () => void {
    return () => {
      close();
      action();
    };
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="results-title"
  onclose={closed}
  oncancel={(e) => {
    e.preventDefault();
    close();
  }}
  onclick={(e) => {
    if (e.target === dialog || e.target === scrim) close();
  }}
>
  <div class="scrim" bind:this={scrim}></div>
  <div class="frame" bind:this={frame} aria-hidden="true"><span class="frame-head">Round complete</span></div>
  <article class="card" bind:this={card}>
    {#if results}
      {@const right = outcomes.filter(Boolean).length}
      <header class="head">
        <h2 id="results-title">Round complete</h2>
        <span class="set">{results.setLabel} · {results.modeLabel}</span>
      </header>

      <div class="body">
        <div class="score">
          <div class="ring" role="img" aria-label="{percent}% accuracy">
            <svg viewBox="0 0 88 88" aria-hidden="true">
              <circle class="track" cx="44" cy="44" r={RADIUS} />
              <circle
                class="arc"
                cx="44"
                cy="44"
                r={RADIUS}
                stroke-dasharray={CIRCUMFERENCE}
                stroke-dashoffset={CIRCUMFERENCE * (1 - (percent / 100) * ringProgress)}
              />
            </svg>
            <span class="big" aria-hidden="true">{shownPercent}<span class="pct">%</span></span>
          </div>
          <div class="score-side">
            <span class="label">Accuracy</span>
            <span class="of">{shownCorrect} / {results.answered} correct</span>
            {#if outcomes.length > 1}
              <span class="label strip-label">Answers in order</span>
              <div
                class="strip"
                class:dense={outcomes.length > 40}
                bind:this={strip}
                role="img"
                aria-label="Answers in order: {right} right, {outcomes.length - right} wrong. Tall bars are right, short bars are wrong."
              >
                {#each outcomes as ok, i (i)}<span class={ok ? 'ok' : 'no'}></span>{/each}
              </div>
            {/if}
          </div>
        </div>

        <div class="stats-box">
          <dl class="stats">
            <div><dt>Streak</dt><dd>{counted(results.longest, 0)}</dd></div>
            <div><dt>Missed</dt><dd>{counted(missed.length, 1)}</dd></div>
            {#if results.attempts > 1}
              <div><dt>First try</dt><dd>{counted(results.firstTry, 2)}/{results.answered}</dd></div>
            {/if}
            {#if results.time !== null}
              <div>
                <dt>Time</dt>
                <dd>
                  {formatTime(counted(results.time, 3))}
                  {#if results.newBestTime}<small class="best">New best</small>
                  {:else if results.bestTime !== null}<small>Best {formatTime(results.bestTime)}</small>{/if}
                </dd>
              </div>
            {/if}
            {#if results.reviewAsked > 0}
              <div><dt>Review</dt><dd>{counted(results.reviewCorrect, 4)}/{results.reviewAsked}</dd></div>
            {/if}
          </dl>
        </div>

        <section class="review">
          <h3 class="label">{missed.length ? `To review · ${missed.length}` : 'To review'}</h3>
          {#if missed.length}
            <ul bind:this={missedList}>
              {#each missed as name (name)}<li>{name}</li>{/each}
            </ul>
          {:else}
            <p class="none">Nothing missed. Every country found.</p>
          {/if}
        </section>
      </div>

      <footer class="foot">
        <button class="btn primary" onclick={then(onReplay)}>
          <Icon name="again" size={14} />
          Play again
        </button>
        <div class="row">
          {#if missed.length}
            <button class="btn" onclick={then(onRetryMissed)}>Retry missed ({missed.length})</button>
          {/if}
          <button class="btn" onclick={then(onSettings)}>Settings</button>
          <button class="btn" onclick={() => close()}>Close</button>
        </div>
      </footer>
    {/if}
  </article>
</dialog>

<style>
  /* The dialog is a see-through layer over the page; the scrim dims it and the card sits in the middle. */
  dialog {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100dvh;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--ink);
    overflow: hidden;
  }
  dialog[open] {
    display: grid;
    place-items: center;
  }
  dialog::backdrop {
    background: transparent;
  }
  .scrim {
    position: fixed;
    inset: 0;
    background: rgba(8, 12, 24, 0.45);
  }
  /* The outline that travels from the corner card to the scorecard. */
  .frame {
    display: none;
    position: fixed;
    z-index: 2;
    background: var(--surface);
    border: 1px solid var(--ink);
    overflow: hidden;
    pointer-events: none;
  }
  /* The card's header strip, carried along so the outline reads as the card itself. */
  .frame-head {
    display: block;
    padding: 10px 12px;
    border-bottom: 1px solid var(--divider);
    font: 500 11px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  /* ---------- the card: the quiz card's look, larger ---------- */
  .card {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    width: min(440px, calc(100vw - 24px));
    max-height: calc(100dvh - 32px);
    background: var(--surface);
    border: 1px solid var(--ink);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--divider);
  }
  h2 {
    margin: 0;
    font: 500 11px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .set {
    overflow: hidden;
    font: 400 10px var(--mono);
    color: var(--dim);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .body {
    overflow-y: auto;
    padding: 14px 12px 4px;
  }
  .label,
  dt {
    font: 400 9px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--border);
  }

  .score {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  /* The accuracy ring, with the percentage in its middle. */
  .ring {
    position: relative;
    flex: none;
    width: 96px;
    height: 96px;
  }
  .ring svg {
    display: block;
    width: 100%;
    height: 100%;
    transform: rotate(-90deg);
  }
  .ring circle {
    fill: none;
    stroke-width: 5;
  }
  .track {
    stroke: var(--divider);
  }
  .arc {
    stroke: var(--sky);
  }
  .big {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font: 500 26px var(--mono);
    letter-spacing: -0.04em;
    font-variant-numeric: tabular-nums;
  }
  .pct {
    margin: 6px 0 0 1px;
    font-size: 12px;
    letter-spacing: 0;
    color: var(--dim);
  }
  .score-side {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    gap: 2px;
  }
  .of {
    font: 500 13px var(--mono);
    font-variant-numeric: tabular-nums;
  }
  .strip-label {
    margin-top: 10px;
  }
  /* One bar per answer, in order: tall and dark when right, short and red when wrong. */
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
  .strip .ok {
    height: 100%;
    background: var(--ink);
  }
  .strip .no {
    height: 35%;
    background: var(--wrong);
  }

  /*
   * As in the quiz card: a bordered grid of figures. Each cell draws its own
   * right and bottom hairline and the box clips those at its edge, so the
   * lines stay even however the cells wrap.
   */
  .stats-box {
    margin-top: 14px;
    border: 1px solid var(--divider);
    overflow: hidden;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(78px, 1fr));
    margin: 0 -1px -1px 0;
  }
  .stats div {
    padding: 6px 8px;
    box-shadow:
      1px 0 0 var(--divider),
      0 1px 0 var(--divider);
  }
  dd {
    margin: 0;
    font: 500 14px var(--mono);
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

  .review {
    margin-top: 14px;
  }
  h3 {
    margin: 0 0 6px;
  }
  .review ul {
    columns: 2;
    column-gap: 16px;
    max-height: 120px;
    overflow-y: auto;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .review li {
    padding: 2px 0;
    font: 400 12px var(--mono);
    break-inside: avoid;
  }
  .none {
    margin: 0;
    font: 400 12px var(--mono);
    color: var(--dim);
  }

  .foot {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px;
  }
  .primary {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 9px 10px;
    border-color: var(--ink);
  }
  .primary:hover {
    color: var(--sky);
    border-color: var(--sky);
  }
  .row {
    display: flex;
    gap: 6px;
  }
  .row .btn {
    flex: 1;
    white-space: nowrap;
  }

  @media (max-width: 420px) {
    .review ul {
      columns: 1;
    }
    .row {
      flex-wrap: wrap;
    }
  }
</style>
