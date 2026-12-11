<svelte:head>
  <title>Atlas – Free Geography Quiz & Learning Game</title>
  <meta
    name="description"
    content="Learn and test world geography with a customizable world map quiz. Free, fast, no account needed."
  />
</svelte:head>

<main class="home">
  <h1>Atlas</h1>
  <p class="tagline">Learn the map. Master the map.</p>
  <nav>
    <a class="btn" href="/world-map-quiz">World map quiz</a>
    <a class="btn" href="/learn">Learn the map</a>
  </nav>
</main>

<style>
  .home {
    max-width: 40rem;
    margin: 0 auto;
    padding: 4rem 1.5rem;
  }
  h1 {
    font: 500 46px/1.1 var(--serif);
    margin: 0 0 6px;
  }
  .tagline {
    font: 400 15px var(--sans);
    color: var(--dim);
    margin: 0 0 24px;
  }
  nav {
    display: flex;
    gap: 8px;
  }
  .btn {
    text-decoration: none;
  }
</style>
