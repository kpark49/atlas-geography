<script lang="ts">
  // Switches between the light and dark themes, saved with the rest of the app's settings.
  import { store } from '#lib/state/storage.ts';
  import { appSettingsSchema } from '#lib/state/settings.ts';

  function toggle(): void {
    const dark = document.documentElement.classList.toggle('dark');
    void store.save(appSettingsSchema, { theme: dark ? 'dark' : 'light' });
  }
</script>

<!-- Both labels are in the page; CSS shows the right one, so the prerendered label never flickers. -->
<button class="btn" type="button" onclick={toggle}>
  <span class="to-dark">Dark mode</span><span class="to-light">Light mode</span>
</button>

<style>
  .btn {
    padding: 8px 10px;
  }
  .to-light,
  :global(:root.dark) .to-dark {
    display: none;
  }
  :global(:root.dark) .to-light {
    display: inline;
  }
</style>
