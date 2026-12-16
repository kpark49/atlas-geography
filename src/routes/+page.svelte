<script lang="ts">
  import { onMount } from 'svelte';
  import homeMap from '#data/generated/home-map.json';
  import ThemeToggle from '#lib/ui/ThemeToggle.svelte';
  import PageHead from '#lib/ui/PageHead.svelte';
  import { QUIZ_GROUPS, flagQuizPath, mapQuizPath, quizBySlug } from '#lib/mapQuizzes.ts';
  import { store } from '#lib/state/storage.ts';
  import { flagQuizStatsSchema, quizStatsSchema, type QuizStats } from '#lib/state/settings.ts';
  import { learnProgressSchema } from '#lib/learning/progress.ts';
  import { COURSE_COUNTRIES, REGION_BY_ID, isStarted, levelCounts } from '#lib/learning/course.ts';
  import { REGIONS } from '#lib/learning/regions.ts';
  import japan from '#data/flags/JPN.svg?url';
  import brazil from '#data/flags/BRA.svg?url';
  import canada from '#data/flags/CAN.svg?url';
  import kenya from '#data/flags/KEN.svg?url';
  import sweden from '#data/flags/SWE.svg?url';
  import india from '#data/flags/IND.svg?url';

  /** The Flag quiz card's picture: six well-known flags, one marked as the one being asked. */
  const CARD_FLAGS = [japan, brazil, canada, kenya, sweden, india];
  const QUIZ_MARKS = new Map(homeMap.quizMarks.map((m) => [m.id, m.mark]));
  const WORLD_SIZE = COURSE_COUNTRIES.length;

  /** The index under the cards: each part of the world, with the smaller regions inside it. */
  const GROUPS = QUIZ_GROUPS.map((g) => ({ quiz: quizBySlug(g.slug), within: g.within.map(quizBySlug) }));

  // What this browser has saved, read after load so the prerendered page stays the same for everyone.
  let learning = $state<{ region: string; solid: number; size: number; total: number } | null>(null);
  let mapStats = $state<QuizStats | null>(null);
  let flagStats = $state<QuizStats | null>(null);

  onMount(() => {
    void Promise.all([store.load(learnProgressSchema), store.load(quizStatsSchema), store.load(flagQuizStatsSchema)]).then(
      ([progress, map, flags]) => {
        const region = REGION_BY_ID.get(progress.current ?? '') ?? REGIONS.find((r) => isStarted(progress, r));
        if (region && isStarted(progress, region)) {
          learning = {
            region: region.name,
            solid: levelCounts(progress, region.countries)[3],
            size: region.countries.length,
            total: levelCounts(progress, COURSE_COUNTRIES)[3],
          };
        }
        if (map.roundsCompleted > 0) mapStats = map;
        if (flags.roundsCompleted > 0) flagStats = flags;
      },
    );
  });

  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const statsLine = (s: QuizStats) =>
    `${plural(s.roundsCompleted, 'round')} played` + (s.bestStreak > 0 ? ` · best streak ${s.bestStreak}` : '');
</script>

<PageHead
  title="Atlas – Free Geography Quiz & Learning Game"
  description="Learn and test world geography with a customizable world map quiz. Free, fast, no account needed."
  path="/"
  schema={{ '@type': 'WebSite', name: 'Atlas', description: 'Learn the map. Master the map. A free world map quiz and guided learning mode.' }}
/>

<header>
  <div class="wrap">
    <a class="logo" href="/">Atlas</a>
    <ThemeToggle />
  </div>
</header>

