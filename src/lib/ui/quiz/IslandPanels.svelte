<script lang="ts">
  import { innerHeight, innerWidth, devicePixelRatio } from 'svelte/reactivity/window';
  import { HIT_AREAS, type HitAreas } from '#lib/map/hitAreas.ts';
  import { IslandPanelView, type IslandPanel } from '#lib/map/islandPanels.ts';
  import type { Mark, MapPalette } from '#lib/map/palette.ts';

  interface Props {
    panels: IslandPanel[];
    /** Which panels to show at all (default: every one). */
    shown?: boolean[];
    open: boolean[];
    marks: ReadonlyMap<number, Mark>;
    hover: number | null;
    palette: MapPalette;
    /** Extra bottom space on very small screens, where the options card sits below. */
    bottomInset: number;
    playable: (index: number) => boolean;
    /** How close to a dot a click must come. */
    hitAreas?: HitAreas;
    onToggle: (panel: number) => void;
    onPick: (index: number | null, x: number, y: number) => void;
    onHover: (index: number | null) => void;
  }

  let { panels, shown, open, marks, hover, palette, bottomInset, playable, hitAreas = HIT_AREAS, onToggle, onPick, onHover }: Props = $props();

  const canvases: HTMLCanvasElement[] = $state([]);
  const views: (IslandPanelView | null)[] = $state([]);
  const sections: HTMLElement[] = $state([]);
  let firstPanelHeight = $state(0);

  const width = $derived(Math.round(Math.max(220, Math.min(340, Math.min((innerWidth.current ?? 1200) * 0.24, (innerHeight.current ?? 800) * 0.4)))));
  const narrow = $derived((innerWidth.current ?? 1200) <= 900);
  const dpr = $derived(Math.min(devicePixelRatio.current ?? 1, 2));

  $effect(() => {
    panels.forEach((panel, i) => {
      const canvas = canvases[i];
      if (!canvas || views[i]?.panel === panel) return;
      views[i] = new IslandPanelView(canvas, panel);
    });
  });

  $effect(() => {
    views.forEach((view, i) => {
      if (!view || !open[i]) return;
      view.resize(width, dpr);
      view.draw({ marks, hover, palette }, playable);
    });
  });

  $effect(() => {
    const first = sections[0];
    if (!first) return;
    const observer = new ResizeObserver(() => (firstPanelHeight = first.offsetHeight));
    observer.observe(first);
    return () => observer.disconnect();
  });

  /** Screen position of a country's dot in an open panel, if it has one. */
  export function dotOnScreen(index: number): { x: number; y: number } | null {
    for (let i = 0; i < views.length; i++) {
      const view = views[i];
      const canvas = canvases[i];
      if (!view || !canvas || !open[i]) continue;
      const dot = view.dotPosition(index);
      if (!dot) continue;
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + dot.x, y: rect.top + dot.y };
    }
    return null;
  }

  /** The open close-ups on screen, and what a click at a point of each would pick (to draw the hit areas). */
  export function hitTesters(touch: boolean): { rect: DOMRect; at: (x: number, y: number) => number | null }[] {
    return views.flatMap((view, i) => {
      if (!view || !canvases[i] || !open[i]) return [];
      const rect = canvases[i].getBoundingClientRect();
      return [{ rect, at: (x: number, y: number) => view.pick(x - rect.left, y - rect.top, playable, dotReach(i, touch)) }];
    });
  }

  /** Whether the press now ending in a click came from a finger (not every browser says so on the click itself). */
  let touched = false;

  /** The first close-up is the Caribbean, the second the Pacific. */
  const dotReach = (panel: number, touch: boolean): number => hitAreas[touch ? 'touch' : 'mouse'][panel === 0 ? 'caribbean' : 'pacific'].closeUp ?? 0;

  function localPoint(event: PointerEvent | MouseEvent, i: number): [number, number] {
    const rect = canvases[i].getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  function positionStyle(i: number): string {
    const low = (innerWidth.current ?? 1200) < 540 ? bottomInset : 10;
    if (i === 0) return `left:12px;bottom:${low}px`;
    return narrow ? `left:12px;bottom:${low + firstPanelHeight + 8}px` : `right:12px;bottom:10px`;
  }
</script>

{#each panels as panel, i (panel.title)}
  {#if shown?.[i] ?? true}
    <section
      class="panel"
      class:open={open[i]}
      style={positionStyle(i)}
      style:width={open[i] ? `${width}px` : 'max-content'}
      aria-label="{panel.title} close-up"
      bind:this={sections[i]}
    >
      <div class="head">
        <span>{panel.title}</span>
        <button class="btn" aria-expanded={open[i]} onclick={() => onToggle(i)}>{open[i] ? 'Hide' : 'Show'}</button>
      </div>
      <canvas
        bind:this={canvases[i]}
        aria-label="Map of {panel.title}"
        onpointermove={(e) => {
          if (e.pointerType === 'touch' || !views[i]) return;
          onHover(views[i]!.pick(...localPoint(e, i), playable, dotReach(i, false)));
        }}
        onpointerdown={(e) => (touched = e.pointerType === 'touch')}
        onpointerleave={() => onHover(null)}
        onclick={(e) => {
          if (!views[i]) return;
          onPick(views[i]!.pick(...localPoint(e, i), playable, dotReach(i, touched)), e.clientX, e.clientY);
        }}
      ></canvas>
    </section>
  {/if}
{/each}

<style>
  .panel {
    position: absolute;
    z-index: 2;
    pointer-events: none;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    padding: 6px 0;
    font: 500 11px var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    text-shadow:
      0 0 3px var(--halo),
      0 0 6px var(--halo),
      0 0 10px var(--halo);
  }
  .head .btn {
    pointer-events: auto;
    text-shadow: none;
    padding: 3px 7px;
  }
  canvas {
    display: none;
    cursor: var(--map-cursor);
    touch-action: none;
    pointer-events: auto;
  }
  .open canvas {
    display: block;
    outline: 1px solid var(--ink);
  }
</style>
