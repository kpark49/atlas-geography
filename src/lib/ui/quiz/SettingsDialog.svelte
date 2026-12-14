<script lang="ts">
  /**
   * Every quiz option, in a centred window over a dimmed page. Changes apply
   * as they are made; the round restarts for those that change what is asked.
   */
  import { LEVELS, type Level } from '#lib/games/fame.ts';
  import { TYPINGS } from '#lib/games/names.ts';
  import { CONTINENTS, SUBREGION_NAMES, type RegionChip } from '#lib/games/regions.ts';
  import { ATTEMPTS, QUESTION_SECONDS, type QuizSettings, type ThemeChoice } from '#lib/state/settings.ts';

  interface Props {
    settings: QuizSettings;
    themeChoice: ThemeChoice;
    onChange: (patch: Partial<QuizSettings>) => void;
    onTheme: (choice: ThemeChoice) => void;
    onClose: () => void;
  }

  let { settings, themeChoice, onChange, onTheme, onClose }: Props = $props();

  let dialog: HTMLDialogElement;

  export function open(): void {
    dialog.showModal();
  }

  export function close(): void {
    dialog.close();
  }

  const LEVEL_LABELS: Record<Level, string> = { Top50: '50', Top100: '100', All: 'All' };

  function toggleRegion(chip: RegionChip): void {
    const on = settings.regions.includes(chip);
    onChange({ regions: on ? settings.regions.filter((r) => r !== chip) : [...settings.regions, chip] });
  }
</script>

