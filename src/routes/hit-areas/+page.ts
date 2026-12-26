import { error } from '@sveltejs/kit';

// A tuning page for the owner: it exists only on the development server.
export const prerender = false;

export const load = () => {
  if (!import.meta.env.DEV) error(404, 'Not found');
};