<main class="wrap">
  <div class="intro">
    <h1>Learn the world map</h1>
    <p class="lede">
      Free, with no account. Learn every country with short lessons that adapt to what you miss, then test yourself on a
      flat map or a globe.
    </p>
  </div>

  <div class="cards">
    <a class="card learn" href="/learn" aria-labelledby="learn-title learn-go" aria-describedby="learn-desc learn-progress">
      <span class="thumb" aria-hidden="true">
        <svg viewBox="0 0 {homeMap.width} {homeMap.height}">
          {#each homeMap.learn.countries as country (country.id)}
            <path d={country.d} class={country.role} />
          {/each}
          <text class="ask" x={homeMap.learn.mark[0]} y={homeMap.learn.mark[1]} dy=".35em">?</text>
        </svg>
      </span>
      <div class="body">
        <h2 id="learn-title">Learn</h2>
        <p id="learn-desc">
          {#if !learning}New to the map? Start here.{/if}
          A quick check finds what you already know, then short lessons teach the rest one region at a time, and bring
          back the countries you miss until they stick.
        </p>
        {#if learning}
          <p class="progress" id="learn-progress">
            <span>{learning.region}: {learning.solid} of {learning.size} solid</span>
            <span>{learning.total} of {WORLD_SIZE} worldwide</span>
          </p>
        {/if}
        <span class="go primary" id="learn-go">{learning ? 'Continue learning' : 'Start learning'}</span>
      </div>
    </a>

    <a class="card" href="/world-map-quiz" aria-labelledby="map-title map-go" aria-describedby="map-desc map-progress">
      <span class="thumb" aria-hidden="true">
        <svg viewBox="0 0 {homeMap.width} {homeMap.height}">
          {#each homeMap.countries as country (country.id)}
            <path d={country.d} class={QUIZ_MARKS.get(country.id)} />
          {/each}
          {#each homeMap.quizMarks as m (m.id)}
            <g class="mark {m.mark}" transform="translate({m.x} {m.y})">
              <circle r="9" />
              {#if m.mark === 'ok'}
                <path d="M-4 0.5 L-1.2 3.3 L4.2 -2.8" />
              {:else}
                <path d="M-3.4 -3.4 L3.4 3.4 M3.4 -3.4 L-3.4 3.4" />
              {/if}
            </g>
          {/each}
        </svg>
      </span>
      <div class="body">
        <h2 id="map-title">Map quiz</h2>
        <p id="map-desc">Find every country in any region, on a flat map or a globe. Set the rules, race the clock.</p>
        {#if mapStats}<p class="progress" id="map-progress">{statsLine(mapStats)}</p>{/if}
        <span class="go" id="map-go">Play map quiz</span>
      </div>
    </a>

    <a class="card" href="/flag-quiz" aria-labelledby="flag-title flag-go" aria-describedby="flag-desc flag-progress">
      <span class="thumb flag-grid" aria-hidden="true">
        {#each CARD_FLAGS as src, i (src)}
          <span class="cell" class:asked={i === 3}>
            <img {src} alt="" loading="lazy" />
            {#if i === 3}<b class="ask-mark">?</b>{/if}
          </span>
        {/each}
      </span>
      <div class="body">
        <h2 id="flag-title">Flag quiz</h2>
        <p id="flag-desc">See a flag, name the country. Every country, or just one region.</p>
        {#if flagStats}<p class="progress" id="flag-progress">{statsLine(flagStats)}</p>{/if}
        <span class="go" id="flag-go">Play flag quiz</span>
      </div>
    </a>
  </div>

  <section class="index" aria-labelledby="index-title">
    <h2 id="index-title">Quiz by region</h2>
    <p class="index-note">Every part of the world has its own map quiz and flag quiz.</p>

    {#snippet quizLinks(name: string, map: string, flags: string)}
      <span class="links">
        <a href={map} aria-label="{name} map quiz">Map</a>
        <a href={flags} aria-label="{name} flag quiz">Flags</a>
      </span>
    {/snippet}

    <ul class="groups">
      <li class="group">
        <div class="head">
          <h3>The world</h3>
          <span class="count">{WORLD_SIZE} countries</span>
          {@render quizLinks('World', '/world-map-quiz', '/flag-quiz')}
        </div>
      </li>
      {#each GROUPS as group (group.quiz.slug)}
        <li class="group">
          <div class="head">
            <h3>{group.quiz.name}</h3>
            <span class="count">{group.quiz.size} countries</span>
            {@render quizLinks(group.quiz.name, mapQuizPath(group.quiz), flagQuizPath(group.quiz))}
          </div>
          <ul class="within">
            {#each group.within as quiz (quiz.slug)}
              <li>
                <span class="name">{quiz.name}</span>
                <span class="count">{quiz.size}</span>
                {@render quizLinks(quiz.name, mapQuizPath(quiz), flagQuizPath(quiz))}
              </li>
            {/each}
          </ul>
        </li>
      {/each}
    </ul>
  </section>
</main>

<footer>
  <div class="wrap">
    <p class="sign">
      <span class="brand">Atlas</span>
      <span>Learn the map. Master the map.</span>
    </p>
    <p>Free, with no account. Your progress is saved in this browser, on this device.</p>
    <p>Flags from flag-icons (MIT). Map data from Natural Earth, via world-atlas.</p>
  </div>
</footer>

<style>
  /* A hairline-ruled sheet like an atlas plate: the maps are the bold elements, everything else stays quiet. */
  .wrap {
    max-width: 1200px;
    margin: 0 auto;
    padding: 0 20px;
  }
  header .wrap {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    padding-top: 16px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--divider);
  }
  .logo {
    font: 500 28px/1 var(--serif);
    letter-spacing: -0.01em;
    color: inherit;
    text-decoration: none;
  }
  main.wrap {
    padding-top: 48px;
    padding-bottom: 72px;
  }
  h1,
  h2,
  h3 {
    font-family: var(--serif);
    font-weight: 500;
    margin: 0;
  }
  p {
    margin: 0;
    text-wrap: pretty;
  }

  /* Intro */
  .intro {
    margin-bottom: 36px;
  }
  h1 {
    font-size: clamp(34px, 4.6vw, 52px);
    line-height: 1.05;
    letter-spacing: -0.02em;
    text-wrap: balance;
  }
  .lede {
    margin-top: 14px;
    max-width: 58ch;
    font: 400 clamp(17px, 1.6vw, 20px)/1.5 var(--serif);
    color: var(--dim);
  }

  /* Cards: Learn across the top as the place to start, the two quizzes side by side under it. */
  .cards {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px;
  }
  .card {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--ink);
    background: var(--surface);
    color: inherit;
    text-decoration: none;
    transition: box-shadow 0.15s;
  }
  .card:hover {
    box-shadow: 0 0 0 1px var(--ink);
  }
  .card.learn {
    grid-column: 1 / -1;
    flex-direction: row;
  }
  .learn .thumb {
    flex: 0 0 56%;
    border-right: 1px solid var(--divider);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    flex: 1;
    padding: 22px 24px 24px;
    border-top: 1px solid var(--divider);
  }
  .learn .body {
    border-top: 0;
    justify-content: center;
    gap: 16px;
    padding: 32px 36px;
  }
  .card h2 {
    font-size: 28px;
    line-height: 1.1;
  }
  .learn h2 {
    font-size: 38px;
    letter-spacing: -0.01em;
  }
  .body p {
    color: var(--dim);
    font-size: 16px;
    line-height: 1.6;
    max-width: 52ch;
  }
  .body .progress {
    font: 500 13px/1.5 var(--mono);
    font-variant-numeric: tabular-nums;
    color: var(--ink);
  }
  .learn .progress {
    display: flex;
    flex-wrap: wrap;
    column-gap: 20px;
  }
  .progress span {
    white-space: nowrap;
  }

  /* The action, always visible: square, mono, filled for Learn, outlined for the quizzes. */
  .go {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    margin-top: auto;
    padding: 0 18px;
    font: 500 12px/1 var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    border: 1px solid var(--ink);
    transition:
      background 0.15s,
      color 0.15s;
  }
  .go::after {
    content: '\2192';
    font-size: 15px;
    letter-spacing: 0;
    transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .go.primary,
  .card:hover .go {
    background: var(--ink);
    color: var(--bg);
  }
  .card:hover .go::after,
  .card:focus-visible .go::after {
    transform: translateX(4px);
  }
  .learn .go {
    margin-top: 4px;
  }

  /* The pictures */
  .thumb {
    position: relative;
    display: block;
    aspect-ratio: 560 / 330;
    overflow: hidden;
    background: var(--ocean);
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .thumb path {
    fill: var(--land);
    stroke: var(--coast);
    stroke-width: 0.6;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
  .thumb path.ok {
    fill: var(--ok-fill);
  }
  .thumb path.no {
    fill: var(--no-fill);
  }
  .thumb path.out {
    fill: var(--off);
    stroke: var(--divider);
  }
  .thumb path.pick {
    fill: var(--pick);
  }
  .ask {
    font: 500 44px var(--sans);
    fill: var(--ink);
    text-anchor: middle;
    paint-order: stroke;
    stroke: var(--land);
    stroke-width: 4px;
    stroke-linejoin: round;
  }
  /* ✓ and ✗ on the quiz picture, so right and wrong never rest on color alone. */
  .mark circle {
    fill: var(--surface);
    stroke: var(--ink);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  .thumb .mark path {
    fill: none;
    stroke: var(--ink);
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
    vector-effect: none;
  }

  /* The Flag quiz card's picture: a 3 × 2 grid of flags on the ocean grey. */
  .flag-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(2, 1fr);
    gap: 10%;
    padding: 8% 10%;
  }
  .cell {
    position: relative;
    display: block;
    outline: 1px solid var(--border);
  }
  .cell img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .cell.asked {
    outline: 2px solid var(--sky);
  }
  .ask-mark {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font: 500 28px var(--sans);
    color: var(--ink);
    background: color-mix(in srgb, var(--surface) 70%, transparent);
  }

  /* The index: an atlas gazetteer, one ruled row per part of the world. */
  .index {
    margin-top: 72px;
  }
  .index > h2 {
    font-size: 30px;
    line-height: 1.1;
  }
  .index-note {
    margin-top: 8px;
    color: var(--dim);
    font-size: 16px;
  }
  .groups,
  .within {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .groups {
    margin-top: 24px;
  }
  .group {
    display: grid;
    grid-template-columns: 280px minmax(0, 1fr);
    gap: 12px 32px;
    padding: 20px 0;
    border-top: 1px solid var(--divider);
  }
  .head {
    display: grid;
    grid-template-columns: 1fr auto;
    align-content: start;
    gap: 6px 16px;
  }
  .head h3 {
    font-size: 24px;
    line-height: 1.15;
  }
  .head .count {
    grid-column: 1;
  }
  .head .links {
    grid-column: 2;
    grid-row: 1 / span 2;
    align-self: start;
  }
  .within {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 4px 24px;
    align-content: start;
  }
  .within li {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: baseline;
    gap: 10px;
    padding: 6px 0;
  }
  .name {
    font: 500 17px/1.25 var(--serif);
  }
  .count {
    font: 400 12px/1.4 var(--mono);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.02em;
    color: var(--dim);
  }
  .within .links {
    grid-column: 3;
  }
  .links {
    display: inline-flex;
    gap: 4px;
  }
  .links a {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    padding: 0 8px;
    font: 500 12px/1 var(--mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ink);
    border: 1px solid var(--border);
    text-decoration: none;
    transition:
      border-color 0.15s,
      background 0.15s,
      color 0.15s;
  }
  .links a:hover {
    border-color: var(--ink);
    background: var(--ink);
    color: var(--bg);
  }

  /* Footer */
  footer .wrap {
    display: grid;
    grid-template-columns: 1.2fr 1fr 1fr;
    gap: 16px 32px;
    padding-top: 28px;
    padding-bottom: 40px;
    border-top: 1px solid var(--divider);
    color: var(--dim);
    font-size: 13px;
    line-height: 1.6;
  }
  .sign {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .brand {
    font: 500 22px/1.1 var(--serif);
    color: var(--ink);
  }
  .sign span:not(.brand) {
    font-family: var(--serif);
    font-size: 16px;
  }

  @media (max-width: 900px) {
    .card.learn {
      flex-direction: column;
    }
    .learn .thumb {
      flex: none;
      border-right: 0;
    }
    .learn .body {
      border-top: 1px solid var(--divider);
      padding: 22px 24px 24px;
    }
    .learn h2 {
      font-size: 32px;
    }
    .group {
      grid-template-columns: minmax(0, 1fr);
    }
    footer .wrap {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (max-width: 640px) {
    main.wrap {
      padding-top: 32px;
    }
    .cards {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  /* Fingers need bigger targets than a mouse pointer. */
  @media (pointer: coarse) {
    .links a {
      min-height: 44px;
      padding: 0 12px;
    }
    .within li {
      padding: 2px 0;
    }
  }
</style>
