<script lang="ts">
  import homeMap from '#data/generated/home-map.json';
  import ThemeToggle from '#lib/ui/ThemeToggle.svelte';
  import { MAP_QUIZZES, flagQuizPath, mapQuizPath } from '#lib/mapQuizzes.ts';
  import japan from '#data/flags/JPN.svg?url';
  import brazil from '#data/flags/BRA.svg?url';
  import canada from '#data/flags/CAN.svg?url';
  import kenya from '#data/flags/KEN.svg?url';
  import sweden from '#data/flags/SWE.svg?url';
  import india from '#data/flags/IND.svg?url';

  /** The Flags card's picture: six well-known flags, one marked as the one being asked. */
  const CARD_FLAGS = [japan, brazil, canada, kenya, sweden, india];
  import PageHead from '#lib/ui/PageHead.svelte';

  const learnMap = homeMap.learn;

  /** Links to each region's map and flag quiz pages, continents first. */
  const QUIZ_LINKS = [
    { id: 'by-continent', title: 'Map quiz by continent', quizzes: MAP_QUIZZES.filter((q) => q.kind === 'continent'), path: mapQuizPath, unit: 'countries' },
    { id: 'more-quizzes', title: 'More map quizzes', quizzes: MAP_QUIZZES.filter((q) => q.kind === 'region'), path: mapQuizPath, unit: 'countries' },
    { id: 'flag-quizzes', title: 'Flag quiz by region', quizzes: MAP_QUIZZES, path: flagQuizPath, unit: 'flags' },
  ];

  /** How the countries on the Quiz card's map are marked, as if mid-round. */
  const QUIZ_MARKS: Record<string, 'ok' | 'no'> = { BRA: 'ok', EGY: 'ok', IND: 'ok', AUS: 'ok', CAN: 'ok', ARG: 'no' };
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
  <h1>Learn the world map</h1>
  <div class="grid">
    <a class="card" href="/learn">
      <h2>Learn</h2>
      <span class="thumb">
        <svg
          viewBox="0 0 {homeMap.width} {homeMap.height}"
          role="img"
          aria-label="Map of South America with one country highlighted and marked with a question mark"
        >
          {#each learnMap.countries as country (country.id)}
            <path d={country.d} class={country.role} />
          {/each}
          <text class="ask" x={learnMap.mark[0]} y={learnMap.mark[1]} dy=".35em">?</text>
        </svg>
        <span class="play"><b>Start learning</b></span>
      </span>
      <p>Learn every country, one continent at a time.</p>
    </a>
    <a class="card" href="/world-map-quiz">
      <h2>Quiz</h2>
      <span class="thumb">
        <svg viewBox="0 0 {homeMap.width} {homeMap.height}" role="img" aria-label="World map with some countries filled green and one red">
          {#each homeMap.countries as country (country.id)}
            <path d={country.d} class={QUIZ_MARKS[country.id]} />
          {/each}
        </svg>
        <span class="play"><b>Play quiz</b></span>
      </span>
      <p>Test yourself on any region, set up your way.</p>
    </a>
    <a class="card" href="/flag-quiz">
      <h2>Flags</h2>
      <span class="thumb flag-grid" role="img" aria-label="Six country flags in a grid, one marked with a question mark">
        {#each CARD_FLAGS as src, i (src)}
          <span class="cell" class:asked={i === 3}>
            <img {src} alt="" loading="lazy" />
            {#if i === 3}<b class="ask-mark">?</b>{/if}
          </span>
        {/each}
        <span class="play"><b>Play flags</b></span>
      </span>
      <p>Name every country from its flag.</p>
    </a>
  </div>
  {#each QUIZ_LINKS as group (group.id)}
    <section class="quiz-links" aria-labelledby={group.id}>
      <h2 id={group.id}>{group.title}</h2>
      <ul>
        {#each group.quizzes as quiz (quiz.slug)}
          <li>
            <a href={group.path(quiz)}>
              <span class="name">{quiz.name}</span>
              <span class="count">{quiz.size} {group.unit}</span>
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</main>

<style>
  /* A hairline-ruled sheet like an atlas plate: the map is the one bold element, everything else stays quiet. */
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
    font: 500 34px/1 var(--serif);
    letter-spacing: -0.01em;
    color: inherit;
    text-decoration: none;
  }
  main.wrap {
    padding-top: 28px;
    padding-bottom: 64px;
  }
  h1,
  h2 {
    font-family: var(--serif);
    font-weight: 500;
    margin: 0;
  }
  h1 {
    font-size: 24px;
    line-height: 1.2;
    margin-bottom: 24px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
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
  h2 {
    font-size: 30px;
    line-height: 1.1;
    padding: 16px 22px;
    border-bottom: 1px solid var(--divider);
  }
  h2::after {
    content: '\2192';
    float: right;
    opacity: 0;
    transform: translateX(-6px);
    transition:
      opacity 0.15s,
      transform 0.15s;
  }
  .card:hover h2::after,
  .card:focus-visible h2::after {
    opacity: 1;
    transform: none;
  }
  p {
    margin: 0;
    padding: 16px 22px 20px;
    color: var(--dim);
    font-size: 16px;
    line-height: 1.6;
  }

  /* The map picture */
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
  path {
    fill: var(--land);
    stroke: var(--coast);
    stroke-width: 0.6;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
  path.ok {
    fill: var(--ok-fill);
  }
  path.no {
    fill: var(--no-fill);
  }
  path.out {
    fill: var(--off);
    stroke: var(--divider);
  }
  path.pick {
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
  .play {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(8, 12, 24, 0.42);
    opacity: 0;
    transition: opacity 0.15s;
  }
  .play b {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    font: 500 11px/1 var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #fff;
    border: 1px solid #fff;
    padding: 14px 20px;
    transition:
      background 0.15s,
      color 0.15s;
  }
  .play b::after {
    content: '\2192';
    font-size: 14px;
    letter-spacing: 0;
  }
  .card:hover .play,
  .card:focus-visible .play {
    opacity: 1;
  }
  .play b:hover {
    background: #fff;
    color: #0f172a;
  }

  /* Touch screens have no hover: show the button in the corner instead. */
  @media (hover: none) {
    h2::after {
      display: none;
    }
    .play {
      opacity: 1;
      background: transparent;
      align-items: flex-end;
      justify-content: flex-start;
      padding: 12px;
    }
    .play b {
      background: var(--ink);
      border-color: var(--ink);
      color: var(--bg);
    }
  }
  @media (max-width: 900px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* The Flags card's picture: a 3 × 2 grid of flags on the ocean grey. */
  .flag-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(2, 1fr);
    gap: 10%;
    padding: 8% 10%;
    box-sizing: border-box;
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

  /* Links to each region's quiz page, under the cards. */
  .quiz-links {
    margin-top: 32px;
  }
  .quiz-links:last-of-type {
    margin-bottom: 48px;
  }
  .quiz-links h2 {
    font: 500 11px/1 var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--dim);
    padding: 0;
    margin-bottom: 12px;
    border: 0;
  }
  .quiz-links h2::after {
    content: none;
  }
  .quiz-links ul {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .quiz-links li {
    display: flex;
  }
  .quiz-links a {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 14px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: inherit;
    text-decoration: none;
    transition:
      border-color 0.15s,
      box-shadow 0.15s;
  }
  .quiz-links a:hover,
  .quiz-links a:focus-visible {
    border-color: var(--ink);
    box-shadow: 0 0 0 1px var(--ink);
  }
  .name {
    font: 500 18px/1.2 var(--serif);
  }
  .count {
    font: 11px/1 var(--mono);
    letter-spacing: 0.04em;
    color: var(--dim);
  }
  @media (max-width: 900px) {
    .quiz-links ul {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  @media (max-width: 480px) {
    .quiz-links ul {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
