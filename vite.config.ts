import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

// SvelteKit 3 is configured here (svelte.config.js is no longer used).
// adapter-static prerenders every route to plain HTML in build/.
export default defineConfig({
  plugins: [
    sveltekit({
      adapter: adapter(),
    }),
  ],
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
  },
});