{#snippet setting(id: string, label: string, description: string, control: import('svelte').Snippet)}
  <div class="setting">
    <div class="text">
      <span class="name" id="opt-{id}">{label}</span>
      <p class="desc" id="desc-{id}">{description}</p>
    </div>
    <div class="control">{@render control()}</div>
  </div>
{/snippet}

{#snippet segmented(id: string, options: readonly { value: unknown; text: string }[], current: unknown, pick: (value: never) => void)}
  <div class="segmented" role="group" aria-labelledby="opt-{id}" aria-describedby="desc-{id}">
    {#each options as option (option.text)}
      <button class="btn" aria-pressed={current === option.value} onclick={() => pick(option.value as never)}>
        {option.text}
      </button>
    {/each}
  </div>
{/snippet}

{#snippet toggle(id: string, on: boolean, flip: () => void)}
  <button class="btn" aria-pressed={on} aria-labelledby="opt-{id}" aria-describedby="desc-{id}" onclick={flip}>
    {on ? 'On' : 'Off'}
  </button>
{/snippet}

{#snippet regionBox(chip: RegionChip)}
  <label class="check">
    <input type="checkbox" checked={settings.regions.includes(chip)} onchange={() => toggleRegion(chip)} />
    <span class="box" aria-hidden="true"></span>
    {chip}
  </label>
{/snippet}

<!-- A click on the dimmed area outside the window closes it, like Escape. -->
<dialog
  bind:this={dialog}
  aria-labelledby="settings-title"
  onclose={onClose}
  onclick={(e) => {
    if (e.target === dialog) dialog.close();
  }}
>
  <div class="window">
    <header class="head">
      <h2 id="settings-title">Settings</h2>
      <button class="btn" onclick={() => dialog.close()}>Done</button>
    </header>
    <div class="body">
      <section class="group">
        <h3>Quiz set</h3>
        <fieldset class="regions" aria-describedby="desc-regions">
          <legend class="name">Regions</legend>
          <p class="desc" id="desc-regions">Which parts of the world you're asked about. Tick as many as you like.</p>
          <div class="region-head">
            <span class="sub">Continents</span>
            <span class="actions">
              <button class="link" onclick={() => onChange({ regions: [...CONTINENTS] })}>All</button>
              <button class="link" onclick={() => onChange({ regions: [] })}>None</button>
            </span>
          </div>
          <div class="checks">
            {#each CONTINENTS as chip (chip)}{@render regionBox(chip)}{/each}
          </div>
          <div class="region-head"><span class="sub">More regions</span></div>
          <div class="checks">
            {#each SUBREGION_NAMES as chip (chip)}{@render regionBox(chip)}{/each}
          </div>
        </fieldset>
        {#snippet levelControl()}
          {@render segmented(
            'level',
            LEVELS.map((level) => ({ value: level, text: LEVEL_LABELS[level] })),
            settings.level,
            (level: Level) => onChange({ level }),
          )}
        {/snippet}
        {@render setting('level', 'Level', 'Only the 50 or 100 best-known countries, or all 197.', levelControl)}
      </section>

      <section class="group">
        <h3>Rules</h3>
        {#snippet questionControl()}
          {@render segmented(
            'question',
            [
              { value: 'click', text: 'Click' },
              { value: 'type', text: 'Type' },
            ],
            settings.questionType,
            (questionType: QuizSettings['questionType']) => onChange({ questionType }),
          )}
        {/snippet}
        {@render setting('question', 'Question', 'Click the named country on the map, or type the name of the highlighted one.', questionControl)}
        {#if settings.questionType === 'type'}
          {#snippet typingControl()}
            {@render segmented(
              'typing',
              TYPINGS.map((typing) => ({ value: typing, text: typing })),
              settings.typing,
              (typing: QuizSettings['typing']) => onChange({ typing }),
            )}
          {/snippet}
          <div class="nested">
            {@render setting(
              'typing',
              'Typing',
              "Strict needs the exact name (capitals and accents don't matter). Forgiving also accepts small typos and other common names.",
              typingControl,
            )}
          </div>
        {/if}
        {#snippet answeredControl()}
          {@render segmented(
            'answered',
            [
              { value: 'keep', text: 'Keep' },
              { value: 'fade', text: 'Fade' },
            ],
            settings.answered,
            (answered: QuizSettings['answered']) => onChange({ answered }),
          )}
        {/snippet}
        {@render setting('answered', 'Answered', 'Keep answered countries colored, or let them fade back to blank after a moment.', answeredControl)}
        {#snippet attemptsControl()}
          {@render segmented(
            'attempts',
            ATTEMPTS.map((n) => ({ value: n, text: String(n) })),
            settings.attempts,
            (attempts: number) => onChange({ attempts }),
          )}
        {/snippet}
        {@render setting('attempts', 'Attempts', 'How many tries you get before the answer is shown.', attemptsControl)}
        {#snippet timerControl()}
          {@render segmented(
            'timer',
            [
              { value: 'off', text: 'Off' },
              { value: 'question', text: 'Question' },
              { value: 'round', text: 'Round' },
            ],
            settings.timer,
            (timer: QuizSettings['timer']) => onChange({ timer }),
          )}
        {/snippet}
        {@render setting('timer', 'Timer', 'No timer, a time limit on each question, or a stopwatch for the whole round.', timerControl)}
        {#if settings.timer === 'question'}
          {#snippet secondsControl()}
            {@render segmented(
              'seconds',
              QUESTION_SECONDS.map((n) => ({ value: n, text: `${n}s` })),
              settings.questionSeconds,
              (questionSeconds: number) => onChange({ questionSeconds }),
            )}
          {/snippet}
          <div class="nested">
            {@render setting('seconds', 'Seconds', 'Time allowed for each question. Running out counts as a miss.', secondsControl)}
          </div>
        {/if}
        {#snippet missControl()}
          {@render segmented(
            'miss',
            [
              { value: 'move', text: 'Move on' },
              { value: 'reask', text: 'Re-ask' },
            ],
            settings.afterMiss,
            (afterMiss: QuizSettings['afterMiss']) => onChange({ afterMiss }),
          )}
        {/snippet}
        {@render setting('miss', 'After a miss', 'Move on, or ask each missed country once more at the end as practice.', missControl)}
      </section>

      <section class="group">
        <h3>Map</h3>
        {#snippet viewControl()}
          {@render segmented(
            'view',
            [
              { value: 'map', text: 'Map' },
              { value: 'globe', text: 'Globe' },
            ],
            settings.view,
            (view: QuizSettings['view']) => onChange({ view }),
          )}
        {/snippet}
        {@render setting('view', 'View', 'A flat world map, or a 3D globe you can spin.', viewControl)}
        {#snippet islandsControl()}
          {@render toggle('islands', settings.panels, () => onChange({ panels: !settings.panels }))}
        {/snippet}
        {@render setting('islands', 'Islands', 'Close-up panels for the small Caribbean and Pacific island countries.', islandsControl)}
      </section>

      <section class="group">
        <h3>Preferences</h3>
        {#snippet themeControl()}
          {@render segmented(
            'theme',
            [
              { value: 'light', text: 'Light' },
              { value: 'dark', text: 'Dark' },
              { value: 'auto', text: 'Auto' },
            ],
            themeChoice,
            onTheme,
          )}
        {/snippet}
        {@render setting('theme', 'Theme', 'Light, dark, or Auto to match your device.', themeControl)}
        {#snippet soundControl()}
          {@render toggle('sound', settings.sound, () => onChange({ sound: !settings.sound }))}
        {/snippet}
        {@render setting('sound', 'Sound', 'Sound effects for right and wrong answers.', soundControl)}
      </section>
    </div>
  </div>
</dialog>

<style>
  dialog {
    padding: 0;
    border: 1px solid var(--ink);
    background: var(--surface);
    color: var(--ink);
    width: min(520px, calc(100vw - 24px));
    max-width: none;
    max-height: calc(100dvh - 32px);
  }
  dialog::backdrop {
    background: rgba(8, 12, 24, 0.45);
  }
  .window {
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - 34px);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    border-bottom: 1px solid var(--divider);
  }
  h2 {
    margin: 0;
    font: 500 22px var(--serif);
  }
  .body {
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 14px 16px 6px;
  }
  .group {
    margin-bottom: 8px;
  }
  h3 {
    margin: 0 0 10px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--divider);
    font: 400 9px var(--mono);
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--border);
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
  .setting {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    margin-bottom: 14px;
  }
  .text {
    min-width: 0;
  }
  .name {
    display: block;
    padding: 0;
    font: 400 11px var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ink);
  }
  .desc {
    margin: 3px 0 0;
    font: 400 12px/1.4 var(--sans);
    color: var(--dim);
  }
  .control {
    flex: none;
  }
  /* Settings that only appear because of the one above them. */
  .nested {
    margin: -4px 0 14px;
    padding-left: 12px;
    border-left: 2px solid var(--divider);
  }
  .nested .setting {
    margin-bottom: 0;
  }
  .regions {
    margin: 0 0 16px;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  .region-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    margin: 10px 0 6px;
  }
  .sub {
    font: 400 9px var(--mono);
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--border);
  }
  .actions {
    display: flex;
    gap: 10px;
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    font: 400 10px var(--mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--sky);
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
  }
  .checks {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px 12px;
  }
  .check {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 0;
    font: 400 12px var(--sans);
    color: var(--ink);
    cursor: pointer;
  }
  /* The real checkbox stays in place for keyboards and screen readers, drawn by .box. */
  .check input {
    position: absolute;
    left: 0;
    width: 14px;
    height: 14px;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .box {
    flex: none;
    width: 14px;
    height: 14px;
    border: 1px solid var(--ink);
    background: var(--surface);
    display: grid;
    place-items: center;
  }
  /* A tick mark, so a checked box never depends on color alone. */
  .check input:checked + .box {
    background: var(--sky);
    border-color: var(--sky);
  }
  .check input:checked + .box::after {
    content: '';
    width: 4px;
    height: 8px;
    margin-top: -2px;
    border: solid var(--surface);
    border-width: 0 2px 2px 0;
    transform: rotate(45deg);
  }
  .check input:focus-visible + .box {
    outline: 2px solid var(--sky);
    outline-offset: 2px;
  }
  @media (max-width: 480px) {
    .checks {
      grid-template-columns: repeat(2, 1fr);
    }
    .setting {
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;
    }
  }
</style>
