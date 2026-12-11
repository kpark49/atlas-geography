# Atlas

A free, fast geography website that teaches the world map as quickly and
efficiently as possible. Tagline: "Learn the map. Master the map."

- **Quiz** (`/world-map-quiz`): a highly customizable map quiz, flat map and globe.
- **Learn** (`/learn`): one guided, adaptive mode for beginners.
- **Later:** border-connection game, capitals, flags and more.

## The references
The two prototypes are the guide for how Atlas should look, feel and behave:

- `docs/prototype-quiz.html`: the quiz (canvas map, Three.js globe, island
  panels, ripples, audio, light and dark themes).
- `docs/prototype-learn.html`: learning mode for South America (diagnostic,
  lessons, spaced review, final check).

They are rough single-file sketches, not code to port line by line. Match their
behavior and spirit, then build it properly: readable code, sensible structure,
and improvements wherever they help. Don't edit them. Don't carry over their
known bugs:
- Restarting during the pause after an answer skips a question.
- Vatican is practically impossible to click.
- Continents are guessed from coordinates (Palau ends up in Asia).
- Hints reveal accented letters.

`docs/spec.md` holds earlier planning notes. It's useful background, not a rulebook.

## Fixed constraints
These come from how the site is hosted and where it's headed:
- Static site on Cloudflare Pages: free and fast. No backend or accounts yet.
- Keep a backend possible later: route all saving through one place, so
  localStorage can be swapped for an API without touching the rest of the app.
- No third-party requests at runtime. Bundle or self-host libraries, fonts and
  map data.

Everything else (architecture, folder layout, libraries, rendering approach,
data formats, design details) is Claude's call. Choose what makes the site
fast, maintainable and good to use, and explain notable choices briefly.
Check with the owner before changes to product direction, such as dropping a
prototype feature or changing which places count as countries.

## Countries (decided by the owner)
- Playable: the 193 UN members plus Palestine, Vatican City, Taiwan and Kosovo
  (197 in all). Every other territory (Greenland, Puerto Rico, Western Sahara,
  Antarctica and so on) is drawn but not clickable.
- Merged into one country: Somaliland into Somalia, N. Cyprus into Cyprus,
  Hong Kong and Macao into China, Siachen Glacier into India.
- Other borders stay as `world-atlas` draws them (de facto lines), including
  Crimea and the Golan Heights.
- `world-atlas` lacks Tuvalu: add it as a small circle. Kosovo has no numeric
  id in the data: use `XKX`.
- Display names are the familiar English ones, e.g. "Turkey" (not "Türkiye"),
  "North Macedonia", "Eswatini". Accept common alternatives as typed answers.

## Design direction
Minimalist, paper-white cartography with a matching dark theme, as in the
prototypes: serif titles, small mono UI labels, a sky-blue accent, square
buttons. Right and wrong are never shown by color alone.

## Project facts
- SvelteKit 3 + TypeScript with `@sveltejs/adapter-static`; every route is
  prerendered to `build/`.
- SvelteKit 3 differs from older docs: config lives in `vite.config.ts` (there
  is no `svelte.config.js`), and `$lib` is gone. Use the subpath imports in
  `package.json` (`#lib/...`, `#data/...`).
- Commands: `npm run dev`, `npm run build`, `npm run check` (types),
  `npm test` (Vitest, `*.test.ts`).
- Deploys: Cloudflare Pages project `atlas-geography`, live at
  `https://atlas-geography-4t7.pages.dev`. Every push to `main` deploys;
  other branches get preview URLs. The build runs `npm run build` with
  `NODE_VERSION=24`, because SvelteKit 3 needs Node 22.17 or newer. There is
  no Cloudflare Worker for this repo: don't create one.

## Working style
- Before calling something done, run the build, type check and tests, and
  check the result in a browser when it's visual.
- Say plainly what was verified and what was only read.
