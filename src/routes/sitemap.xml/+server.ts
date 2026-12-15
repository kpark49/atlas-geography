import { PAGES, absolute } from '#lib/site.ts';

export const prerender = true;

/** Lists every page for search engines, built into build/sitemap.xml. */
export function GET(): Response {
  const urls = PAGES.map((path) => `  <url><loc>${absolute(path)}</loc></url>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(xml, { headers: { 'content-type': 'application/xml' } });
}
