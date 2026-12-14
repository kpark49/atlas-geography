import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

// SvelteKit 3 is configured here (svelte.config.js is no longer used).
// adapter-static prerenders every route to plain HTML in build/.
export default defineConfig({
  plugins: [
    sveltekit({
      // 404.html makes Cloudflare Pages answer missing files with a real 404,
      // instead of serving the home page (which a browser could then cache as code).
      adapter: adapter({ fallback: '404.html' }),
    }),
  ],
  build: {
    // Three.js (about 130 KB gzipped) is one lazy chunk, loaded only when the player picks GLOBE.
    chunkSizeWarningLimit: 600,
  },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
  },
});
