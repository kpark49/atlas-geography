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
    /** What was asked, e.g. "All 197 countries", and how, e.g. "Click the country". */
    setLabel: string;
    modeLabel: string;
  }
</script>

<script lang="ts">
  /**
   * The end-of-round scorecard, drawn in the quiz card's style. It opens by
   * stretching out of the quiz card in the corner (`origin`) and folds back
   * into it when closed; the quiz card is hidden while the scorecard stands
   * in for it.
   */
  import Icon from '../Icon.svelte';

  interface Props {
    results: RoundResults | null;
    /** The quiz card the scorecard grows out of and returns to. */
    origin: HTMLElement | undefined;
    onReplay: () => void;
    onRetryMissed: () => void;
    onSettings: () => void;
  }

  let { results, origin, onReplay, onRetryMissed, onSettings }: Props = $props();

  let dialog: HTMLDialogElement;
  let scrim: HTMLDivElement;
  let frame: HTMLDivElement;
  let card: HTMLElement;
  let closing = false;
  let animations: Animation[] = [];

  /** Stretch: across and to the middle first, then down to full height. */
  const OPEN_MS = 520;
  const CLOSE_MS = 380;
  const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';

  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  type Box = { left: number; top: number; width: number; height: number };
  const px = (b: Box): Keyframe => ({ left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` });

  /** The frame's path between the corner card and the scorecard: width and place first, then height. */
  function path(from: Box, to: Box): Keyframe[] {
    const mid: Box = { left: to.left, width: to.width, height: from.height, top: to.top + to.height / 2 - from.height / 2 };
    return [px(from), { ...px(mid), offset: 0.45 }, px(to)];
  }

  function stopAnimations(): void {
    for (const animation of animations) animation.cancel();
    animations = [];
    frame.style.display = 'none';
  }

  export function open(): void {
    if (dialog.open && !closing) return;
    stopAnimations();
    closing = false;
    if (!dialog.open) dialog.showModal();
    if (!origin || reducedMotion()) {
      if (origin) origin.style.visibility = 'hidden';
      return;
    }
    const from = origin.getBoundingClientRect();
    const to = card.getBoundingClientRect();
    origin.style.visibility = 'hidden';
    frame.style.display = 'block';
    animations = [
      frame.animate(path(from, to), { duration: OPEN_MS, easing: EASE, fill: 'both' }),
      scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: OPEN_MS, easing: 'ease-out' }),
      card.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: OPEN_MS - 80, fill: 'backwards' }),
    ];
    void animations[0].finished.then(() => (frame.style.display = 'none')).catch(() => {});
  }

  /** Fold the scorecard back into the corner card, then close. */
  export function close(): void {
    if (!dialog.open || closing) return;
    closing = true;
    stopAnimations();
    if (!origin || reducedMotion()) {
      dialog.close();
      return;
    }
    const from = card.getBoundingClientRect();
    const to = origin.getBoundingClientRect();
    frame.style.display = 'block';
    animations = [
      card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }),
      frame.animate(path(to, from).reverse().map((k, i) => ({ ...k, offset: [0, 0.55, 1][i] })), {
        duration: CLOSE_MS,
        delay: 60,
        easing: EASE,
        fill: 'both',
      }),
      scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CLOSE_MS + 60, easing: 'ease-in', fill: 'forwards' }),
    ];
    void animations[1].finished.then(() => dialog.close()).catch(() => {});
  }

  /** However the window closed, put the corner card back. */
  function closed(): void {
    stopAnimations();
    closing = false;
    if (origin) origin.style.visibility = '';
  }

  const percent = $derived(results && results.answered > 0 ? Math.round((results.correct / results.answered) * 100) : 0);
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
      <header class="head">
        <h2 id="results-title">Round complete</h2>
        <span class="set">{results.setLabel} · {results.modeLabel}</span>
      </header>

      <div class="body">
        <div class="score">
          <span class="big">{percent}<span class="pct">%</span></span>
          <span class="score-side">
            <span class="label">Accuracy</span>
            <span class="of">{results.correct} / {results.answered} correct</span>
          </span>
        </div>
        <div class="bar" aria-hidden="true"><span style:width="{percent}%"></span></div>

        <div class="stats-box">
          <dl class="stats">
            <div><dt>Streak</dt><dd>{results.longest}</dd></div>
            <div><dt>Missed</dt><dd>{missed.length}</dd></div>
            {#if results.attempts > 1}
              <div><dt>First try</dt><dd>{results.firstTry}/{results.answered}</dd></div>
            {/if}
            {#if results.time !== null}
              <div>
                <dt>Time</dt>
                <dd>
                  {formatTime(results.time)}
                  {#if results.newBestTime}<small class="best">New best</small>
                  {:else if results.bestTime !== null}<small>Best {formatTime(results.bestTime)}</small>{/if}
                </dd>
              </div>
            {/if}
            {#if results.reviewAsked > 0}
              <div><dt>Review</dt><dd>{results.reviewCorrect}/{results.reviewAsked}</dd></div>
            {/if}
          </dl>
        </div>

        <section class="review">
          <h3 class="label">{missed.length ? `To review · ${missed.length}` : 'To review'}</h3>
          {#if missed.length}
            <ul>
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
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
  }
  .big {
    font: 500 52px/0.9 var(--mono);
    letter-spacing: -0.04em;
  }
  .pct {
    margin-left: 2px;
    font-size: 24px;
    color: var(--dim);
  }
  .score-side {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
    padding-bottom: 2px;
  }
  .of {
    font: 500 12px var(--mono);
    color: var(--dim);
  }
  .bar {
    height: 2px;
    margin-top: 12px;
    background: var(--divider);
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--sky);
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
