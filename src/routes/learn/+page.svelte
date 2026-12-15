<script lang="ts">
  import LearnApp from '#lib/ui/learn/LearnApp.svelte';
  import PageHead from '#lib/ui/PageHead.svelte';
</script>

<PageHead
  title="Learn the World Map – Atlas"
  description="Learn every country on the world map, one region at a time: a quick check of what you know, short lessons, spaced review and a final check. Free, no account needed."
  path="/learn"
  schema={{
    '@type': 'WebApplication',
    name: 'Learn the World Map',
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'Any (web browser)',
    educationalLevel: 'Beginner',
    teaches: 'The location of every country on the world map',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  }}
/>

<h1 class="visually-hidden">Learn the World Map</h1>
<LearnApp />
