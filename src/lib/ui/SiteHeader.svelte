<!--
  The site's mark and its three places, the same on every page. On the home
  page it is a ruled bar with the theme toggle; over a map app it floats in
  the top-left corner, clear of the prompt in the middle.
-->
<script lang="ts">
  import ThemeToggle from './ThemeToggle.svelte';

  type Place = 'learn' | 'map' | 'flag';

  interface Props {
    /** 'bar' on ordinary pages, 'float' over a full-screen map or game. */
    variant?: 'bar' | 'float';
    /** The place this page belongs to, marked in the links. */
    current?: Place | null;
  }

  let { variant = 'bar', current = null }: Props = $props();

  const PLACES: readonly { id: Place; label: string; href: string }[] = [
    { id: 'learn', label: 'Learn', href: '/learn' },
    { id: 'map', label: 'Map quiz', href: '/world-map-quiz' },
    { id: 'flag', label: 'Flag quiz', href: '/flag-quiz' },
  ];
</script>

<header class="site {variant}">
  <div class="inner">
    <div class="start">
      <a class="mark" href="/">Atlas</a>
      <nav aria-label="Site">
        {#each PLACES as place (place.id)}
          <a href={place.href} aria-current={current === place.id ? 'page' : undefined}>{place.label}</a>
        {/each}
      </nav>
    </div>
    {#if variant === 'bar'}<ThemeToggle />{/if}
  </div>
</header>

<style>
  .mark {
    font: 500 28px/1 var(--serif);
    letter-spacing: -0.01em;
    color: inherit;
    text-decoration: none;
  }
  nav {
    display: flex;
    gap: 18px;
  }
  nav a {
    font: 500 11px/1 var(--mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--dim);
    text-decoration: none;
    padding: 6px 0;
    background: linear-gradient(currentColor, currentColor) 0 100% / 0 1px no-repeat;
  }
  nav a[aria-current='page'] {
    color: var(--ink);
    background-size: 100% 1px;
  }
  @media (hover: hover) and (pointer: fine) {
    nav a:hover {
      color: var(--sky);
    }
  }

  /* Home and other ordinary pages: a ruled bar. */
  .bar .inner {
    max-width: 1200px;
    margin: 0 auto;
    padding: 16px 20px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    border-bottom: 1px solid var(--divider);
  }
  .bar .start {
    display: flex;
    align-items: baseline;
    gap: 32px;
  }

  /* Over a map: in the corner, with the same halo as the prompt so it reads over coastlines. */
  .float {
    position: absolute;
    z-index: 2;
    top: 16px;
    left: 20px;
    text-shadow:
      0 0 3px var(--halo),
      0 0 6px var(--halo);
  }
  .float .start {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  /* Narrow screens: the mark alone. Every place is one tap away from home. */
  @media (max-width: 640px) {
    .bar nav {
      display: none;
    }
  }
  @media (max-width: 900px) {
    .float nav {
      display: none;
    }
  }
</style>
