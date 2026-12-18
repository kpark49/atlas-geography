<script lang="ts">
  // Switches between the light and dark themes. The quiz settings and every
  // other toggle share the same state, so they never disagree.
  import { onMount } from 'svelte';
  import { startTheme, toggleTheme } from '#lib/state/themeState.svelte.ts';

  onMount(startTheme);
</script>

<!-- Both labels are in the page; CSS shows the right one, so the prerendered label never flickers. -->
<button class="btn" type="button" onclick={toggleTheme}>
  <span class="to-dark">Dark mode</span><span class="to-light">Light mode</span>
</button>

<style>
  .btn {
    padding: 8px 10px;
  }
  /* Fingers need a bigger target than a mouse pointer. */
  @media (pointer: coarse) {
    .btn {
      min-height: 44px;
      padding: 8px 14px;
    }
  }
  .to-light,
  :global(:root.dark) .to-dark {
    display: none;
  }
  :global(:root.dark) .to-light {
    display: inline;
  }
</style>
