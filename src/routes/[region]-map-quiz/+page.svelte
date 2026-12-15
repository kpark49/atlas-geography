<script lang="ts">
  import QuizApp from '#lib/ui/quiz/QuizApp.svelte';
  import PageHead from '#lib/ui/PageHead.svelte';
  import { continentQuizPath, type ContinentQuiz } from '#lib/continentQuizzes.ts';

  let { data }: { data: { quiz: ContinentQuiz } } = $props();
  const quiz = $derived(data.quiz);
</script>

<PageHead
  title="{quiz.name} Map Quiz – Atlas"
  description="Can you find all {quiz.size} countries of {quiz.name} on the map? A free, fast {quiz.name} map quiz: click each country, or type its name. Flat map or 3D globe, no account needed."
  path={continentQuizPath(quiz)}
  schema={{
    '@type': 'WebApplication',
    name: `${quiz.name} Map Quiz`,
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any (web browser)',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  }}
/>

<h1 class="visually-hidden">{quiz.name} Map Quiz</h1>
{#key quiz.slug}
  <QuizApp continent={quiz.continent} />
{/key}
