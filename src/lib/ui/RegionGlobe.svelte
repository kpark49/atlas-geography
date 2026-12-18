<script lang="ts" module>
  /** The parts of the world the globe can turn to, by the colour group they are drawn in. */
  export type GlobePart = 'af' | 'na' | 'sa' | 'as' | 'eu' | 'oc';
</script>

<script lang="ts">
  // The home page's globe: each continent in its own colour, turning slowly. When a part
  // of the world is focused, it turns to face it and the rest of the land fades to grey.
  // Decorative: hidden from screen readers, paused off screen, and still under reduced motion.
  import { onMount } from 'svelte';
  import globeUrl from '#data/generated/home-globe.json?url';
  import type { GeoPath, GeoPermissibleObjects, GeoProjection } from 'd3-geo';

  let { focus = null }: { focus?: GlobePart | null } = $props();

  let canvas: HTMLCanvasElement;

  /** One soft tint per continent (light theme; the dark theme dims them). */
  const TINTS: Record<GlobePart, string> = { af: '#ecd38a', as: '#eab3a0', eu: '#9ccbe6', na: '#9ccfae', sa: '#c9b5e2', oc: '#94cfc9' };
  /** The longitude and latitude each part of the world is turned to. */
  const CENTRES: Record<GlobePart, [number, number]> = {
    af: [18, 4],
    na: [-98, 38],
    sa: [-60, -18],
    as: [92, 32],
    eu: [16, 50],
    oc: [150, -18],
  };
  /** Degrees of longitude per second while idle: one turn a minute. */
  const SPIN = 6;
  /** The latitude facing the viewer while idle, so the northern continents read well. */
  const IDLE_LAT = 18;
  /** How quickly the globe turns to a focused part, and colours fade (per second, exponential). */
  const TURN_RATE = 4.5;
  const FADE_RATE = 7;
  /** The longitude facing the viewer at the start: the Atlantic, with Africa and the Americas either side. */
  const START_LON = -20;

  type Rgb = [number, number, number];
  const hex = (h: string): Rgb => {
    const v = h.trim().replace('#', '');
    const n = parseInt(v.length === 3 ? [...v].map((c) => c + c).join('') : v, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const mix = (a: Rgb, b: Rgb, t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;
  /** The signed shortest turn from a to b, in degrees. */
  const turn = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;

  // Drawing focus changes from props into the animation loop without restarting it.
  let target: GlobePart | null = null;
  let wake = () => {};
  $effect(() => {
    target = focus;
    wake();
  });

  onMount(() => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let geo: typeof import('d3-geo') | null = null;
    let groups: [GlobePart | 'x', GeoPermissibleObjects][] = [];
    let projection: GeoProjection;
    let path: GeoPath;
    let sphere: GeoPermissibleObjects = { type: 'Sphere' };
    let graticule: GeoPermissibleObjects;
    let size = 0;
    let frame = 0;
    let last = 0;
    let visible = false;
    let lon = START_LON;
    let lat = IDLE_LAT;
    /** How strongly each part shows its own colour, from 0 (grey) to 1. */
    const weight: Record<string, number> = { af: 1, na: 1, sa: 1, as: 1, eu: 1, oc: 1, x: 0 };
    let colours = palette();

    function palette() {
      const css = getComputedStyle(document.documentElement);
      const dark = document.documentElement.classList.contains('dark');
      // The dark theme dims the tints, as the flat map's CSS filter did.
      const tint = (h: string): Rgb => hex(h).map((v) => v * (dark ? 0.62 : 1)) as Rgb;
      return {
        ocean: css.getPropertyValue('--ocean').trim(),
        line: css.getPropertyValue('--divider').trim(),
        rim: css.getPropertyValue('--border').trim(),
        // Hairline borders like a printed atlas: ink on paper, a light line in the dark theme (black would vanish there).
        border: css.getPropertyValue(dark ? '--coast' : '--ink').trim(),
        off: hex(css.getPropertyValue('--off')),
        tints: Object.fromEntries(Object.entries(TINTS).map(([k, h]) => [k, tint(h)])) as Record<GlobePart, Rgb>,
      };
    }

    function layout(): void {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      size = Math.min(box.width, box.height);
      canvas.width = Math.round(box.width * dpr);
      canvas.height = Math.round(box.height * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      projection?.translate([box.width / 2, box.height / 2]).scale(size / 2 - 1.5);
    }

    function paint(): void {
      if (!geo) return;
      const box = canvas.getBoundingClientRect();
      ctx!.clearRect(0, 0, box.width, box.height);
      projection.rotate([-lon, -lat]);

      ctx!.beginPath();
      path(sphere);
      ctx!.fillStyle = colours.ocean;
      ctx!.fill();

      ctx!.beginPath();
      path(graticule);
      ctx!.strokeStyle = colours.line;
      ctx!.lineWidth = 0.75;
      ctx!.stroke();

      ctx!.lineJoin = 'round';
      ctx!.lineWidth = 0.5;
      ctx!.strokeStyle = colours.border;
      for (const [part, shape] of groups) {
        ctx!.beginPath();
        path(shape);
        ctx!.fillStyle = mix(colours.off, part === 'x' ? colours.off : colours.tints[part], part === 'x' ? 0 : weight[part]);
        ctx!.fill();
        ctx!.stroke();
      }

      ctx!.beginPath();
      path(sphere);
      ctx!.strokeStyle = colours.rim;
      ctx!.lineWidth = 1;
      ctx!.stroke();
    }

    /** Moves the globe and colours one step; true while anything is still changing. */
    function step(dt: number): boolean {
      const still = reduced.matches;
      const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-rate * dt));
      let moving = false;
      if (target) {
        const [tLon, tLat] = CENTRES[target];
        const dLon = turn(lon, tLon);
        const dLat = tLat - lat;
        lon += dLon * ease(TURN_RATE);
        lat += dLat * ease(TURN_RATE);
        moving ||= Math.abs(dLon) > 0.05 || Math.abs(dLat) > 0.05;
      } else {
        if (!still) {
          lon += SPIN * dt;
          moving = true;
        }
        const dLat = IDLE_LAT - lat;
        lat += dLat * ease(TURN_RATE / 2);
        moving ||= Math.abs(dLat) > 0.05;
      }
      lon = ((lon + 540) % 360) - 180;
      for (const part of Object.keys(TINTS)) {
        const goal = !target || target === part ? 1 : 0;
        weight[part] += (goal - weight[part]) * ease(FADE_RATE);
        moving ||= Math.abs(goal - weight[part]) > 0.004;
      }
      return moving;
    }

    function tick(now: number): void {
      frame = 0;
      const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
      last = now;
      const moving = step(dt);
      paint();
      if (moving && visible) frame = requestAnimationFrame(tick);
      else last = 0;
    }

    wake = () => {
      if (!frame && visible && geo) frame = requestAnimationFrame(tick);
    };

    async function load(): Promise<void> {
      const [module, data] = await Promise.all([
        import('d3-geo'),
        fetch(globeUrl).then((r) => (r.ok ? (r.json() as Promise<Record<string, number[][][][]>>) : Promise.reject(new Error('Could not load the globe')))),
      ]);
      geo = module;
      groups = Object.entries(data).map(([part, coordinates]) => [part as GlobePart | 'x', { type: 'MultiPolygon', coordinates }]);
      // Grey land first, so the coloured parts' borders sit on top.
      groups.sort((a, b) => (a[0] === 'x' ? -1 : b[0] === 'x' ? 1 : 0));
      projection = geo.geoOrthographic().clipAngle(90).precision(0.4);
      path = geo.geoPath(projection, ctx!);
      graticule = geo.geoGraticule10();
      layout();
      paint();
      wake();
    }

    const resize = new ResizeObserver(() => {
      layout();
      paint();
    });
    resize.observe(canvas);

    let loading = false;
    const seen = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible && !loading) {
          loading = true;
          load().catch(() => {});
        }
        if (visible) wake();
        else if (frame) {
          cancelAnimationFrame(frame);
          frame = 0;
          last = 0;
        }
      },
      { rootMargin: '200px' },
    );
    seen.observe(canvas);

    // Follow the theme toggle.
    const theme = new MutationObserver(() => {
      colours = palette();
      paint();
    });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    const motion = () => wake();
    reduced.addEventListener('change', motion);

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      seen.disconnect();
      theme.disconnect();
      reduced.removeEventListener('change', motion);
      wake = () => {};
    };
  });
</script>

<canvas bind:this={canvas} aria-hidden="true"></canvas>

<style>
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
