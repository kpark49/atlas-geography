<script lang="ts">
  import FlagQuizApp from '#lib/ui/flags/FlagQuizApp.svelte';
  import PageHead from '#lib/ui/PageHead.svelte';
  import { CONTINENTS } from '#lib/games/regions.ts';

  // Always the whole world, as a region's page is always that region.
  const WORLD = [...CONTINENTS];
</script>

<PageHead
  title="Flag Quiz – Name Every Country's Flag – Atlas"
  description="Can you name every country from its flag? A free, fast flag quiz for all 197 countries: type the country, with forgiving spelling, regions, a timer and missed flags to retry. No account needed."
  path="/flag-quiz"
  schema={{
    '@type': 'WebApplication',
    name: 'Flag Quiz',
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any (web browser)',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  }}
/>

<h1 class="visually-hidden">Flag Quiz</h1>
<FlagQuizApp regions={WORLD} />
