import { error } from '@sveltejs/kit';
import { MAP_QUIZZES } from '#lib/mapQuizzes.ts';

/** Every region page is built ahead of time; no other address matches. */
export const entries = () => MAP_QUIZZES.map((quiz) => ({ region: quiz.slug }));

export function load({ params }: { params: { region: string } }) {
  const quiz = MAP_QUIZZES.find((q) => q.slug === params.region);
  if (!quiz) error(404, 'Not found');
  return { quiz };
}
