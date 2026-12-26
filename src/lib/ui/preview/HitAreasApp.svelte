<script lang="ts">
  /** Development only: try different hit areas for small countries, with the areas drawn on the map. */
  import { onMount, tick } from 'svelte';
  import { COUNTRIES } from '#lib/countries.ts';
  import type { RippleAnchor } from '#lib/map/effects.ts';
  import type { Rect } from '#lib/map/flatMap.ts';
  import { HIT_AREAS, smallGroup, type HitAreas, type HitSettings, type SmallGroup } from '#lib/map/hitAreas.ts';
  import { loadIslandPanels, type IslandPanel } from '#lib/map/islandPanels.ts';
  import { loadMapData, loadMapDetail, type MapData } from '#lib/map/mapData.ts';
  import { PALETTES } from '#lib/map/palette.ts';
  import { DOT_HIT_RADIUS, dotAt, resolvePick } from '#lib/map/picking.ts';
  import { MapStage } from '#lib/map/stage.ts';
  import { store, type Schema } from '#lib/state/storage.ts';
  import { startTheme, themeState } from '#lib/state/themeState.svelte.ts';
  import IslandPanels from '../quiz/IslandPanels.svelte';

  type Input = 'mouse' | 'touch';
  /** Small countries, sorted by where they are: each group has its own reach. */
  const GROUPS = [
    { key: 'caribbean', label: 'Caribbean' },
    { key: 'pacific', label: 'Pacific' },
    { key: 'islands', label: 'Other islands' },
    { key: 'landlocked', label: 'Landlocked' },
    { key: 'coastal', label: 'Coastal' },
  ] as const;
  const SLIDERS = [
    { key: 'water', label: 'Over water' },
    { key: 'land', label: 'Over a neighbor' },
    { key: 'closeUp', label: 'Dots in its close-up' },
  ] as const;
  /** Sliders that make a difference for a group. */
  const slidersFor = (group: SmallGroup) =>
    SLIDERS.filter(({ key }) => (key === 'closeUp' ? group === 'caribbean' || group === 'pacific' : key === 'land' || group !== 'landlocked'));

  /** Kept between visits, as phones reload pages at will. */
  const savedSchema: Schema<Record<Input, HitSettings>> = { key: 'hit-area-preview', version: 1, defaults: () => structuredClone(HIT_AREAS) };

  let mapCanvas: HTMLCanvasElement;
  let globeCanvas: HTMLCanvasElement;
  let effectsCanvas: HTMLCanvasElement;
  let zoneCanvas: HTMLCanvasElement;
  let panelZoneCanvas: HTMLCanvasElement;
  let inputLayer: HTMLDivElement;
  let card: HTMLElement;
  let cardHeight = $state(0);

  let stage: MapStage | null = null;
  let status: 'loading' | 'ready' | 'error' = $state('loading');
  let panels: IslandPanel[] = $state.raw([]);
  let panelsOpen = $state([true, true]);
  let panelsView: IslandPanels | undefined = $state();
  let hover: number | null = $state(null);
  let panelHover: number | null = $state(null);

  let input: Input = $state('mouse');
  let areas = $state(savedSchema.defaults());
  const now = $derived(areas[input]);
  /** The group whose sliders are showing, or the wobble. */
  let tab: SmallGroup | 'wobble' = $state('caribbean');
  /** Use the quiz's sizes for a moment, leaving the sliders alone. */
  let quiz = $state(false);
  let copied = $state(false);

  /** Each small country's group, once the map has loaded. */
  let groupOf: ReadonlyMap<number, SmallGroup> = $state.raw(new Map());
  /** The settings on screen, for whatever is really used: a mouse or a finger. */
  const hitAreas: HitAreas = $derived.by(() => {
    const settings = quiz ? HIT_AREAS[input] : $state.snapshot(now);
    return { mouse: settings, touch: settings };
  });
  const members = $derived([...groupOf].filter(([, group]) => group === tab).map(([index]) => COUNTRIES[index].name).sort());

  let shown = $state(true);
  let controls = $state(true);
  let last = $state('Tap a small country');
  let lastGroup = $state('');

  const palette = $derived(PALETTES[themeState.name]);
  /** The numbers to send back, readable at a glance. */
  const summary = $derived(
    (['mouse', 'touch'] as const)
      .map((kind) => [kind, ...GROUPS.map(({ key, label }) => `${label} ${slidersFor(key).map((s) => areas[kind][key][s.key]).join('/')}`), `Wobble ${areas[kind].wobble}`].join(', '))
      .join('\n'),
  );

  /** Works on a phone too, where the page's plain http address rules out the newer clipboard. */
  function copyNumbers(): void {
    const box = document.createElement('textarea');
    box.value = summary;
    card.append(box);
    box.select();
    copied = document.execCommand('copy');
    box.remove();
    setTimeout(() => (copied = false), 1500);
  }

  function layout(): { area: Rect; avoid: Rect[] } {
    const width = inputLayer.clientWidth;
    const height = inputLayer.clientHeight;
    const r = card.getBoundingClientRect();
    return { area: { x0: 35, y0: 110, x1: width - 35, y1: height - 110 }, avoid: [{ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }] };
  }

  function picked(index: number | null, anchor: RippleAnchor): void {
    const country = index === null ? null : COUNTRIES[index];
    last = country ? `You hit ${country.name}` : 'Missed: open water';
    lastGroup = GROUPS.find((g) => g.key === (index === null ? null : groupOf.get(index)))?.label ?? '';
    stage?.addRipple({ anchor, start: performance.now(), life: 2000, color: country ? palette.correct : palette.wrong, label: country?.name ?? 'Miss' });
  }

  /* ---------- the hit areas ---------- */

  /** Worked out every this many px. */
  const STEP = 2;
  let map: MapData;
  /** The view, sizes and settings the picture on the map was made for. */
  let painted = '';

  /** After any redraw of the map. Hovering redraws it too, so this does nothing unless the view or a setting changed. */
  function paintMap(): void {
    if (!stage || status !== 'ready') return;
    const box = stage.visibleBox();
    const { dots, snapPoints } = stage.smallCountries();
    const key = JSON.stringify([box, now, quiz, tab, inputLayer.clientWidth, dots.length, map.levels.map(Boolean)]);
    if (key === painted) return;
    painted = key;

    // Which country lies under each spot, read from a hidden picture with every country in its own color:
    // far faster than asking the map spot by spot.
    const [columns, rows] = grid();
    const scale = inputLayer.clientWidth / (box.x1 - box.x0) / STEP;
    const land = new OffscreenCanvas(columns, rows).getContext('2d', { willReadFrequently: true })!;
    land.setTransform(scale, 0, 0, scale, -box.x0 * scale, -box.y0 * scale);
    land.fillStyle = 'rgb(255, 0, 0)';
    land.fill(map.sphere);
    (map.levels[1] ?? map.levels[0]).fills.forEach((shape, i) => {
      land.fillStyle = `rgb(${check(i)}, ${(i >> 4) * 16 + 8}, ${(i % 16) * 16 + 8})`;
      land.fill(shape, 'evenodd');
    });
    const pixels = land.getImageData(0, 0, columns, rows).data;
    /** A country's index, null for water, undefined beyond the map's edge, or 'edge' where two colors blend. */
    const read = (cell: number) => {
      const k = cell * 4;
      if (pixels[k + 3] < 128) return undefined;
      const [r, g, b] = [pixels[k], pixels[k + 1], pixels[k + 2]];
      if (r === 255 && g === 0 && b === 0) return null;
      const index = (g >> 4) * 16 + (b >> 4);
      return g % 16 === 8 && b % 16 === 8 && r === check(index) && index < COUNTRIES.length ? index : 'edge';
    };
    const underAt = (cell: number) => {
      for (const at of [cell, cell - 1, cell + 1, cell - columns, cell + columns]) {
        const under = read(at);
        if (under !== 'edge') return under;
      }
      return null;
    };

    const hit = new Uint16Array(columns * rows);
    const reachOf = (index: number) => hitAreas[input][groupOf.get(index) ?? 'coastal'];
    const all = [...dots, ...snapPoints].map((point) => ({ ...point, far: Math.max(DOT_HIT_RADIUS, reachOf(point.index).water, reachOf(point.index).land) }));
    const farthest = Math.max(...all.map((p) => p.far));
    const small = new Set([...dots, ...snapPoints].map((p) => p.index));
    const checked = new Uint8Array(columns * rows);
    for (const p of all) {
      const reach = p.far;
      // Only what is in reach of this spot matters to it.
      const close = (q: { x: number; y: number }) => Math.abs(q.x - p.x) <= reach + farthest && Math.abs(q.y - p.y) <= reach + farthest;
      const nearDots = dots.filter(close);
      const nearSnaps = snapPoints.filter(close);
      for (let row = Math.max(0, Math.floor((p.y - reach) / STEP)); row < Math.min(rows, (p.y + reach) / STEP); row++) {
        for (let column = Math.max(0, Math.floor((p.x - reach) / STEP)); column < Math.min(columns, (p.x + reach) / STEP); column++) {
          const cell = row * columns + column;
          if (checked[cell]) continue;
          checked[cell] = 1;
          const pointer = { x: (column + 0.5) * STEP, y: (row + 0.5) * STEP };
          const under = underAt(cell);
          let index = dotAt(nearDots, pointer);
          if (index === null && under !== undefined) {
            index = resolvePick({
              under,
              underPlayable: under !== null && COUNTRIES[under].playable,
              underIsSmall: under !== null && Boolean(map.countries[under].snap),
              pointer,
              snapPoints: nearSnaps,
              dots: nearDots,
              reach: reachOf,
            });
          }
          if (index !== null && small.has(index)) hit[cell] = index + 1;
        }
      }
    }
    // A small country's own land always counts as it, however far it runs.
    for (let cell = 0; cell < hit.length; cell++) {
      const under = checked[cell] ? null : underAt(cell);
      if (typeof under === 'number' && COUNTRIES[under].playable && map.countries[under].snap) hit[cell] = under + 1;
    }
    show(zoneCanvas, hit);
  }

  function paintPanels(): void {
    const [columns, rows] = grid();
    const hit = new Uint16Array(columns * rows);
    for (const { rect, at } of panelsView?.hitTesters(input === 'touch') ?? []) {
      for (let row = Math.floor(rect.top / STEP); row < rect.bottom / STEP; row++) {
        for (let column = Math.floor(rect.left / STEP); column < rect.right / STEP; column++) {
          const index = at((column + 0.5) * STEP, (row + 0.5) * STEP);
          if (index !== null) hit[row * columns + column] = index + 1;
        }
      }
    }
    show(panelZoneCanvas, hit);
  }

  /** Tells a country's own color from a blend of two. */
  const check = (index: number) => (index * 37) % 101;

  const grid = () => [Math.ceil(inputLayer.clientWidth / STEP), Math.ceil(inputLayer.clientHeight / STEP)] as const;

  /** Paint areas (0 is none, else a country's index + 1): one color per country, with a solid edge where its area ends. */
  function show(canvas: HTMLCanvasElement, hit: Uint16Array): void {
    const [columns, rows] = grid();
    const image = new ImageData(columns, rows);
    for (let cell = 0; cell < hit.length; cell++) {
      const id = hit[cell];
      if (!id) continue;
      const edge = hit[cell - 1] !== id || hit[cell + 1] !== id || hit[cell - columns] !== id || hit[cell + columns] !== id;
      const turn = (id * 137.5 * Math.PI) / 180;
      const k = cell * 4;
      // Groups whose sliders aren't showing stay faint.
      const strong = tab === 'wobble' || groupOf.get(id - 1) === tab;
      image.data[k] = 128 + 95 * Math.cos(turn);
      image.data[k + 1] = 128 + 95 * Math.cos(turn + 2.1);
      image.data[k + 2] = 128 + 95 * Math.cos(turn + 4.2);
      image.data[k + 3] = strong ? (edge ? 235 : 110) : edge ? 90 : 28;
    }
    if (canvas.width !== columns || canvas.height !== rows) {
      canvas.width = columns;
      canvas.height = rows;
      canvas.style.width = `${columns * STEP}px`;
      canvas.style.height = `${rows * STEP}px`;
    }
    canvas.getContext('2d')!.putImageData(image, 0, 0);
  }

  /* ---------- lifecycle ---------- */

  onMount(() => {
    let cancelled = false;
    startTheme();
    if (window.matchMedia('(pointer: coarse)').matches) input = 'touch';
    if (window.innerWidth <= 900) panelsOpen = [false, false]; // As the quiz starts on a phone.
    (async () => {
      try {
        const [loaded, closeUps, saved] = await Promise.all([loadMapData(), loadIslandPanels(), store.load(savedSchema)]);
        await tick();
        if (cancelled) return;
        map = loaded;
        areas = saved;
        groupOf = new Map(map.countries.flatMap((country, index) => {
          const group = smallGroup(index, country);
          return group ? [[index, group] as const] : [];
        }));
        stage = new MapStage({ mapCanvas, globeCanvas, effectsCanvas, input: inputLayer }, map, palette, {
          onPick: picked,
          onHover: (index) => (hover = index),
          layout,
          onDraw: paintMap,
        });
        panels = closeUps;
        loadMapDetail(map, () => stage?.detailLoaded());
        status = 'ready';
        (window as unknown as Record<string, unknown>).__hit = { stage, index: (name: string) => COUNTRIES.findIndex((c) => c.name === name) };
      } catch {
        status = 'error';
      }
    })();
    return () => {
      cancelled = true;
      stage?.destroy();
    };
  });

  $effect(() => {
    if (status === 'ready') stage?.setPalette(palette);
  });

  // Whatever is really used, a mouse or a finger, gets the settings on screen.
  $effect(() => {
    const sizes = hitAreas;
    void tab;
    if (status !== 'ready') return;
    stage?.setHitAreas(sizes);
    paintMap();
    void [cardHeight, panelsView];
    void tick().then(paintPanels);
  });

  $effect(() => {
    const settings = $state.snapshot(areas);
    if (status === 'ready') void store.save(savedSchema, settings);
  });

  // A closed close-up's islands move onto the map as dots, as in the quiz.
  $effect(() => {
    const open = [...panelsOpen];
    if (status !== 'ready') return;
    stage?.setIslandDots(panels.flatMap((panel, i) => (open[i] ? [] : panel.dots.map((d) => d.index))));
    void tick().then(paintPanels);
  });

  $effect(() => {
    void cardHeight;
    if (status === 'ready') stage?.refit();
  });
