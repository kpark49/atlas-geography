<script lang="ts">
  import FlagQuizApp from '#lib/ui/flags/FlagQuizApp.svelte';
  import PageHead from '#lib/ui/PageHead.svelte';
  import { flagQuizPath, type MapQuiz } from '#lib/mapQuizzes.ts';

  let { data }: { data: { quiz: MapQuiz } } = $props();
  const quiz = $derived(data.quiz);
</script>

<PageHead
  title="{quiz.name} Flag Quiz – Atlas"
  description="Can you name all {quiz.size} flags of {quiz.inSentence}? A free, fast {quiz.name} flag quiz: see each flag and type the country, with forgiving spelling and a timer. No account needed."
  path={flagQuizPath(quiz)}
  schema={{
    '@type': 'WebApplication',
    name: `${quiz.name} Flag Quiz`,
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any (web browser)',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  }}
/>

<h1 class="visually-hidden">{quiz.name} Flag Quiz</h1>
{#key quiz.slug}
  <FlagQuizApp regions={quiz.regions} />
{/key}
