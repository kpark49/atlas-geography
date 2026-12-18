<script lang="ts">
  import QuizApp from '#lib/ui/quiz/QuizApp.svelte';
  import PageHead from '#lib/ui/PageHead.svelte';
  import { CONTINENTS } from '#lib/games/regions.ts';

  // Always the whole world, as a region's page is always that region.
  const WORLD = [...CONTINENTS];
</script>

<PageHead
  title="World Map Quiz – Atlas"
  description="Click the country on the world map. A free, fast and customizable map quiz with a 3D globe, regions, levels, timers and a type-the-name mode. No account needed."
  path="/world-map-quiz"
  schema={{
    '@type': 'WebApplication',
    name: 'World Map Quiz',
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any (web browser)',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  }}
/>

<h1 class="visually-hidden">World Map Quiz</h1>
<QuizApp regions={WORLD} />
