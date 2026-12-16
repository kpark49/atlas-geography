<script lang="ts">
  // A small globe set in monospace type, turning west to east. Decorative: hidden from
  // screen readers, still under reduced motion, and paused while it is off screen.
  import { onMount } from 'svelte';
  import landMask from '#data/generated/land-mask.json';

  let canvas: HTMLCanvasElement;

  /** Seventy glyphs from empty to dense, so shading reads as a smooth gradient. */
  const RAMP = ' .\'`^",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$';
  /** Earth's axial tilt, so the globe leans the way the real one does. */
  const TILT = (23.4 * Math.PI) / 180;
  /** Degrees of longitude per second: one turn every 40 seconds. */
  const TURN_SPEED = 9;
  /** Where the sun is, in view space (up and to the left, in front). */
  const SUN = normalize([-0.55, 0.45, 0.7]);
  /** The longitude facing the viewer at the start: the Atlantic, with Africa and the Americas either side. */
  const START_LON = -25;
  const FRAME_MS = 1000 / 30;

  const LAND = Uint8Array.from(atob(landMask.bits), (c) => c.charCodeAt(0));

  function normalize(v: number[]): [number, number, number] {
    const n = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / n, v[1] / n, v[2] / n];
  }

  function isLand(lon: number, lat: number): boolean {
    const col = Math.min(landMask.width - 1, Math.max(0, Math.floor(lon + 180)));
    const row = Math.min(landMask.height - 1, Math.max(0, Math.floor(90 - lat)));
    const i = row * landMask.width + col;
    return ((LAND[i >> 3] >> (i & 7)) & 1) === 1;
  }

  onMount(() => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let cols = 0;
    let rows = 0;
    let cell = 0;
    let line = 0;
    let fontSize = 10;
    let glyphs: string[] = [];
    let frame = 0;
    let last = 0;
    let lon0 = START_LON;
    let visible = false;
    let ready = false;

    function layout(): void {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(box.width * dpr);
      canvas.height = Math.round(box.height * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      // About 56 rows across the globe, whatever its size: fine enough to read as an image.
      fontSize = Math.max(3.5, Math.min(9, box.height / 56 / 1.1));
      ctx!.font = `500 ${fontSize}px 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace`;
      cell = ctx!.measureText('M').width;
      line = fontSize * 1.1;
      cols = Math.floor(box.width / cell);
      rows = Math.floor(box.height / line);
      glyphs = new Array(cols * rows).fill(' ');
    }

    function paint(): void {
      const box = canvas.getBoundingClientRect();
      const w = box.width;
      const h = box.height;
      const radius = Math.min(w, h) / 2 - line * 0.6;
      const cx = w / 2;
      const cy = h / 2;
      const ct = Math.cos(TILT);
      const st = Math.sin(TILT);
      glyphs.fill(' ');

      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const k = j * cols + i;
          const x = ((i + 0.5) * cell - cx) / radius;
          const y = (cy - (j + 0.5) * line) / radius;
          const r2 = x * x + y * y;
          if (r2 > 1) continue;
          const z = Math.sqrt(1 - r2);
          // Undo the tilt, then read latitude and longitude off the sphere.
          const yy = y * ct - z * st;
          const zz = y * st + z * ct;
          const lat = (Math.asin(Math.max(-1, Math.min(1, yy))) * 180) / Math.PI;
          let lon = (Math.atan2(x, zz) * 180) / Math.PI + lon0;
          lon = ((((lon + 180) % 360) + 360) % 360) - 180;
          const light = Math.max(0, x * SUN[0] + y * SUN[1] + z * SUN[2]);

          if (isLand(lon, lat)) {
            // Land: one brightness per cell, then the glyph of that density.
            const v = 0.34 + 0.66 * Math.pow(light, 0.7) * (0.8 + 0.2 * z);
            glyphs[k] = RAMP[Math.min(RAMP.length - 1, Math.floor(v * RAMP.length))];
          } else if (nearLine(lat, 1.2) || nearLine(lon, 1.2 / Math.max(0.25, Math.cos((lat * Math.PI) / 180)))) {
            glyphs[k] = '.'; // the 30° graticule
          } else if ((i + j) % 4 === 0) {
            glyphs[k] = '.'; // a sparse ground, just enough to show the sea's round edge
          }
        }
      }

      ctx!.clearRect(0, 0, w, h);
      ctx!.textBaseline = 'top';
      ctx!.fillStyle = getComputedStyle(canvas).color;
      for (let j = 0; j < rows; j++) ctx!.fillText(glyphs.slice(j * cols, (j + 1) * cols).join(''), 0, j * line);
    }

    function nearLine(deg: number, width: number): boolean {
      const m = (((deg % 30) + 30) % 30);
      return Math.min(m, 30 - m) < width / 2;
    }

    function tick(now: number): void {
      frame = requestAnimationFrame(tick);
      if (!last) last = now;
      const dt = now - last;
      if (dt < FRAME_MS) return;
      last = now;
      lon0 -= (TURN_SPEED * dt) / 1000; // the surface moves east, as seen from space
      paint();
    }

    function update(): void {
      cancelAnimationFrame(frame);
      last = 0;
      if (!ready) return;
      paint();
      if (visible && !reduced.matches) frame = requestAnimationFrame(tick);
    }

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    const ro = new ResizeObserver(() => {
      if (!ready) return;
      layout();
      paint();
    });

    // Measure the glyphs only once the site's mono font has loaded.
    void document.fonts.load(`500 10px 'JetBrains Mono'`).finally(() => {
      ready = true;
      layout();
      update();
    });
    io.observe(canvas);
    ro.observe(canvas);
    reduced.addEventListener('change', update);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      ro.disconnect();
      reduced.removeEventListener('change', update);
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
