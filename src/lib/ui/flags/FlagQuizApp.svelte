<script lang="ts">
  /**
   * The flag quiz: a flag is shown and the player types the country. It runs
   * on the same round rules as the map quiz (tries, re-asking misses, streaks,
   * the stopwatch) and the same typed-name matching, with its own settings.
   */
  import { onMount, tick } from 'svelte';
  import { COUNTRIES } from '#lib/countries.ts';
  import { loadFlag } from '#lib/flags.ts';
  import { playCorrect, playWrong } from '#lib/audio/tones.ts';
  import { speakName, stopName } from '#lib/audio/names.ts';
  import { NameMatcher } from '#lib/games/names.ts';
  import { LEVEL_SIZE } from '#lib/games/fame.ts';
  import { CONTINENTS, type RegionChip } from '#lib/games/regions.ts';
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
  import {
    appSettingsSchema,
    flagBestTimeKey,
    flagQuizSettingsSchema,
    flagQuizStatsSchema,
    type FlagQuizSettings,
    type QuizStats,
    type ThemeChoice,
  } from '#lib/state/settings.ts';
  import { store } from '#lib/state/storage.ts';
  import { applyTheme, watchDeviceTheme } from '#lib/state/theme.ts';
  import type { ThemeName } from '#lib/map/palette.ts';
  import OptionsCard from '../quiz/OptionsCard.svelte';
  import SettingsDialog from '../quiz/SettingsDialog.svelte';
  import ResultsPanel, { type RoundResults } from '../quiz/ResultsPanel.svelte';

  /** How long the answer stays up before the next flag (ms): brief when right, longer after a miss, to take it in. */
  const AFTER_CORRECT = 700;
  const AFTER_MISS = 1800;
  const RESULTS_DELAY = 700;
  /** How long the text box flashes red after a wrong answer (ms). */
  const FLASH_MS = 450;
  const TICKER_LINES = 6;

  const COUNTRY_LIST: QuizCountry[] = COUNTRIES.map((c) => ({
    index: c.index,
    id: c.id,
    name: c.name,
    continent: c.continent,
    playable: c.playable,
    area: 0,
  }));
  const matcher = new NameMatcher(COUNTRIES.filter((c) => c.playable));

  interface Props {
    /** A region's own flag quiz page: rounds ask only these regions. */
    regions?: RegionChip[];
  }
  let { regions }: Props = $props();

  let settings = $state<FlagQuizSettings>(flagQuizSettingsSchema.defaults());
  /**
   * On a region's page, the regions and level saved for the main flag quiz,
   * kept as they were: that page's own choice of regions is never saved.
   */
  let savedScope: Pick<FlagQuizSettings, 'regions' | 'level'> | null = null;
  let stats = $state<QuizStats>(flagQuizStatsSchema.defaults());
  let themeChoice = $state<ThemeChoice>('auto');
  let theme = $state<ThemeName>('light');
  let ready = $state(false);
  let round = $state.raw<RoundState | null>(null);
  /** The flag on screen: the current question's, which stays up while its answer shows. */
  let flag = $state<{ id: string; url: string | null } | null>(null);
  /** What the last answer did, shown under the flag until the next question. */
  let feedback = $state<{ kind: 'correct' | 'retry' | 'miss'; text: string } | null>(null);
  let typed = $state('');
  let flashing = $state(false);
  /** With the timer on, a new round waits for Begin. */
  let waiting = $state(false);
  let results = $state<RoundResults | null>(null);
  let resultsShown = $state(false);
  let retrying = false;
  let roundStartedAt = $state(0);
  let roundTime = $state<number | null>(null);
  let now = $state(0);
  let pausedAt: number | null = null;
  let feedbackTimer: ReturnType<typeof setTimeout> | null = null;
  let resultsTimer: ReturnType<typeof setTimeout> | null = null;
  let flashTimer: ReturnType<typeof setTimeout> | null = null;
  let clock: ReturnType<typeof setInterval> | null = null;

  let answerBox: HTMLInputElement | undefined = $state();
  let settingsDialog: SettingsDialog;
  let resultsPanel: ResultsPanel;

  const noCountries = $derived(countryListEmpty(settings.regions, settings.level));
  const asking = $derived(round !== null && !isComplete(round) && !waiting);
  const triesLeft = $derived(round ? settings.attempts - round.wrongTries : 0);
  const bestTime = $derived(stats.bestTimes[flagBestTimeKey(settings)] ?? null);
  const ticker = $derived(round ? round.log.slice(0, TICKER_LINES) : []);

  function formatTime(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  /* ---------- the round ---------- */

  function rules(): RoundRules {
    return { attempts: settings.attempts, reask: settings.afterMiss === 'reask', nameOf: (c) => c.name };
  }

  function clearTimers(): void {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = null;
    if (resultsTimer) clearTimeout(resultsTimer);
    resultsTimer = null;
  }

  /** Start a new round; `only` limits it to those countries (Retry missed). */
  function restart(only: readonly QuizCountry[] | null = null): void {
    retrying = only !== null;
    resultsPanel?.close();
    // Cancels a pending "next flag", so restarting mid-pause never skips one.
    clearTimers();
    stopName();
    if (pausedAt !== null) pausedAt = performance.now();
    roundTime = null;
    feedback = null;
    flag = null;
    waiting = false;
    if (noCountries) {
      round = null;
      return;
    }
    round = startRound(only ?? buildPool(COUNTRY_LIST, settings.regions, settings.level), stats.bestStreak, rules());
    if (settings.timer === 'round') {
      waiting = true;
      return;
    }
    roundStartedAt = performance.now();
    void beginQuestion();
  }

  function begin(): void {
    if (!waiting) return;
    waiting = false;
    roundStartedAt = performance.now();
    void beginQuestion();
  }

  /** Show the current question's flag, and fetch the next one meanwhile. */
  async function beginQuestion(): Promise<void> {
    typed = '';
    feedback = null;
    now = performance.now();
    const target = round?.target;
    if (!target) return;
    const id = target.id;
    // Keep the last flag up until this one is ready, so it never flickers to a blank box.
    const url = await loadFlag(id);
    if (round?.target?.id !== id) return;
    flag = { id, url };
    const next = round.queue.at(-1);
    if (next) void loadFlag(next.country.id);
    await tick();
    answerBox?.focus();
  }

  function advance(): void {
    feedbackTimer = null;
    if (!round) return;
    round = nextQuestion(round);
    if (isComplete(round)) {
      flag = null;
      feedback = null;
      finishRound();
      return;
    }
    void beginQuestion();
  }

  function handleTyped(event: SubmitEvent): void {
    event.preventDefault();
    if (!round || round.locked || !asking) return;
    const match = matcher.match(typed, settings.typing);
    if (match.kind === 'empty') return;
    const guess: Guess = match.kind === 'country' ? { kind: 'country', country: COUNTRY_LIST[match.index] } : { kind: 'unknown', text: typed };
    show(answer(round, guess));
  }

  /** Show what an answer did: the verdict under the flag, a sound, the country's name spoken, then the next flag. */
  function show({ round: next, result }: { round: RoundState; result: AnswerResult }): void {
    if (result.kind === 'ignored') return;
    round = next;
    const name = result.target.name;
    if (result.kind === 'correct') {
      feedback = { kind: 'correct', text: `✓ ${name}` };
      if (settings.sound) playCorrect();
    } else {
      const said = result.guess.kind === 'country' ? result.guess.country.name : result.guess.text.trim();
      if (result.kind === 'retry') {
        feedback = { kind: 'retry', text: `✗ Not ${said ? `“${said}”` : 'quite'}: ${result.triesLeft} ${result.triesLeft === 1 ? 'try' : 'tries'} left` };
      } else {
        feedback = { kind: 'miss', text: `✗ “${said}”: it’s ${name}` };
      }
      flash();
      if (settings.sound) playWrong();
    }
    if (round.best > stats.bestStreak) saveStats({ ...stats, bestStreak: round.best });
    if (result.kind === 'retry') return;
    // Hearing the name with the flag helps it stick (the answer is already showing, so nothing is given away).
    if (settings.sound) void speakName(result.target.id);
    feedbackTimer = setTimeout(advance, result.kind === 'correct' ? AFTER_CORRECT : AFTER_MISS);
  }

  /** Flash the text box red and clear it. */
  function flash(): void {
    typed = '';
    flashing = true;
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (flashing = false), FLASH_MS);
  }

  function finishRound(): void {
    if (!round) return;
    const next: QuizStats = { ...stats, roundsCompleted: stats.roundsCompleted + 1 };
    const key = flagBestTimeKey(settings);
    // Only a perfect round can set a best time, so racing through with wrong answers never wins.
    const perfect = round.correct === round.answered;
    let newBestTime = false;
    if (settings.timer === 'round' && round.answered > 0) {
      roundTime = performance.now() - roundStartedAt;
      const previous = stats.bestTimes[key];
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
      missed: round.missed.map((c) => c.name),
      outcomes: round.outcomes,
      reviewAsked: round.reviewAsked,
      reviewCorrect: round.reviewCorrect,
      time: roundTime,
      bestTime: retrying ? null : (next.bestTimes[key] ?? null),
      newBestTime,
      timeCounts: perfect && !retrying,
      setLabel: retrying ? `Retry of ${round.answered} missed` : countryListLabel(),
      modeLabel: 'Flags',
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
    if (regions.length === CONTINENTS.length && CONTINENTS.every((c) => regions.includes(c))) return 'All 197 countries';
    if (regions.length <= 3) return regions.join(', ').replace(/, ([^,]*)$/, ' and $1');
    return `${regions.length} regions`;
  }

  function retryMissed(): void {
    if (!round || round.missed.length === 0) return;
    restart(round.missed);
  }

  /* ---------- settings ---------- */

  function saveStats(next: QuizStats): void {
    stats = next;
    void store.save(flagQuizStatsSchema, next);
  }

  /** Settings that apply at once; changing any other one restarts the round. */
  const LIVE_SETTINGS: readonly (keyof FlagQuizSettings)[] = ['sound'];

  function changeSettings(patch: Partial<FlagQuizSettings>): void {
    settings = { ...settings, ...patch };
    void store.save(flagQuizSettingsSchema, savedScope ? { ...settings, ...savedScope } : settings);
    if (Object.keys(patch).some((key) => !LIVE_SETTINGS.includes(key as keyof FlagQuizSettings))) restart();
  }

  /** Every setting back to its default, and the theme following the device. */
  function resetSettings(): void {
    const defaults = flagQuizSettingsSchema.defaults();
    const patch = Object.fromEntries(
      Object.entries(defaults).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(settings[key as keyof FlagQuizSettings])),
    ) as Partial<FlagQuizSettings>;
    if (Object.keys(patch).length) changeSettings(patch);
    if (themeChoice !== 'auto') setTheme('auto');
  }

  function setTheme(choice: ThemeChoice): void {
    themeChoice = choice;
    theme = applyTheme(choice);
    void store.save(appSettingsSchema, { theme: choice });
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
    if (asking) answerBox?.focus();
  }

  /* ---------- start-up ---------- */

  onMount(() => {
    theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    void (async () => {
      const [savedSettings, savedStats, app] = await Promise.all([
        store.load(flagQuizSettingsSchema),
        store.load(flagQuizStatsSchema),
        store.load(appSettingsSchema),
      ]);
      settings = savedSettings;
      if (regions) {
        savedScope = { regions: savedSettings.regions, level: savedSettings.level };
        settings = { ...savedSettings, regions: [...regions], level: 'All' };
      }
      stats = savedStats;
      themeChoice = app.theme;
      theme = applyTheme(app.theme);
      ready = true;
      restart();
    })();
    const stopWatchingTheme = watchDeviceTheme(() => {
      if (themeChoice === 'auto') setTheme('auto');
    });
    return () => {
      stopWatchingTheme();
      clearTimers();
      if (clock) clearInterval(clock);
      stopName();
    };
  });

  // The clock runs only while a timer is on and a question is being asked.
  $effect(() => {
    const running = settings.timer !== 'off' && asking;
    if (running && !clock)
      clock = setInterval(() => {
        if (pausedAt === null) now = performance.now();
      }, 100);
    if (!running && clock) {
      clearInterval(clock);
      clock = null;
    }
  });
