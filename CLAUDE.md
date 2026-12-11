# Atlas

A free, fast, static geography website that teaches the world map as quickly
and efficiently as possible.

Full spec: `docs/spec.md`. Read the relevant section before building a feature.

## Modes
- **Quiz:** highly customizable map quiz (flat map and globe).
- **Learn:** one guided, adaptive mode for beginners (first section: South America).
- **Later:** border-connection game, capitals, flags and others.

## Stack
- **Decided:** SvelteKit 3 + TypeScript with `@sveltejs/adapter-static`, built with
  Vite, hosted on Cloudflare Pages. Every route is prerendered to static HTML in `build/`.
- Routes: `/` (home), `/world-map-quiz`, `/learn` (keyword URLs for SEO; see spec §13).
- SvelteKit 3 notes: config lives in `vite.config.ts` (no `svelte.config.js`).
  Import shared code with subpath imports (`#lib/...`, `#data/...`, defined in
  `package.json` "imports"); `$lib` no longer exists.
- Tests: Vitest (`npm test`), files named `*.test.ts`. Type check: `npm run check`.
- Map data from `world-atlas`, prepared at build time by `scripts/build-map-data.ts`.

## Hard rules
- No backend or accounts for now, but keep both possible later.
- All saving goes through one async storage module (load, save, export, import).
  It uses localStorage with versioned schemas.
- No third-party requests at runtime. Self-host libraries, fonts and map data.
- Load the globe (Three.js) only when the player asks for it.
- Keep code simple and readable: descriptive names, small modules, no globals.
- Map code contains no game logic. The learning engine is pure and unit-tested.
- Country ids are ISO alpha-3.

## Prototypes
`docs/prototype-quiz.html` and `docs/prototype-learn.html` show how things behave.
- Never edit them.
- Port one stage at a time and compare against them.
- If the spec and a prototype disagree, ask before choosing.
- Don't copy their bugs. Known ones:
  - Restarting during the pause after an answer skips a question.
  - Vatican is practically impossible to click.
  - Continents are guessed (Palau ends up in Asia).
  - Hints reveal accented letters.

## Design
Minimalist, paper-white cartography with a matching dark theme.
Source Serif 4 (titles), Inter (text), JetBrains Mono (UI). Sky-blue accent,
square buttons. Color is never the only signal for right or wrong.

## Build order
1. Setup and country data
2. Shared map view
3. Quiz mode
4. Settings and storage
5. Learning mode
6. Globe
7. Audio, theme, responsive polish
8. SEO and deploy

## Ask before assuming
- One canvas map for both modes, or SVG for Learn
- Default sound on or off
- Difficulty levels and hint behavior
- Section list and pass marks

## Working style
- Make small changes, one feature at a time.
- Run the build, type check and tests before calling something done.
- Say when something was only read, not run.
