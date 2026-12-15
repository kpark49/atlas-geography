<!--
  A page's title and description, plus what search engines and link previews
  read: the canonical address, Open Graph and Twitter card tags, and
  structured data (JSON-LD) describing the page.
-->
<script lang="ts">
  import { SITE_NAME, absolute } from '#lib/site.ts';

  interface Props {
    /** The full <title>. */
    title: string;
    description: string;
    /** The page's path, e.g. /learn. */
    path: string;
    /** Structured data for the page, as a schema.org object. */
    schema: Record<string, unknown>;
  }

  let { title, description, path, schema }: Props = $props();

  const url = $derived(absolute(path));
  const image = absolute('/share.png');
  // `<` is escaped so nothing in the data can close the script tag early.
  const jsonLd = $derived(JSON.stringify({ '@context': 'https://schema.org', url, ...schema }).replace(/</g, '\\u003c'));
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={description} />
  <link rel="canonical" href={url} />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content={SITE_NAME} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <meta property="og:url" content={url} />
  <meta property="og:image" content={image} />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Atlas: a world map with some countries marked" />
  <meta name="twitter:card" content="summary_large_image" />
  {@html `<script type="application/ld+json">${jsonLd}</script>`}
</svelte:head>
