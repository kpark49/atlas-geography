<script lang="ts">
  /**
   * Every quiz option, in a centred window over a dimmed page. Each choice is
   * a tile with an icon and a line saying what it does. Changes apply as they
   * are made; the round restarts for those that change what is asked.
   */
  import { COUNTRIES, type Continent } from '#lib/countries.ts';
  import { LEVEL_SIZE, type Level } from '#lib/games/fame.ts';
  import { inCountryList } from '#lib/games/quiz.ts';
  import {
    CONTINENTS,
    REGION_TREE,
    continentTick,
    partTicked,
    regionCountries,
    regionSize,
    toggleContinent,
    togglePart,
    type RegionChip,
  } from '#lib/games/regions.ts';
  import type { FlagQuizSettings, QuizSettings, ThemeChoice } from '#lib/state/settings.ts';
  import type { ThemeName } from '#lib/map/palette.ts';
  import Icon from '../Icon.svelte';
  import type { IconName } from '../icons.ts';

  interface Props {
    /** The map quiz's settings, or the flag quiz's (which has no map or question-type options). */
    settings: QuizSettings | FlagQuizSettings;
    /** Which game the settings are for: the flag quiz leaves out everything about the map. */
    game?: 'map' | 'flags';
    /** The theme showing now (Auto, the first-visit default, resolves to one of these). */
    theme: ThemeName;
    onChange: (patch: Partial<QuizSettings>) => void;
    onTheme: (choice: ThemeChoice) => void;
    onClose: () => void;
    /** Puts every setting back to its default. */
    onReset: () => void;
    /** On phones the globe is the only view, so the Map section (view and island panels) is left out. */
    globeOnly?: boolean;
    /** Whether any island panel is open now (they start open or closed by screen size). */
    panelsShown: boolean;
  }

  let { settings, game = 'map', theme, onChange, onTheme, onClose, onReset, globeOnly = false, panelsShown }: Props = $props();

  /** The map quiz's own settings, or null in the flag quiz. */
  const mapSettings = $derived(game === 'map' ? (settings as QuizSettings) : null);

  let dialog: HTMLDialogElement;

  export function open(): void {
    dialog.showModal();
  }

  export function close(): void {
    dialog.close();
  }

  /* ---------- the tile settings ---------- */

  interface Choice {
    value: unknown;
    label: string;
    /** Left out where the label says it all. */
    help?: string;
    icon: IconName;
  }
  interface Setting {
    id: string;
    title: string;
    help?: string;
    icon: IconName;
    choices: Choice[];
    current: unknown;
    pick: (value: never) => void;
    /** Drawn indented, as a follow-up to the setting above it. */
    nested?: boolean;
  }
  interface Section {
    title: string;
    settings: Setting[];
  }

  const set =
    <K extends keyof QuizSettings>(key: K) =>
    (value: QuizSettings[K]) =>
      onChange({ [key]: value } as Partial<QuizSettings>);

  const sections = $derived.by((): Section[] => {
    const answering: Setting[] = [];
    if (mapSettings) {
      answering.push({
        id: 'question',
        title: 'Question',
        help: 'How you answer each question.',
        icon: 'question',
        current: mapSettings.questionType,
        pick: set('questionType'),
        choices: [
          { value: 'click', label: 'Click', help: 'Find the named country on the map', icon: 'pointer' },
          { value: 'type', label: 'Type', help: 'Type the name of the highlighted country', icon: 'keyboard' },
        ],
      });
    }
    // The flag quiz is always typed, so its spelling choice stands on its own.
    if (!mapSettings || mapSettings.questionType === 'type') {
      answering.push({
        id: 'typing',
        title: mapSettings ? 'Typing' : 'Spelling',
        help: 'How exact your spelling has to be.',
        icon: 'typing',
        nested: !!mapSettings,
        current: settings.typing,
        pick: set('typing'),
        choices: [
          { value: 'Strict', label: 'Strict', help: "The exact name; capitals and accents don't matter", icon: 'exact' },
          { value: 'Forgiving', label: 'Forgiving', help: 'Small typos and common short names are fine', icon: 'loose' },
        ],
      });
    }
    if (mapSettings) {
      answering.push({
        id: 'answered',
        title: 'Answered',
        help: "What happens to countries you've answered.",
        icon: 'answered',
        current: mapSettings.answered,
        pick: set('answered'),
        choices: [
          { value: 'keep', label: 'Keep', help: 'They stay colored until the round ends', icon: 'keep' },
          { value: 'fade', label: 'Fade', help: 'Their color clears after a moment', icon: 'fade' },
        ],
      });
    }
    answering.push(
      {
        id: 'attempts',
        title: 'Attempts',
        help: 'Tries per question before the answer is shown.',
        icon: 'attempts',
        current: settings.attempts,
        pick: set('attempts'),
        choices: [
          { value: 1, label: '1 try', help: 'Then the answer is shown', icon: 'one' },
          { value: 2, label: '2 tries', help: 'Another go after a wrong answer', icon: 'two' },
          { value: 3, label: '3 tries', help: 'Up to three goes', icon: 'three' },
        ],
      },
      {
        id: 'timer',
        title: 'Timer',
        help: 'Challenge yourself by timing your runs.',
        icon: 'timer',
        current: settings.timer,
        pick: set('timer'),
        choices: [
          { value: 'off', label: 'Off', help: 'Play at your own pace', icon: 'noClock' },
          { value: 'round', label: 'On', help: 'A stopwatch, with your best time to beat', icon: 'stopwatch' },
        ],
      },
    );
    answering.push({
      id: 'miss',
      title: 'After a miss',
      help: 'What happens to countries you get wrong.',
      icon: 'miss',
      current: settings.afterMiss,
      pick: set('afterMiss'),
      choices: [
        { value: 'move', label: 'Move on', help: 'Go straight to the next country', icon: 'next' },
        { value: 'reask', label: 'Re-ask', help: 'Missed countries come back at the end as practice', icon: 'again' },
      ],
    });

    // Phones only have the globe, which has no island panels, so there is nothing to choose there.
    const mapSection: Section[] = globeOnly || !mapSettings
      ? []
      : [
          {
            title: 'Map',
            settings: [
              {
                id: 'view',
                title: 'View',
                icon: 'view',
                current: mapSettings.view,
                pick: set('view'),
                choices: [
                  { value: 'map', label: 'Map', icon: 'flatMap' },
                  { value: 'globe', label: 'Globe', icon: 'globe' },
                ],
              },
              {
                id: 'islands',
                title: 'Island panels',
                help: 'Close-ups of the tiny Caribbean and Pacific countries.',
                icon: 'islands',
                current: panelsShown,
                // Hiding closes both panels; their Show buttons stay, to reopen either one.
                pick: (shown: boolean) => onChange({ panelsOpen: [shown, shown] }),
                choices: [
                  { value: true, label: 'Show', help: 'Close-ups open in the corners', icon: 'panelOn' },
                  { value: false, label: 'Hide', help: 'Closed, with a Show button on each', icon: 'panelOff' },
                ],
              },
            ],
          },
        ];

    return [
      {
        title: 'Countries',
        settings: [],
      },
      { title: 'Answering', settings: answering },
      ...mapSection,
      {
        title: 'Look & sound',
        settings: [
          {
            id: 'theme',
            title: 'Theme',
            icon: 'theme',
            current: theme,
            pick: onTheme,
            choices: [
              { value: 'light', label: 'Light', icon: 'sun' },
              { value: 'dark', label: 'Dark', icon: 'moon' },
            ],
          },
          {
            id: 'sound',
            title: 'Sound',
            icon: 'sound',
            current: settings.sound,
            pick: set('sound'),
            choices: [
              { value: true, label: 'On', icon: 'soundOn' },
              { value: false, label: 'Off', icon: 'soundOff' },
            ],
          },
        ],
      },
    ];
  });

  /* ---------- regions ---------- */

  const regions = $derived(settings.regions);
  const askedCount = $derived(COUNTRIES.filter((c) => inCountryList(c, regions, settings.level)).length);

  /** Ticking any region switches off a best-known list; the two never combine. */
  function pickRegions(next: RegionChip[]): void {
    onChange({ regions: next, level: 'All' });
  }

  /** Ticking a best-known list switches off every region; unticking it leaves nothing picked. */
  function pickTop(level: Exclude<Level, 'All'>): void {
    onChange({ level: settings.level === level ? 'All' : level, regions: [] });
  }

  const TOTAL = COUNTRIES.filter((c) => c.playable).length;

  /** The All box: ticked when every continent is, half-ticked when some are. */
  const allTick = $derived.by((): 'all' | 'some' | 'none' => {
    const ticks = CONTINENTS.map((c) => continentTick(regions, c));
    if (ticks.every((t) => t === 'all')) return 'all';
    return ticks.some((t) => t !== 'none') ? 'some' : 'none';
  });

  /** Continents whose smaller regions are shown. */
  let expandedSet = $state<Set<Continent>>(new Set());

  function flip(continent: Continent): void {
    const next = new Set(expandedSet);
    if (next.has(continent)) next.delete(continent);
    else next.add(continent);
    expandedSet = next;
  }

  function pickContinent(continent: Continent): void {
    const before = continentTick(regions, continent);
    pickRegions(toggleContinent(regions, continent));
    // Ticking a continent opens it, so its smaller regions can be narrowed down.
    const hasParts = REGION_TREE.find((n) => n.continent === continent)!.parts.length > 0;
    if (before !== 'all' && hasParts && !expandedSet.has(continent)) flip(continent);
  }

  /** "France, Germany, Italy and 29 more", for the Rest of … groups. */
  function preview(part: RegionChip): string {
    const names = regionCountries(part);
    return names.length <= 4 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`;
  }

  /** Sets a checkbox's half-ticked state, which has no HTML attribute. */
  function indeterminate(node: HTMLInputElement, value: boolean) {
    node.indeterminate = value;
    return { update: (v: boolean) => (node.indeterminate = v) };
  }
</script>

{#snippet checkbox(checked: boolean, partial: boolean, toggle: () => void)}
  <input
    type="checkbox"
    {checked}
    use:indeterminate={partial}
    onchange={(e) => {
      // Put the box back as it was and let the saved selection redraw it, so it can never show a tick the selection doesn't have.
      e.currentTarget.checked = checked;
      e.currentTarget.indeterminate = partial;
      toggle();
    }}
  />
  <span class="box" aria-hidden="true"></span>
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
      <div class="head-actions">
        <button class="btn quiet" title={mapSettings ? 'All countries, click, one try, no timer' : 'All countries, forgiving spelling, one try, no timer'} onclick={onReset}>
          <Icon name="again" size={14} />
          <span>Reset<span class="long">{' '}to defaults</span></span>
        </button>
        <button class="btn" onclick={() => dialog.close()}>Done</button>
      </div>
    </header>
    <div class="body">
      {#each sections as section, i (section.title)}
        <section>
          <h3>{section.title}</h3>

          {#if i === 0}
            <div class="setting">
              <div class="title-row">
                <span class="badge"><Icon name="regions" /></span>
                <div class="grow">
                  <div class="title">
                    Country list
                    <span class="count">{askedCount} {askedCount === 1 ? 'country' : 'countries'}</span>
                  </div>
                  <p class="help">Pick the best-known countries, or choose regions.</p>
                </div>
                <button class="link" onclick={() => onChange({ regions: [], level: 'All' })}>Clear</button>
              </div>
              <ul class="tree">
                <li class="group-label">Best known</li>
                {#each ['Top50', 'Top100'] as const as level (level)}
                  <li class="node" class:on={settings.level === level}>
                    <div class="line">
                      <label class="check">
                        {@render checkbox(settings.level === level, false, () => pickTop(level))}
                        <span class="name">Top {LEVEL_SIZE[level]}</span>
                      </label>
                      <span class="num">{LEVEL_SIZE[level]}</span>
                      <span></span>
                    </div>
                  </li>
                {/each}
                <li class="group-label">Regions</li>
                <li class="node all-node" class:on={allTick !== 'none'}>
                  <div class="line">
                    <label class="check">
                      {@render checkbox(allTick === 'all', allTick === 'some', () =>
                        pickRegions(allTick === 'all' ? [] : [...CONTINENTS]),
                      )}
                      <span class="name">All</span>
                    </label>
                    <span class="num">{TOTAL}</span>
                    <span></span>
                  </div>
                </li>
                {#each REGION_TREE as node (node.continent)}
                  {@const tick = continentTick(regions, node.continent)}
                  {@const expanded = expandedSet.has(node.continent)}
                  <li class="node" class:on={tick !== 'none'}>
                    <div class="line">
                      <label class="check">
                        {@render checkbox(tick === 'all', tick === 'some', () => pickContinent(node.continent))}
                        <span class="name">{node.continent}</span>
                      </label>
                      <span class="num">{regionSize(node.continent)}</span>
                      {#if node.parts.length}
                        <button
                          class="expand"
                          aria-expanded={expanded}
                          aria-label="{expanded ? 'Hide' : 'Show'} the regions of {node.continent}"
                          onclick={() => flip(node.continent)}
                        >
                          <span class="parts-note">{node.parts.length} regions</span>
                          <span class="chev" class:down={expanded}><Icon name="chevron" size={14} /></span>
                        </button>
                      {:else}
                        <span></span>
                      {/if}
                    </div>
                    {#if expanded}
                      <ul class="parts">
                        {#each node.parts as part (part)}
                          <li class="line part">
                            <label class="check" title={regionCountries(part).join(', ')}>
                              {@render checkbox(partTicked(regions, part), false, () => pickRegions(togglePart(regions, part)))}
                              <span class="name">
                                {part}
                                {#if part.startsWith('Rest of')}<span class="rest">{preview(part)}</span>{/if}
                              </span>
                            </label>
                            <span class="num">{regionSize(part)}</span>
                          </li>
                        {/each}
                      </ul>
                    {/if}
                  </li>
                {/each}
              </ul>
            </div>
          {/if}

          {#each section.settings as s (s.id)}
            <div class="setting" class:nested={s.nested}>
              <div class="title-row">
                <span class="badge"><Icon name={s.icon} /></span>
                <div>
                  <div class="title" id="opt-{s.id}">{s.title}</div>
                  {#if s.help}<p class="help">{s.help}</p>{/if}
                </div>
              </div>
              <div class="tiles" style:--n={s.choices.length} role="radiogroup" aria-labelledby="opt-{s.id}">
                {#each s.choices as c (c.label)}
                  <button
                    class="tile"
                    class:compact={!c.help}
                    role="radio"
                    aria-checked={s.current === c.value}
                    onclick={() => s.pick(c.value as never)}
                  >
                    <Icon name={c.icon} size={20} />
                    <span class="tile-text">
                      <span class="tile-label">{c.label}</span>
                      {#if c.help}<span class="tile-help">{c.help}</span>{/if}
                    </span>
                  </button>
                {/each}
              </div>
            </div>
          {/each}
        </section>
      {/each}
    </div>
  </div>
</dialog>

<style>
  dialog {
    padding: 0;
    border: 1px solid var(--ink);
    background: var(--surface);
    color: var(--ink);
    width: min(580px, calc(100vw - 24px));
    max-width: none;
    max-height: calc(100dvh - 32px);
    box-shadow: 0 18px 50px rgba(8, 12, 24, 0.25);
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
    padding: 14px 20px;
    border-bottom: 1px solid var(--divider);
  }
  h2 {
    margin: 0;
    font: 500 24px var(--serif);
  }
  .head-actions {
    display: flex;
    gap: 8px;
  }
  /* Secondary to Done: no border until hovered. */
  .btn.quiet {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border-color: transparent;
    color: var(--dim);
  }
  .btn.quiet {
    white-space: nowrap;
  }
  .btn.quiet:hover {
    border-color: var(--border);
    color: var(--ink);
  }
  .body {
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 4px 20px 20px;
  }
  h3 {
    margin: 20px 0 14px;
    padding-bottom: 6px;
    border-bottom: 1px solid var(--divider);
    font: 500 17px var(--serif);
  }

  /* ---------- one setting ---------- */
  .setting {
    margin-bottom: 22px;
  }
  /* A follow-up setting (Typing, Seconds) hangs off the one above it. */
  .nested {
    margin-top: -10px;
    padding-left: 14px;
    border-left: 2px solid var(--sky);
  }
  .title-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 10px;
  }
  .grow {
    flex: 1;
  }
  .badge {
    flex: none;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 1px solid var(--divider);
    color: var(--sky);
  }
  .title {
    font: 500 11px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .count {
    margin-left: 6px;
    color: var(--sky);
    letter-spacing: 0.04em;
  }
  .help {
    margin: 2px 0 0;
    color: var(--dim);
    font-size: 13px;
  }

  /* ---------- tiles ---------- */
  .tiles {
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    gap: 8px;
  }
  .tile {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    padding: 10px 12px 11px;
    text-align: left;
    background: var(--surface);
    color: var(--dim);
    border: 1px solid var(--divider);
    cursor: pointer;
    font: inherit;
  }
  .tile:hover {
    border-color: var(--border);
  }
  .tile[aria-checked='true'] {
    color: var(--sky);
    border-color: var(--sky);
    box-shadow: inset 0 0 0 1px var(--sky);
    background: color-mix(in srgb, var(--sky) 6%, var(--surface));
  }
  /* A tick in the corner, so the choice never relies on color alone. */
  .tile[aria-checked='true']::after {
    content: '';
    position: absolute;
    top: 9px;
    right: 9px;
    width: 12px;
    height: 12px;
    background: var(--sky)
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M3 6.2l2 2 4-4.4' fill='none' stroke='white' stroke-width='1.6'/%3E%3C/svg%3E");
  }
  /* A choice with no explanation: icon and label side by side. */
  .tile.compact {
    flex-direction: row;
    align-items: center;
    gap: 10px;
  }
  .tile-text {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .tile-label {
    font: 500 12px var(--mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ink);
  }
  .tile[aria-checked='true'] .tile-label {
    color: var(--sky);
  }
  .tile-help {
    font-size: 12px;
    line-height: 1.35;
    color: var(--dim);
  }

  /* ---------- region tree ---------- */
  .link {
    flex: none;
    align-self: flex-start;
    padding: 2px 0 0;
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
  .tree,
  .parts {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .tree {
    border: 1px solid var(--divider);
  }
  .node + .node {
    border-top: 1px solid var(--divider);
  }
  /* "Best known" and "Regions": small headings inside the list. */
  .group-label {
    padding: 10px 12px 4px;
    font: 400 9px var(--mono);
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--border);
  }
  .node + .group-label {
    border-top: 1px solid var(--border);
  }
  .group-label + .node {
    border-top: 1px solid var(--divider);
  }
  /* The All box sits above the continents, set off by a heavier rule. */
  .all-node {
    border-bottom: 1px solid var(--border);
  }
  .all-node .name {
    font-weight: 500;
  }
  .node.on > .line {
    background: color-mix(in srgb, var(--sky) 5%, var(--surface));
  }
  .line {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-items: center;
    gap: 12px;
    min-height: 40px;
    padding: 0 6px 0 12px;
  }
  .parts {
    padding: 2px 0 6px;
    border-top: 1px dashed var(--divider);
  }
  .part {
    grid-template-columns: 1fr auto;
    min-height: 32px;
    padding-left: 38px;
    padding-right: 14px;
  }
  .check {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 0;
    cursor: pointer;
    min-width: 0;
  }
  .name {
    font-size: 13.5px;
    color: var(--ink);
  }
  .part .name {
    font-size: 13px;
  }
  .rest {
    display: block;
    font-size: 11.5px;
    color: var(--dim);
  }
  .num {
    font: 400 11px var(--mono);
    color: var(--border);
  }
  .expand {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px;
    border: 0;
    background: none;
    color: var(--dim);
    cursor: pointer;
    font: 400 10px var(--mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .expand:hover {
    color: var(--sky);
  }
  .chev {
    transition: transform 0.15s;
  }
  .chev.down {
    transform: rotate(90deg);
  }

  /* The real checkbox sits under the drawn box, for keyboards and screen readers. */
  .check input {
    position: absolute;
    left: 0;
    width: 16px;
    height: 16px;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .box {
    flex: none;
    display: grid;
    place-items: center;
    width: 16px;
    height: 16px;
    border: 1px solid var(--ink);
    background: var(--surface);
  }
  .check input:checked + .box,
  .check input:indeterminate + .box {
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
  /* Partly ticked: a dash. */
  .check input:indeterminate + .box::after {
    content: '';
    width: 8px;
    height: 2px;
    margin-top: 0;
    border: 0;
    transform: none;
    background: var(--surface);
  }
  .check input:focus-visible + .box {
    outline: 2px solid var(--sky);
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: reduce) {
    .chev {
      transition: none;
    }
  }

  @media (max-width: 520px) {
    .tiles {
      grid-template-columns: 1fr;
      gap: 6px;
    }
    .tile {
      flex-direction: row;
      align-items: center;
      gap: 12px;
      padding: 9px 12px;
    }
    .parts-note,
    .long {
      display: none;
    }
  }
</style>
