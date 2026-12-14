import type { HandleClientError } from '@sveltejs/kit/hooks';

/**
 * A page whose code fails to load (a bad cached copy, or a file from an older
 * deploy) is repaired by the script in app.html, which refetches the code and
 * reloads, rather than left on an error page.
 */
export const handleError: HandleClientError = ({ error }) => {
  const repair = (window as unknown as { __atlasRepair?: (error: unknown) => boolean }).__atlasRepair;
  if (repair?.(error)) return { message: 'Updating…' };
  return { message: 'Internal Error' };
};
