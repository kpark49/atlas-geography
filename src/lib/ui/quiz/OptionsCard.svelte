<script lang="ts">
  import { LEVELS, REGIONS, type Level, type Region } from '#lib/games/quiz.ts';
  import type { ThemeName } from '#lib/map/palette.ts';
  import type { QuizSettings } from '#lib/state/settings.ts';

  interface Props {
    settings: QuizSettings;
    theme: ThemeName;
    score: string;
    streak: number;
    best: number;
    hidden: boolean;
    element?: HTMLElement;
    onChange: (patch: Partial<QuizSettings>) => void;
    onTheme: () => void;
    onToggleHidden: () => void;
    onRestart: () => void;
  }

  let {
    settings,
    theme,
    score,
    streak,
    best,
    hidden,
    element = $bindable(),
    onChange,
    onTheme,
    onToggleHidden,
    onRestart,
  }: Props = $props();

  const LEVEL_LABELS: Record<Level, string> = { Easy: 'Easy', Normal: 'Norm', Hard: 'Hard' };
</script>

<section class="card" bind:this={element} aria-label="Quiz and options">
  <header class="head">
    <h2>Quiz &amp; Options</h2>
    <button class="btn small" aria-expanded={!hidden} aria-controls="quiz-options" onclick={onToggleHidden}>
      {hidden ? 'Show' : 'Hide'}
    </button>
  </header>

  <div class="body" id="quiz-options" hidden={hidden}>
    <div class="row">
      <span id="view-label">View</span>
      <div class="segmented" role="group" aria-labelledby="view-label">
        <button class="btn" aria-pressed={settings.view === 'map'} onclick={() => onChange({ view: 'map' })}>Map</button>
        <button class="btn" aria-pressed={settings.view === 'globe'} onclick={() => onChange({ view: 'globe' })}>Globe</button>
      </div>
    </div>
    <div class="row">
      <span>Islands</span>
      <button class="btn" aria-pressed={settings.panels} onclick={() => onChange({ panels: !settings.panels })}>
        Panels {settings.panels ? 'On' : 'Off'}
      </button>
    </div>
    <div class="row">
      <label for="region">Region</label>
      <select id="region" value={settings.region} onchange={(e) => onChange({ region: e.currentTarget.value as Region })}>
        {#each REGIONS as region (region)}
          <option value={region}>{region}</option>
        {/each}
      </select>
    </div>
    <div class="row">
      <span id="level-label">Level</span>
      <div class="segmented" role="group" aria-labelledby="level-label">
        {#each LEVELS as level (level)}
          <button class="btn" aria-pressed={settings.level === level} onclick={() => onChange({ level })}>
            {LEVEL_LABELS[level]}
          </button>
        {/each}
      </div>
    </div>
    <div class="row">
      <span>Hints</span>
      <button class="btn" aria-pressed={settings.hints} onclick={() => onChange({ hints: !settings.hints })}>
        Hints {settings.hints ? 'On' : 'Off'}
      </button>
    </div>
    <div class="row">
      <span>Theme</span>
      <button class="btn" aria-pressed={theme === 'dark'} onclick={onTheme}>Dark {theme === 'dark' ? 'On' : 'Off'}</button>
    </div>
    <div class="row">
      <span>Audio</span>
      <button class="btn" aria-pressed={settings.sound} onclick={() => onChange({ sound: !settings.sound })}>
        Sound {settings.sound ? 'On' : 'Off'}
      </button>
    </div>
  </div>

  <footer class="foot">
    <dl class="stats">
      <div><dt>Score</dt><dd>{score}</dd></div>
      <div><dt>Streak</dt><dd>{streak}</dd></div>
      <div><dt>Best</dt><dd>{best}</dd></div>
    </dl>
    <button class="btn wide" onclick={onRestart}>Restart round</button>
  </footer>
</section>

<style>
  .card {
    position: absolute;
    z-index: 2;
    top: 12px;
    right: 16px;
    width: 240px;
    background: var(--surface);
    border: 1px solid var(--ink);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 10px;
  }
  h2 {
    margin: 0;
    font: 500 11px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .btn.small {
    padding: 3px 7px;
  }
  .body {
    border-top: 1px solid var(--divider);
    padding: 10px 10px 0;
  }
  .body[hidden] {
    display: none;
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
    font: 400 11px var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--dim);
  }
  .segmented {
    display: flex;
  }
  .segmented .btn {
    padding: 5px 6px;
    font-size: 10px;
  }
  .segmented .btn + .btn {
    border-left: 0;
  }
  .segmented .btn[aria-pressed='true'] + .btn {
    border-left: 0;
  }
  /* Keep the selected segment's left edge blue. */
  .segmented .btn[aria-pressed='true'] {
    position: relative;
    box-shadow: -1px 0 0 var(--sky);
  }
  .segmented .btn:first-child[aria-pressed='true'] {
    box-shadow: none;
  }
  select {
    font: 400 11px var(--mono);
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink);
    padding: 5px;
    width: 130px;
    border-radius: 0;
  }
  .foot {
    border-top: 1px solid var(--divider);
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
  dt {
    font: 400 9px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--border);
  }
  dd {
    margin: 0;
    font: 500 14px var(--mono);
  }
  .wide {
    width: 100%;
  }
  @media (max-width: 900px) {
    .card {
      top: auto;
      bottom: 12px;
      right: 12px;
      width: 220px;
    }
  }
</style>
