<script lang="ts">
  import { COUNTRIES } from '#lib/countries.ts';

  /** Every playable country, A to Z. */
  const NAMES = COUNTRIES.filter((c) => c.playable)
    .map((c) => c.name)
    .sort((a, b) => a.localeCompare(b, 'en'));

  /*
   * The list is drawn twice and the track slides left by half its width, so the second copy lands
   * exactly where the first began and the loop has no seam. JetBrains Mono is monospaced, so the
   * width of one copy is known without measuring: each letter is 0.6em plus the letter spacing,
   * and each name is followed by its gap. That keeps the speed constant without any script.
   */
  const FONT_PX = 11;
  const TRACKING_EM = 0.08;
  const GAP_PX = 40;
  const SPEED_PX_PER_S = 45;
  const chars = NAMES.reduce((sum, name) => sum + name.length, 0);
  const copyWidth = chars * FONT_PX * (0.6 + TRACKING_EM) + NAMES.length * GAP_PX;
  const duration = `${Math.round(copyWidth / SPEED_PX_PER_S)}s`;
</script>

<!-- Decorative: a screen reader would otherwise read out 197 names. -->
<div class="ticker" aria-hidden="true">
  <div class="track" style:--duration={duration} style:--gap="{GAP_PX}px">
    {#each [0, 1] as copy (copy)}
      <ul>
        {#each NAMES as name (name)}<li>{name}</li>{/each}
      </ul>
    {/each}
  </div>
</div>

<style>
  /* A strip along the top of the footer, on the footer's own background. */
  .ticker {
    overflow: hidden;
    padding: 14px 0;
    border-bottom: 1px solid var(--f-line, currentColor);
    /* Fade both ends so names drift in and out rather than being cut off. */
    mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent);
    user-select: none;
  }
  .track {
    display: flex;
    width: max-content;
    animation: scroll var(--duration) linear infinite;
  }
  .ticker:hover .track {
    animation-play-state: paused;
  }
  ul {
    display: flex;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    padding-right: var(--gap);
    font: 500 11px/1 var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    white-space: nowrap;
    color: var(--f-ink, currentColor);
  }
  @keyframes scroll {
    to {
      transform: translateX(-50%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .track {
      animation: none;
    }
  }
</style>
