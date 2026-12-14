<script lang="ts">
  /** A line icon from `icons.ts`, sized by `size` and colored by the text color. */
  import { ICONS, type IconName } from './icons.ts';

  let { name, size = 18 }: { name: IconName; size?: number } = $props();
</script>

<svg class="icon" viewBox="0 0 20 20" width={size} height={size} aria-hidden="true"><path d={ICONS[name]} /></svg>

<style>
  .icon {
    flex: none;
    display: block;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
