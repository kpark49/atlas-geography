import { error } from '@sveltejs/kit';
import { CONTINENT_QUIZZES } from '#lib/continentQuizzes.ts';

/** Every continent page is built ahead of time; no other address matches. */
export const entries = () => CONTINENT_QUIZZES.map((quiz) => ({ continent: quiz.slug }));

export function load({ params }: { params: { continent: string } }) {
  const quiz = CONTINENT_QUIZZES.find((q) => q.slug === params.continent);
  if (!quiz) error(404, 'Not found');
  return { quiz };
}