</script>

<div class="page">
  <canvas class="layer" bind:this={mapCanvas} aria-hidden="true"></canvas>
  <canvas class="layer" bind:this={globeCanvas} style="display: none" aria-hidden="true"></canvas>
  <div class="input" bind:this={inputLayer} role="application" aria-label="World map for trying hit areas"></div>
  <canvas class="layer zones areas" class:off={!shown} bind:this={zoneCanvas} aria-hidden="true"></canvas>
  {#if panels.length}
    <IslandPanels
      bind:this={panelsView}
      {panels}
      open={panelsOpen}
      marks={new Map()}
      hover={panelHover ?? hover}
      {palette}
      bottomInset={cardHeight + 20}
      playable={(index) => COUNTRIES[index]?.playable ?? false}
      {hitAreas}
      onToggle={(i) => (panelsOpen[i] = !panelsOpen[i])}
      onPick={(index, x, y) => picked(index, { kind: 'screen', x, y })}
      onHover={(index) => (panelHover = index)}
    />
  {/if}
  <canvas class="layer effects areas" class:off={!shown} bind:this={panelZoneCanvas} aria-hidden="true"></canvas>
  <canvas class="layer effects" bind:this={effectsCanvas} aria-hidden="true"></canvas>

  <header aria-live="polite">
    <small>{lastGroup || 'Hit area preview'}</small>
    <strong>{status === 'error' ? 'Map did not load. Please refresh.' : status === 'loading' ? 'Loading…' : last}</strong>
  </header>

  <section class="card" bind:this={card} bind:offsetHeight={cardHeight} aria-label="Hit area settings">
    <div class="row">
      <button class="btn" aria-pressed={input === 'touch'} onclick={() => (input = 'touch')}>Finger</button>
      <button class="btn" aria-pressed={input === 'mouse'} onclick={() => (input = 'mouse')}>Mouse</button>
      <span></span>
      <button class="btn" aria-pressed={shown} onclick={() => (shown = !shown)}>Areas {shown ? 'on' : 'off'}</button>
      <button class="btn" aria-expanded={controls} onclick={() => (controls = !controls)}>{controls ? 'Hide' : 'Sliders'}</button>
    </div>
    {#if controls}
      <div class="row tabs" role="group" aria-label="Kind of country">
        {#each GROUPS as { key, label } (key)}
          <button class="btn" aria-pressed={tab === key} onclick={() => (tab = key)}>{label}</button>
        {/each}
        <button class="btn" aria-pressed={tab === 'wobble'} onclick={() => (tab = 'wobble')}>Wobble</button>
      </div>
      <fieldset disabled={quiz}>
        {#if tab === 'wobble'}
          <label>
            <span>Movement allowed in a tap</span><output>{now.wobble} px</output>
            <input type="range" min="3" max="30" bind:value={areas[input].wobble} />
          </label>
        {:else}
          {#each slidersFor(tab) as { key, label } (key)}
            <label>
              <span>{label}</span><output>{now[tab][key]} px</output>
              <input type="range" min="3" max="44" bind:value={areas[input][tab][key]} />
            </label>
          {/each}
          <p>{members.join(', ')}</p>
        {/if}
      </fieldset>
      <div class="row tabs">
        <button class="btn" aria-pressed={quiz} onclick={() => (quiz = !quiz)}>Compare with quiz</button>
        <button class="btn" onclick={() => (areas[input] = structuredClone(HIT_AREAS[input]))}>Reset</button>
        <button class="btn" onclick={copyNumbers}>{copied ? 'Copied' : 'Copy numbers'}</button>
      </div>
    {/if}
  </section>
</div>

<style>
  .page {
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: var(--bg);
    user-select: none;
    -webkit-user-select: none;
  }
  .layer {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .effects {
    z-index: 3;
    pointer-events: none;
  }
  /* Above the map, below the close-ups. */
  .zones {
    z-index: 1;
    pointer-events: none;
  }
  .areas {
    image-rendering: pixelated;
  }
  .off {
    visibility: hidden;
  }
  .input {
    position: absolute;
    inset: 0;
    z-index: 1;
    cursor: var(--map-cursor);
    touch-action: none;
  }
  header {
    position: absolute;
    z-index: 4;
    top: 18px;
    left: 16px;
    right: 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    text-align: center;
    pointer-events: none;
  }
  header small,
  .card p {
    font: 500 11px var(--mono);
    letter-spacing: 0.04em;
    color: var(--dim);
  }
  header strong {
    font: 400 26px var(--serif);
    color: var(--ink);
  }
  .card {
    position: absolute;
    z-index: 5;
    top: 20px;
    right: 16px;
    width: 300px;
    padding: 12px;
    display: grid;
    gap: 8px;
    background: var(--surface);
    border: 1px solid var(--ink);
  }
  .card p {
    margin: 0;
    user-select: text;
    -webkit-user-select: text;
  }
  .row {
    display: flex;
    gap: 6px;
  }
  .row .btn {
    white-space: nowrap;
    padding: 6px 8px;
  }
  .tabs {
    flex-wrap: wrap;
  }
  fieldset {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  fieldset:disabled {
    opacity: 0.4;
  }
  .row span {
    flex: 1;
  }
  label {
    display: grid;
    grid-template-columns: 1fr auto;
    font: 400 13px var(--sans);
    color: var(--ink);
  }
  output {
    font: 500 12px var(--mono);
  }
  label input {
    grid-column: 1 / -1;
    width: 100%;
    margin: 4px 0 0;
    accent-color: var(--sky);
  }
  @media (max-width: 900px) {
    .card {
      top: auto;
      bottom: 10px;
      left: 10px;
      right: 10px;
      width: auto;
      padding: 10px;
      gap: 4px;
    }
    /* One height for every group, so the map holds still when switching between them. */
    fieldset {
      min-height: 218px;
      align-content: start;
      gap: 4px;
    }
  }
</style>
