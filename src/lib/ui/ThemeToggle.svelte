<script lang="ts">
  // Switches between the light and dark themes, saved with the rest of the app's settings.
  // While the saved choice is Auto, the page follows the device until this is clicked.
  import { onMount } from 'svelte';
  import { store } from '#lib/state/storage.ts';
  import { appSettingsSchema, type ThemeChoice } from '#lib/state/settings.ts';
  import { applyTheme, watchDeviceTheme } from '#lib/state/theme.ts';

  let choice: ThemeChoice = 'auto';

  onMount(() => {
    void store.load(appSettingsSchema).then((saved) => {
      choice = saved.theme;
      applyTheme(choice);
    });
    return watchDeviceTheme(() => {
      if (choice === 'auto') applyTheme(choice);
    });
  });

  function toggle(): void {
    choice = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
    applyTheme(choice);
    void store.save(appSettingsSchema, { theme: choice });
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
  /* Fingers need a bigger target than a mouse pointer. */
  @media (pointer: coarse) {
    .btn {
      min-height: 44px;
      padding: 8px 14px;
    }
  }
  .to-light,
  :global(:root.dark) .to-dark {
    display: none;
  }
  :global(:root.dark) .to-light {
    display: inline;
  }
</style>
