<script lang="ts">
  import type { Snippet } from 'svelte';
  import '@fontsource/inter/latin-400.css';
  import '@fontsource/inter/latin-500.css';
  import '@fontsource/jetbrains-mono/latin-400.css';
  import '@fontsource/jetbrains-mono/latin-500.css';
  import '@fontsource-variable/source-serif-4/opsz.css';
  import '../app.css';

  let { children }: { children: Snippet } = $props();
</script>

{@render children()}
