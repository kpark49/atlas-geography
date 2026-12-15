import { absolute } from '#lib/site.ts';

export const prerender = true;

/** Lets every crawler in and points it at the sitemap, built into build/robots.txt. */
export function GET(): Response {
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${absolute('/sitemap.xml')}\n`, { headers: { 'content-type': 'text/plain' } });
}
