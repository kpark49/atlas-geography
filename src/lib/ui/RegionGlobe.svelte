<script lang="ts" module>
  /** The parts of the world the globe can turn to, by the colour group they are drawn in. */
  export type GlobePart = 'af' | 'na' | 'sa' | 'as' | 'eu' | 'oc';
</script>

<script lang="ts">
  // The home page's globe: each continent in its own colour, turning slowly. When a part
  // of the world is focused, it turns to face it and the rest of the land fades to grey.
  // It can be dragged round (with a little momentum), and clicking a continent opens its
  // link. Hidden from screen readers, since the list beside it carries the same links;
  // paused off screen, and still under reduced motion.
  import { onMount } from 'svelte';
  import globeUrl from '#data/generated/home-globe.json?url';
  import type { GeoPath, GeoPermissibleObjects, GeoProjection } from 'd3-geo';
  import { shiftRgb, TONE_STEPS, type Rgb } from '#lib/map/tones.ts';

  let {
    focus = null,
    links = {},
    onpoint,
  }: {
    /** The part of the world to turn to and highlight (from the list beside it). */
    focus?: GlobePart | null;
    /** Where clicking each continent goes. */
    links?: Partial<Record<GlobePart, string>>;
    /** Told which continent the pointer is over on the globe, or null. */
    onpoint?: (part: GlobePart | null) => void;
  } = $props();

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
  /** How far each country steps lighter or darker than its neighbors (OKLab lightness), so borders read within a continent. */
  const SHADE = 0.03;
  /** Degrees of longitude per second while idle: one turn a minute. */
  const SPIN = 6;
  /** The latitude facing the viewer while idle, so the northern continents read well. */
  const IDLE_LAT = 18;
  /** How quickly the globe turns to a focused part, and colours fade (per second, exponential). */
  const TURN_RATE = 4.5;
  const FADE_RATE = 7;
  /** The longitude facing the viewer at the start: the Atlantic, with Africa and the Americas either side. */
  const START_LON = -20;
  /** A press that moves less than this (px) is a click, not a drag. */
  const CLICK_SLOP = 5;
  /** How far the globe may tip north or south when dragged (degrees). */
  const MAX_LAT = 70;
  /** How quickly a flung globe slows down (per second, exponential). */
  const FRICTION = 2.5;
  /** The fastest a fling can turn the globe (degrees per second). */
  const MAX_FLING = 240;

  const hex = (h: string): Rgb => {
    const v = h.trim().replace('#', '');
    const n = parseInt(v.length === 3 ? [...v].map((c) => c + c).join('') : v, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => v + (b[i] - v) * t) as Rgb;
  const css = (c: Rgb) => `rgb(${c.map(Math.round).join(',')})`;
  /** The signed shortest turn from a to b, in degrees. */
  const turn = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;

  // Drawing focus changes from props into the animation loop without restarting it.
  let target: GlobePart | null = null;
  let wake = () => {};
  $effect(() => {
    target = focus;
    wake();
  });

  /** The continent under the pointer, which the canvas shows with a pointer cursor. */
  let pointed = $state<GlobePart | null>(null);
  let dragging = $state(false);

  onMount(() => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let geo: typeof import('d3-geo') | null = null;
    /** Land by colour group (a continent, 'x' for other territories, 'ice' for Greenland and Antarctica) and shade tone. */
    let groups: [GlobePart | 'x' | 'ice', number, GeoPermissibleObjects][] = [];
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
    /** The pointer's press, while one is down: where it started and the globe's angle then. */
    let press: { id: number; x: number; y: number; lon: number; lat: number; moved: boolean } | null = null;
    /** Spin left from a fling, in degrees per second, and whether the pointer is resting on the globe. */
    let fling = { lon: 0, lat: 0 };
    let trail: { t: number; lon: number; lat: number }[] = [];
    let over = false;
    /** How strongly each part shows its own colour, from 0 (grey) to 1. */
    const weight: Record<string, number> = { af: 1, na: 1, sa: 1, as: 1, eu: 1, oc: 1, x: 0, ice: 1 };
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
        // Greenland and Antarctica as ice in the dark theme; grey like other territories in the light one.
        ice: dark ? hex(css.getPropertyValue('--globe-ice')) : hex(css.getPropertyValue('--off')),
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
      for (const [part, tone, shape] of groups) {
        ctx!.beginPath();
        path(shape);
        if (part === 'ice') ctx!.fillStyle = css(mix(colours.off, colours.ice, weight.ice));
        else {
          const base = part === 'x' ? colours.off : mix(colours.off, colours.tints[part], weight[part]);
          ctx!.fillStyle = css(shiftRgb(base, (TONE_STEPS[tone] ?? 0) * SHADE));
        }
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
      if (press) {
        // The pointer holds the globe.
        moving = false;
      } else if (Math.hypot(fling.lon, fling.lat) > 1 && !still) {
        lon += fling.lon * dt;
        lat = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat + fling.lat * dt));
        const slow = Math.exp(-FRICTION * dt);
        fling.lon *= slow;
        fling.lat *= slow;
        moving = true;
      } else if (target) {
        const [tLon, tLat] = CENTRES[target];
        const dLon = turn(lon, tLon);
        const dLat = tLat - lat;
        lon += dLon * ease(TURN_RATE);
        lat += dLat * ease(TURN_RATE);
        moving ||= Math.abs(dLon) > 0.05 || Math.abs(dLat) > 0.05;
      } else if (over) {
        // Resting on the globe holds it still, so a continent is easy to click.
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
      // The ice belongs to no continent, so it greys out whenever one is lit.
      for (const part of [...Object.keys(TINTS), 'ice']) {
        const lit = target ?? pointed;
        const goal = !lit || lit === part ? 1 : 0;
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


    /** The continent at a point on the canvas, or null for sea, space or land that is not a quiz country. */
    function partAt(x: number, y: number): GlobePart | null {
      if (!geo) return null;
      const box = canvas.getBoundingClientRect();
      const dx = x - box.width / 2;
      const dy = y - box.height / 2;
      if (Math.hypot(dx, dy) > projection.scale()) return null;
      const at = projection.invert?.([x, y]);
      if (!at) return null;
      for (const [part, , shape] of groups) if (part !== 'x' && part !== 'ice' && geo.geoContains(shape, at)) return part;
      return null;
    }

    function local(e: PointerEvent): [number, number] {
      const box = canvas.getBoundingClientRect();
      return [e.clientX - box.left, e.clientY - box.top];
    }

    function setPointed(part: GlobePart | null): void {
      if (part === pointed) return;
      pointed = part;
      onpoint?.(part);
      wake();
    }

    function onDown(e: PointerEvent): void {
      if (!geo || e.button !== 0) return;
      const [x, y] = local(e);
      press = { id: e.pointerId, x, y, lon, lat, moved: false };
      fling = { lon: 0, lat: 0 };
      trail = [{ t: e.timeStamp, lon, lat }];
      // Hold on to the pointer from the start, so its release is seen even off the globe.
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Not a live pointer; the window listener below still ends the press.
      }
    }

    function onMove(e: PointerEvent): void {
      const [x, y] = local(e);
      if (press && e.pointerId === press.id) {
        // A mouse moving with no button down was released somewhere we did not hear: let go.
        if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
          release();
          return;
        }
        if (!press.moved && Math.hypot(x - press.x, y - press.y) < CLICK_SLOP) return;
        if (!press.moved) {
          press.moved = true;
          dragging = true;
          setPointed(null);
        }
        // Turn so the point under the pointer follows it: one radius of travel is about 57°.
        const perPixel = 180 / Math.PI / projection.scale();
        lon = press.lon - (x - press.x) * perPixel;
        lat = Math.max(-MAX_LAT, Math.min(MAX_LAT, press.lat + (y - press.y) * perPixel));
        trail.push({ t: e.timeStamp, lon, lat });
        while (trail.length > 2 && e.timeStamp - trail[0].t > 100) trail.shift();
        paint();
        return;
      }
      if (e.pointerType === 'mouse') setPointed(partAt(x, y));
    }

    function onUp(e: PointerEvent): void {
      if (!press || e.pointerId !== press.id) return;
      const wasDrag = press.moved;
      press = null;
      dragging = false;
      if (wasDrag) {
        // Keep the drag's speed over its last tenth of a second, so the globe can be flung.
        const first = trail[0];
        const lastPoint = trail[trail.length - 1];
        const seconds = (lastPoint.t - first.t) / 1000;
        if (seconds > 0.01 && e.timeStamp - lastPoint.t < 80) {
          const cap = (v: number) => Math.max(-MAX_FLING, Math.min(MAX_FLING, v));
          // A fling mostly turns the globe; tipping it north or south is damped so it stays upright.
          fling = { lon: cap(turn(first.lon, lastPoint.lon) / seconds), lat: cap((lastPoint.lat - first.lat) / seconds) * 0.4 };
        }
        wake();
        return;
      }
      const [x, y] = local(e);
      const part = partAt(x, y);
      const href = part && links[part];
      if (href) window.location.assign(href);
    }

    /** Ends a press without treating it as a click. */
    function release(): void {
      if (!press) return;
      press = null;
      dragging = false;
      wake();
    }

    function onCancel(): void {
      release();
    }

    /** A release anywhere else on the page (or a lost capture) also ends the press. */
    function onWindowUp(e: PointerEvent): void {
      if (press && e.pointerId === press.id && e.target !== canvas) release();
    }

    function onEnter(): void {
      over = true;
    }

    function onLeave(): void {
      over = false;
      setPointed(null);
      wake();
    }

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onCancel);
    canvas.addEventListener('pointerenter', onEnter);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('lostpointercapture', onCancel);
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
    window.addEventListener('blur', release);

    async function load(): Promise<void> {
      const [module, data] = await Promise.all([
        import('d3-geo'),
        fetch(globeUrl).then((r) => (r.ok ? (r.json() as Promise<Record<string, number[][][][]>>) : Promise.reject(new Error('Could not load the globe')))),
      ]);
      geo = module;
      // Keys are a colour group and a shade tone, e.g. 'af/2' (the ice has no tone).
      groups = Object.entries(data).map(([key, coordinates]) => {
        const [part, tone] = key.split('/');
        return [part as GlobePart | 'x' | 'ice', Number(tone ?? 0), { type: 'MultiPolygon', coordinates }];
      });
      // Grey land and ice first, so the coloured parts' borders sit on top.
      const under = (part: string) => (part === 'x' || part === 'ice' ? 0 : 1);
      groups.sort((a, b) => under(a[0]) - under(b[0]));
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
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onCancel);
      canvas.removeEventListener('pointerenter', onEnter);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('lostpointercapture', onCancel);
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowUp);
      window.removeEventListener('blur', release);
      wake = () => {};
    };
  });
</script>

<canvas bind:this={canvas} class:pointed class:dragging aria-hidden="true"></canvas>

<style>
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: grab;
    /* Sideways swipes turn the globe; up and down still scroll the page. */
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }
  canvas.pointed {
    cursor: pointer;
  }
  canvas.dragging {
    cursor: grabbing;
  }
</style>
