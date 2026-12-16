<script lang="ts">
  import { onMount } from 'svelte';
  import homeMap from '#data/generated/home-map.json';
  import ThemeToggle from '#lib/ui/ThemeToggle.svelte';
  import PageHead from '#lib/ui/PageHead.svelte';
  import AsciiGlobe from '#lib/ui/AsciiGlobe.svelte';
  import { MAP_QUIZZES, QUIZ_GROUPS, flagQuizPath, mapQuizPath, quizBySlug } from '#lib/mapQuizzes.ts';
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

  /** The regions section: each part of the world, a world map tinted by continent, then every smaller region. */
  const PARTS = QUIZ_GROUPS.map((g) => quizBySlug(g.slug));
  const SMALL_REGIONS = MAP_QUIZZES.filter((q) => q.kind === 'region' && q.slug !== 'americas');
  const CONTINENT_OF = new Map(REGIONS.flatMap((r) => r.countries.map((id) => [id, r.continent] as const)));
  const TINT: Record<string, string> = { Africa: 'af', Asia: 'as', Europe: 'eu', 'N. America': 'am', 'S. America': 'am', Oceania: 'oc' };
  /** The footer's lists: the five parts of the world. */
  const FOOTER_PARTS = ['africa', 'americas', 'asia', 'europe', 'oceania'].map(quizBySlug);

  /** Each smaller region's four best-known flags, worked out in +page.server.ts when the page is built. */
  let { data }: { data: { regionFlags: Record<string, string[]> } } = $props();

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

  {#snippet quizLinks(name: string, map: string, flags: string)}
    <span class="go-links">
      <a href={map} aria-label="{name} map quiz">Map</a>
      <a href={flags} aria-label="{name} flag quiz">Flags</a>
    </span>
  {/snippet}

  <section class="regions" aria-labelledby="regions-title">
    <div class="regions-list">
      <h2 id="regions-title">Map and flag quizzes by region</h2>
      <ul class="parts">
        <li>
          <b>The world</b><span class="count">{WORLD_SIZE} countries</span>
          {@render quizLinks('World', '/world-map-quiz', '/flag-quiz')}
        </li>
        {#each PARTS as q (q.slug)}
          <li>
            <b>{q.name}</b><span class="count">{q.size} countries</span>
            {@render quizLinks(q.name, mapQuizPath(q), flagQuizPath(q))}
          </li>
        {/each}
      </ul>
    </div>
    <div class="continents" role="img" aria-label="A world map with each continent in its own colour">
      <svg viewBox="0 0 {homeMap.width} {homeMap.height}" aria-hidden="true">
        {#each homeMap.countries as c (c.id)}
          <path d={c.d} class="t-{TINT[CONTINENT_OF.get(c.id) ?? ''] ?? 'x'}" />
        {/each}
      </svg>
    </div>
  </section>

  <section class="smaller" aria-labelledby="smaller-title">
    <h2 id="smaller-title">Quizzes for smaller regions</h2>
    <ul class="small-list">
      {#each SMALL_REGIONS as q (q.slug)}
        <li>
          <span class="mini-flags" aria-hidden="true">
            {#each data.regionFlags[q.slug] ?? [] as src (src)}<span><img {src} alt="" width="28" height="19" loading="lazy" /></span>{/each}
          </span>
          <b>{q.name}</b>
          {@render quizLinks(q.name, mapQuizPath(q), flagQuizPath(q))}
        </li>
      {/each}
    </ul>
  </section>
</main>

<footer aria-labelledby="close-title">
  <div class="wrap">
    <div class="close">
      <div>
        <h2 id="close-title">Start learning free</h2>
        <p>The first lesson covers South America's 12 countries.</p>
      </div>
      <a class="close-go" href="/learn">Start learning</a>
    </div>
    <div class="word-row">
      <p class="big-word" aria-hidden="true">Atlas</p>
      <div class="globe"><AsciiGlobe /></div>
    </div>
    <div class="foot-cols">
      <div class="foot-brand">
        <a class="foot-logo" href="/">Atlas</a>
        <p>Lessons and quizzes for the world map.</p>
      </div>
      <nav class="foot-col" aria-label="Learn">
        <h3>Learn</h3>
        <ul>
          <li><a href="/learn">Lessons</a></li>
          <li><a href="/world-map-quiz">World map quiz</a></li>
          <li><a href="/flag-quiz">World flag quiz</a></li>
        </ul>
      </nav>
      <nav class="foot-col" aria-label="Map quizzes">
        <h3>Map quizzes</h3>
        <ul>{#each FOOTER_PARTS as q (q.slug)}<li><a href={mapQuizPath(q)}>{q.name}</a></li>{/each}</ul>
      </nav>
      <nav class="foot-col" aria-label="Flag quizzes">
        <h3>Flag quizzes</h3>
        <ul>{#each FOOTER_PARTS as q (q.slug)}<li><a href={flagQuizPath(q)}>{q.name}</a></li>{/each}</ul>
      </nav>
    </div>
    <div class="legal">
      <span>&copy; 2026 Atlas</span>
      <span>Flags from flag-icons (MIT). Map data from Natural Earth.</span>
    </div>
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

  /* Regions: the five parts of the world beside a continent map, then every smaller region with its flags. */
  .regions {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    gap: 48px;
    align-items: start;
    margin-top: 96px;
  }
  .regions h2,
  .smaller h2 {
    font-size: clamp(30px, 3.4vw, 44px);
    line-height: 1.1;
    letter-spacing: -0.015em;
    text-wrap: balance;
  }
  .parts,
  .small-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .parts {
    margin-top: 28px;
  }
  .parts li {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 2px 16px;
    padding: 14px 0;
    border-bottom: 1px solid var(--divider);
  }
  .parts b {
    font: 500 22px/1.2 var(--serif);
  }
  .count {
    grid-column: 1;
    font: 400 12px/1.4 var(--mono);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.02em;
    color: var(--dim);
  }
  .parts .go-links {
    grid-column: 2;
    grid-row: 1 / span 2;
  }
  .continents {
    padding: 24px;
    background: var(--ocean);
    border: 1px solid var(--divider);
  }
  .continents svg {
    height: auto;
  }
  .continents path {
    stroke: var(--surface);
    stroke-width: 0.5;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
  .continents .t-af { fill: #ecd38a; }
  .continents .t-as { fill: #eab3a0; }
  .continents .t-eu { fill: #9ccbe6; }
  .continents .t-am { fill: #9ccfae; }
  .continents .t-oc { fill: #94cfc9; }
  .continents .t-x { fill: var(--off); }
  :global(:root.dark) .continents path {
    stroke: var(--ocean);
    filter: brightness(0.62) saturate(0.85);
  }

  .smaller {
    margin-top: 96px;
  }
  .small-list {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    column-gap: 40px;
    margin-top: 28px;
  }
  .small-list li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 16px;
    min-height: 72px;
    border-bottom: 1px solid var(--divider);
    transition: background-color 0.2s ease;
  }
  .small-list li:hover {
    background: color-mix(in srgb, var(--ink) 4%, transparent);
  }
  .small-list b {
    font: 500 20px/1.2 var(--serif);
  }
  .mini-flags {
    display: grid;
    grid-template-columns: repeat(2, 22px);
    gap: 2px;
  }
  .mini-flags span {
    display: block;
    aspect-ratio: 3 / 2;
    outline: 1px solid var(--divider);
  }
  .mini-flags img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  /* Map and Flags: plain links with an arrow and a drawn underline. */
  .go-links {
    display: inline-flex;
    gap: 20px;
  }
  .go-links a {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    font: 500 14px/1 var(--sans);
    color: var(--ink);
    text-decoration: none;
    background: linear-gradient(currentColor, currentColor) 0 calc(100% - 4px) / 100% 1px no-repeat;
    transition: background-size 0.25s ease, color 0.15s;
  }
  .go-links a::after {
    content: '\2192';
    transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .go-links a:hover {
    color: var(--sky);
  }
  .go-links a:hover::after {
    transform: translateX(3px);
  }

  /* Footer: a dark closing band, the call to start, the name set large, then the site's links. */
  footer {
    --f-bg: #0f172a;
    --f-ink: #eef1f7;
    --f-dim: #a7b1c4;
    --f-line: #2a3650;
    background: var(--f-bg);
    color: var(--f-ink);
  }
  :global(:root.dark) footer {
    --f-bg: #121a29;
    border-top: 1px solid var(--divider);
  }
  footer .wrap {
    padding-top: 88px;
    padding-bottom: 40px;
  }
  .close {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 24px 40px;
  }
  .close h2 {
    font-size: clamp(30px, 3.4vw, 44px);
    line-height: 1.1;
    letter-spacing: -0.015em;
  }
  .close p {
    margin-top: 10px;
    font-size: 17px;
    color: var(--f-dim);
  }
  .close-go {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    padding: 0 22px;
    font: 500 15px/1 var(--sans);
    background: #4cc3fa;
    color: #0f172a;
    text-decoration: none;
    transition: background 0.15s;
  }
  .close-go::after {
    content: '\2192';
    transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .close-go:hover {
    background: #7dd3fc;
  }
  .close-go:hover::after {
    transform: translateX(4px);
  }
  .close-go:active {
    transform: translateY(1px);
  }
  .word-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 24px;
    margin: 40px 0 32px;
  }
  /* The ASCII globe in the footer's corner, opposite the name. */
  .globe {
    flex: none;
    width: clamp(140px, 22vw, 280px);
    aspect-ratio: 1;
    color: #fff;
  }
  .big-word {
    margin: 0;
    font: 400 clamp(72px, 13vw, 180px)/1 var(--serif);
    letter-spacing: -0.03em;
  }
  .foot-cols {
    display: grid;
    grid-template-columns: minmax(0, 2fr) repeat(3, minmax(0, 1fr));
    gap: 32px;
  }
  .foot-logo {
    font: 500 22px/1.1 var(--serif);
    color: var(--f-ink);
    text-decoration: none;
  }
  .foot-brand p {
    margin-top: 12px;
    max-width: 24ch;
    font: 400 17px/1.45 var(--serif);
    color: var(--f-ink);
  }
  .foot-col h3 {
    font: 400 12px/1.4 var(--sans);
    color: var(--f-dim);
  }
  .foot-col ul {
    margin: 14px 0 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 10px;
  }
  .foot-col a {
    color: var(--f-ink);
    font-size: 14px;
    text-decoration: none;
  }
  .foot-col a:hover {
    color: #7dd3fc;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .legal {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px 24px;
    margin-top: 56px;
    padding-top: 20px;
    border-top: 1px solid var(--f-line);
    font-size: 12px;
    color: var(--f-dim);
  }
  footer :focus-visible {
    outline-color: #7dd3fc;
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
    .regions {
      grid-template-columns: minmax(0, 1fr);
      gap: 32px;
      margin-top: 72px;
    }
    .smaller {
      margin-top: 72px;
    }
    .small-list {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .foot-cols {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .foot-brand {
      grid-column: 1 / -1;
    }
  }
  @media (max-width: 640px) {
    main.wrap {
      padding-top: 32px;
    }
    .cards {
      grid-template-columns: minmax(0, 1fr);
    }
    .small-list {
      grid-template-columns: minmax(0, 1fr);
    }
    .small-list li {
      min-height: 56px;
      gap: 12px;
    }
    .small-list b {
      font-size: 18px;
    }
    .continents {
      padding: 12px;
    }
    footer .wrap {
      padding-top: 64px;
    }
    .close-go {
      width: 100%;
      justify-content: center;
    }
    .foot-cols {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  /* Fingers need bigger targets than a mouse pointer. */
  @media (pointer: coarse) {
    .go-links a {
      min-height: 44px;
    }
    .foot-col a {
      display: inline-block;
      padding: 6px 0;
    }
  }
</style>
