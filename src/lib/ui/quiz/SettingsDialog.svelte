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

  const LEVEL_LABELS: Record<Level, [short: string, long: string]> = {
    Top50: ['50', 'The 50 best-known countries'],
    Top100: ['100', 'The 100 best-known countries'],
    All: ['All', 'All 197 countries'],
  };

  function toggleRegion(chip: RegionChip): void {
    const on = settings.regions.includes(chip);
    onChange({ regions: on ? settings.regions.filter((r) => r !== chip) : [...settings.regions, chip] });
  }
</script>

{#snippet segmented(label: string, options: readonly { value: unknown; text: string; title?: string }[], current: unknown, pick: (value: never) => void)}
  <div class="row">
    <span id="opt-{label}">{label}</span>
    <div class="segmented" role="group" aria-labelledby="opt-{label}">
      {#each options as option (option.text)}
        <button class="btn" aria-pressed={current === option.value} title={option.title} onclick={() => pick(option.value as never)}>
          {option.text}
        </button>
      {/each}
    </div>
  </div>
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
      <div class="block">
        <span class="label" id="regions-label">Regions</span>
        <div class="chips" role="group" aria-labelledby="regions-label">
          {#each CONTINENTS as chip (chip)}
            <button class="btn chip" aria-pressed={settings.regions.includes(chip)} onclick={() => toggleRegion(chip)}>{chip}</button>
          {/each}
          <button class="btn chip action" onclick={() => onChange({ regions: [...CONTINENTS] })}>All</button>
          <button class="btn chip action" onclick={() => onChange({ regions: [] })}>None</button>
        </div>
        <span class="label more" id="more-label">More</span>
        <div class="chips" role="group" aria-labelledby="more-label">
          {#each SUBREGION_NAMES as chip (chip)}
            <button class="btn chip" aria-pressed={settings.regions.includes(chip)} onclick={() => toggleRegion(chip)}>{chip}</button>
          {/each}
        </div>
      </div>
      {@render segmented(
        'Level',
        LEVELS.map((level) => ({ value: level, text: LEVEL_LABELS[level][0], title: LEVEL_LABELS[level][1] })),
        settings.level,
        (level: Level) => onChange({ level }),
      )}
      </section>
      <section class="group">
      <h3>Rules</h3>
      {@render segmented(
        'Question',
        [
          { value: 'click', text: 'Click', title: 'Click the country' },
          { value: 'type', text: 'Type', title: 'Type the name' },
        ],
        settings.questionType,
        (questionType: QuizSettings['questionType']) => onChange({ questionType }),
      )}
      {@render segmented(
        'Attempts',
        ATTEMPTS.map((n) => ({ value: n, text: String(n), title: n === 1 ? '1 try per question' : `${n} tries per question` })),
        settings.attempts,
        (attempts: number) => onChange({ attempts }),
      )}
      {@render segmented(
        'Timer',
        [
          { value: 'off', text: 'Off' },
          { value: 'question', text: 'Question', title: 'A time limit per question' },
          { value: 'round', text: 'Round', title: 'Time the whole round' },
        ],
        settings.timer,
        (timer: QuizSettings['timer']) => onChange({ timer }),
      )}
      {#if settings.timer === 'question'}
        {@render segmented(
          'Seconds',
          QUESTION_SECONDS.map((n) => ({ value: n, text: `${n}s` })),
          settings.questionSeconds,
          (questionSeconds: number) => onChange({ questionSeconds }),
        )}
      {/if}
      {@render segmented(
        'After a miss',
        [
          { value: 'move', text: 'Move on' },
          { value: 'reask', text: 'Re-ask', title: 'Ask each missed country again at the end, as review' },
        ],
        settings.afterMiss,
        (afterMiss: QuizSettings['afterMiss']) => onChange({ afterMiss }),
      )}
      <div class="row">
        <span>Hints</span>
        <button class="btn" aria-pressed={settings.hints} onclick={() => onChange({ hints: !settings.hints })}>
          Hints {settings.hints ? 'On' : 'Off'}
        </button>
      </div>
      {#if settings.questionType === 'type'}
        {@render segmented(
          'Typing',
          TYPINGS.map((typing) => ({ value: typing, text: typing })),
          settings.typing,
          (typing: QuizSettings['typing']) => onChange({ typing }),
        )}
      {/if}
      </section>
      <section class="group">
      <h3>Map</h3>
      {@render segmented(
        'View',
        [
          { value: 'map', text: 'Map' },
          { value: 'globe', text: 'Globe' },
        ],
        settings.view,
        (view: QuizSettings['view']) => onChange({ view }),
      )}
      <div class="row">
        <span>Islands</span>
        <button class="btn" aria-pressed={settings.panels} onclick={() => onChange({ panels: !settings.panels })}>
          Panels {settings.panels ? 'On' : 'Off'}
        </button>
      </div>
      {@render segmented(
        'Answered',
        [
          { value: 'keep', text: 'Keep', title: 'Answered countries stay colored until the round ends' },
          { value: 'fade', text: 'Fade', title: 'Answered countries go back to blank after a moment' },
        ],
        settings.answered,
        (answered: QuizSettings['answered']) => onChange({ answered }),
      )}
      </section>
      <section class="group">
      <h3>Preferences</h3>
      {@render segmented(
        'Theme',
        [
          { value: 'light', text: 'Light' },
          { value: 'dark', text: 'Dark' },
          { value: 'auto', text: 'Auto', title: "Follow the device's setting" },
        ],
        themeChoice,
        onTheme,
      )}
      <div class="row">
        <span>Sound</span>
        <button class="btn" aria-pressed={settings.sound} onclick={() => onChange({ sound: !settings.sound })}>
          Sound {settings.sound ? 'On' : 'Off'}
        </button>
      </div>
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
    width: min(640px, calc(100vw - 24px));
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
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 28px;
    align-items: start;
  }
  /* Quiz set spans both columns (the region chips need the width). */
  .group:first-child {
    grid-column: 1 / -1;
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
  @media (max-width: 600px) {
    .body {
      grid-template-columns: 1fr;
    }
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
  .row > span {
    white-space: nowrap;
  }
  .block {
    margin-bottom: 10px;
  }
  .label {
    display: block;
    margin-bottom: 6px;
    font: 400 11px var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--dim);
  }
  .label.more {
    margin-top: 8px;
    font-size: 9px;
    color: var(--border);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .chip {
    padding: 4px 6px;
    font-size: 10px;
    letter-spacing: 0.04em;
  }
  .chip.action {
    border-style: dashed;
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
</style>
