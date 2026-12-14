<script lang="ts">
  /**
   * The quiz sidebar: settings button, score, streak and best, and Restart.
   * `children` (the round's results) sits between the header and the score row.
   */
  import type { Snippet } from 'svelte';

  interface Props {
    children?: Snippet;
    score: string;
    streak: number;
    best: number;
    /** The round's stopwatch and best time, when the timer is on. */
    time?: string | null;
    bestTime?: string | null;
    element?: HTMLElement;
    onSettings: () => void;
    onRestart: () => void;
    /** A timed round waiting to start: the button reads Begin instead of Restart round. */
    ready?: boolean;
    onBegin?: () => void;
  }

  let { children, score, streak, best, time = null, bestTime = null, element = $bindable(), onSettings, onRestart, ready = false, onBegin }: Props = $props();
</script>

<section class="card" bind:this={element} aria-label="Quiz">
  <header class="head">
    <h2>Quiz</h2>
    <button class="btn gear" aria-label="Settings" title="Settings" aria-haspopup="dialog" onclick={onSettings}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path
          d="M10.3 2h3.4l.5 2.6a7.6 7.6 0 0 1 1.9 1.1l2.5-.9 1.7 2.9-2 1.8a7.6 7.6 0 0 1 0 2.2l2 1.8-1.7 2.9-2.5-.9a7.6 7.6 0 0 1-1.9 1.1l-.5 2.6h-3.4l-.5-2.6a7.6 7.6 0 0 1-1.9-1.1l-2.5.9-1.7-2.9 2-1.8a7.6 7.6 0 0 1 0-2.2l-2-1.8 1.7-2.9 2.5.9a7.6 7.6 0 0 1 1.9-1.1z"
          fill="none"
          stroke="currentColor"
          stroke-width="1.4"
          stroke-linejoin="round"
        />
        <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.4" />
      </svg>
      <span>Settings</span>
    </button>
  </header>
  {@render children?.()}
  <div class="foot">
    <dl class="stats">
      <div><dt>Score</dt><dd>{score}</dd></div>
      <div><dt>Streak</dt><dd>{streak}</dd></div>
      <div><dt>Best</dt><dd>{best}</dd></div>
      {#if time !== null}
        <div class="time">
          <dt>Time</dt>
          <dd>{time}{#if bestTime !== null}<small> · best {bestTime}</small>{/if}</dd>
        </div>
      {/if}
    </dl>
    {#if ready}
      <button class="btn wide begin" onclick={onBegin}>Begin</button>
    {:else}
      <button class="btn wide" onclick={onRestart}>Restart round</button>
    {/if}
  </div>
</section>

<style>
  .card {
    position: absolute;
    /* Above the effects layer, so map dots and ripples never show through it. */
    z-index: 4;
    top: 12px;
    right: 16px;
    width: 220px;
    background: var(--surface);
    border: 1px solid var(--ink);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 10px;
    border-bottom: 1px solid var(--divider);
  }
  h2 {
    margin: 0;
    font: 500 11px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .gear {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
  }
  .gear svg {
    display: block;
  }
  .foot {
    padding: 10px;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    border: 1px solid var(--divider);
    margin: 0 0 10px;
  }
  .stats div {
    padding: 6px 8px;
  }
  .stats div + div {
    border-left: 1px solid var(--divider);
  }
  /* The stopwatch takes a row of its own under score, streak and best. */
  .stats .time {
    grid-column: 1 / -1;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    border-left: 0;
    border-top: 1px solid var(--divider);
  }
  dd small {
    font: 400 10px var(--mono);
    color: var(--dim);
  }
  dt {
    font: 400 9px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--border);
  }
  dd {
    margin: 0;
    font: 500 14px var(--mono);
    font-variant-numeric: tabular-nums;
  }
  .wide {
    width: 100%;
  }
  /* The one thing to press before a timed round. */
  .begin {
    border-color: var(--ink);
    background: var(--ink);
    color: var(--surface);
  }
  .begin:hover {
    border-color: var(--sky);
    background: var(--sky);
  }
  @media (max-width: 900px) {
    .card {
      top: auto;
      bottom: 12px;
      right: 12px;
      width: 200px;
    }
  }
</style>