</script>

<svelte:window
  onkeydown={(e) => {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && resultsShown) resultsPanel.close();
    if (e.key === 'Enter' && waiting && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement)) begin();
  }}
/>

<div class="flags">
  <a class="wordmark" href="/">Atlas</a>
  <ul class="ticker" aria-label="Recent answers">
    {#each ticker as entry, i (round!.log.length - i)}
      <li class:right={entry.correct} class:wrong={!entry.correct} style:opacity={(1 - i * 0.17).toFixed(2)}>{entry.text}</li>
    {/each}
  </ul>

  <main class="stage">
    <div class="prompt" aria-live="polite">
      {#if !ready}
        <small>Loading…</small>
      {:else if noCountries}
        <small>No countries selected</small>
        <strong>Pick some countries</strong>
        <small>Open Settings to choose</small>
      {:else if waiting}
        <small>Flag quiz</small>
        <strong>Ready when you are</strong>
        <small>Press Begin to start the clock</small>
      {:else if round && isComplete(round)}
        <small>Round complete</small>
        <strong>{round.correct} / {round.answered}</strong>
        {#if !resultsShown}
          <button class="results-link" onclick={() => resultsPanel.open()}>See results</button>
        {/if}
      {:else if round?.target}
        <small>
          {#if round.question?.review}<span class="tag">Review</span>{/if}
          Name the country
        </small>
        <small class="count">
          {round.number} / {round.size}
          {#if triesLeft < settings.attempts && !round.locked}· {triesLeft} {triesLeft === 1 ? 'try' : 'tries'} left{/if}
        </small>
      {/if}
    </div>

    {#if asking || (round && round.locked && !isComplete(round))}
      <figure class="flag" class:loading={!flag}>
        {#if flag?.url}
          <!-- The flag is the question, so its alt text can't name the country. -->
          <img src={flag.url} alt="The flag to name" draggable="false" />
        {:else if flag}
          <span class="missing">Flag unavailable</span>
        {/if}
      </figure>

      <form class="answer" onsubmit={handleTyped}>
        <!-- Read-only, not disabled, while an answer shows: a disabled box would drop focus and close a phone's keyboard. -->
        <input
          bind:this={answerBox}
          bind:value={typed}
          class:flash={flashing}
          readonly={round?.locked}
          aria-label="Country name"
          placeholder="Country name"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          enterkeyhint="go"
        />
      </form>
      <p class="feedback {feedback?.kind ?? ''}" role="status">{feedback?.text ?? ''}</p>
    {/if}
  </main>

  <div class="results-scrim" class:on={resultsShown} aria-hidden="true" onclick={() => resultsPanel.close()}></div>
  <OptionsCard
    score={round ? `${round.correct}/${round.answered}` : '0/0'}
    streak={round?.streak ?? 0}
    best={Math.max(stats.bestStreak, round?.best ?? 0)}
    time={settings.timer === 'round' && round ? formatTime(roundTime ?? (waiting ? 0 : Math.max(0, now - roundStartedAt))) : null}
    bestTime={settings.timer === 'round' && bestTime !== null ? formatTime(bestTime) : null}
    onSettings={openSettings}
    onRestart={() => restart()}
    ready={waiting}
    onBegin={begin}
  >
    <ResultsPanel bind:this={resultsPanel} {results} onRetryMissed={retryMissed} onShownChange={(shown) => (resultsShown = shown)} />
  </OptionsCard>
  <SettingsDialog
    bind:this={settingsDialog}
    game="flags"
    {settings}
    {theme}
    panelsShown={false}
    onChange={(patch) => changeSettings(patch as Partial<FlagQuizSettings>)}
    onTheme={setTheme}
    onClose={settingsClosed}
    onReset={resetSettings}
  />
</div>

<style>
  .flags {
    position: fixed;
    inset: 0;
    overflow: auto;
    background: var(--bg);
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
  }
  .ticker .right {
    color: var(--correct);
  }
  .ticker .wrong {
    color: var(--wrong);
  }
  .stage {
    min-height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
    padding: 72px 24px 40px;
    box-sizing: border-box;
  }
  .prompt {
    text-align: center;
    min-height: 40px;
  }
  .prompt small {
    display: block;
    font: 500 10px var(--sans);
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--dim);
  }
  .prompt .count {
    margin-top: 6px;
    font-family: var(--mono);
    letter-spacing: 0.08em;
  }
  .prompt strong {
    display: block;
    font: 500 clamp(24px, 3vw, 36px) / 1.2 var(--serif);
    color: var(--ink);
    margin: 4px 0;
  }
  .tag {
    display: inline-block;
    margin-right: 6px;
    padding: 1px 5px;
    border: 1px solid var(--sky);
    color: var(--sky);
    letter-spacing: 0.12em;
  }
  .flag {
    margin: 0;
    width: min(480px, 82vw, calc((100vh - 330px) * 4 / 3));
    min-width: 200px;
    aspect-ratio: 4 / 3;
    display: grid;
    place-items: center;
    background: var(--surface);
    /* A hairline frame, so white flags (Japan, Cyprus) keep their edge on the paper-white page. */
    outline: 1px solid var(--border);
  }
  .flag img {
    width: 100%;
    height: 100%;
    display: block;
    -webkit-user-drag: none;
    user-select: none;
  }
  .flag.loading {
    background: var(--ocean);
  }
  .missing {
    font: 11px var(--mono);
    color: var(--dim);
  }
  .answer {
    display: flex;
    gap: 8px;
    justify-content: center;
  }
  .answer input {
    width: min(280px, 60vw);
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
  .feedback {
    margin: 0;
    min-height: 1.4em;
    font: 500 15px var(--mono);
    text-align: center;
  }
  .feedback.correct {
    color: var(--correct);
  }
  .feedback.retry,
  .feedback.miss {
    color: var(--wrong);
  }
  .results-scrim {
    position: fixed;
    inset: 0;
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
    cursor: pointer;
    font: 400 11px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--sky);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  @media (max-width: 900px) {
    .ticker {
      display: none;
    }
    .stage {
      padding-bottom: 190px;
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
