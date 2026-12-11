<script lang="ts">
  import type { Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();
</script>

<main class="page">
  {@render children()}
</main>

<style>
  /* Placeholder styling only. Self-hosted fonts and design tokens come later. */
  :global(body) {
    margin: 0;
    background: #fafafa;
    color: #0f172a;
    font-family: system-ui, sans-serif;
  }

  .page {
    max-width: 40rem;
    margin: 0 auto;
    padding: 3rem 1.5rem;
  }
</style>
