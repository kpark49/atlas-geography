# Atlas: project instructions

## 1. What this is
I'm building Atlas, a free geography website (domain leaning:
atlasgeography.com; tagline: "Learn the map. Master the map.").
Goal: teach world geography as quickly and efficiently as possible.
In this Project, help me plan, design, write content, and debug. The
code is written separately with Claude Code in VS Code, so when I
need code changes, help me write clear, small prompts for it.

## 2. Hard constraints
- Hosted completely free (Cloudflare Pages) and very fast.
- Static today: no backend, no accounts. A backend with logins must
  be possible later, so all saving goes through one storage module
  with an async interface (load, save, export, import). Today it
  uses localStorage; later it could call an API without changing
  the rest of the app.
- Progress and settings persist in localStorage using versioned
  schemas, plus export/import so players can move devices.
- Nothing loads from a third-party CDN at runtime: libraries, fonts
  and map data are all bundled and self-hosted.
- I want full control of the code. Keep it simple and readable:
  descriptive names, small modules, no global variables.

## 3. Product
1. Quiz mode: highly customizable map quiz for people who want to
   quiz themselves exactly how they like.
2. Learning mode: ONE guided, endless, adaptive mode for beginners
   (diagnostic, then lessons, then progressively harder questions).
3. Later modes: connect two countries by land borders in the fewest
   steps; least populated country starting with M; pin a country
   that was part of the Mongol Empire; capitals and flags.
Planned later: more sections of learning content, flags, capitals,
spelling tolerance, presets, a "reset to original" button.

## 4. Reference prototypes (source of truth for behavior)
- docs/prototype-quiz.html: working single-file quiz (canvas map,
  Three.js globe, ripples, audio, dark theme).
- docs/prototype-learn.html: working single-file learning mode,
  South America only (SVG map, d3 zoom).
- docs/mockup-quiz.png: screenshot of the quiz UI.
Rules: never edit the prototypes. Port behavior faithfully, one
stage at a time, and compare against the prototype after each stage.
Sections 5 and 6 describe what the prototypes do. Where this
document and a prototype disagree, tell me before choosing.

## 5. Quiz mode: behavior to preserve
Map data preparation (done once at build time, not in the browser):
- Source: world-atlas countries-50m TopoJSON.
- Merge Somaliland into Somalia and N. Cyprus into Cyprus.
- Add Tuvalu as a circle (center 178.7E, 8S, radius 0.9 degrees),
  because the 50m data lacks it. Kiribati's label point is overridden
  to [173, 1.4].
- Projection: d3.geoNaturalEarth1 rotated 11 degrees so the map's
  cut is at 169W, keeping Pacific island countries on the east side.
  Fitted to a 1000x500 space.
- Remove artificial edges along the 180-degree meridian and at the
  poles from border and coastline meshes.
- Playable set: 193 UN members plus Vatican, Palestine, Taiwan and
  Kosovo. All other territories (the NOT_COUNTRIES list in the
  prototype, e.g. Greenland, Puerto Rico, Hong Kong, W. Sahara,
  Antarctica) are drawn but not clickable. Store this as a
  playable flag in the country data.
- Three detail levels via topojson-simplify with minimum weights
  2e-5, 3e-6 and 0 (full). Never simplify away small features:
  keep arcs of any country with area under 0.001 steradians and of
  any polygon part under 2e-4 steradians. If simplification inverts
  a feature (area over 2*pi), fall back to its original geometry.
- Runtime picks the detail level by zoom: coarse below 2.6x, medium
  below 6x, full above.
- Precompute per country: id, name, short name, continent, centroid,
  bounding box, area (steradians), and centroids of its parts (for
  playable countries with area 0.0006 or less, used for snapping).

Rendering and controls:
- Flat map: canvas with Path2D built from precomputed path strings.
  Layers: map canvas, globe canvas, effects canvas, and an input
  layer. N/S/E/W markers around the map.
- Zoom: cursor-anchored wheel zoom from 1x to 12x with smoothing
  (about 22% easing per frame), drag to pan, pan clamped so the map
  can't leave the screen.
- Globe: Three.js, loaded only when the player picks GLOBE. Sphere
  textured from an equirectangular canvas (up to 4096 wide, limited
  by the GPU), a transparent overlay mesh for hover highlight, a
  back-faced rim sphere, camera field of view 30. Drag rotates
  (latitude clamped to 85 degrees), wheel zooms (camera distance 2.2
  to 9). N/S/E/W markers follow the globe's orientation.
- Picking: bounding-box prefilter, then d3.geoContains. On the flat
  map, test the point against the sphere outline first, then invert
  the projection. On the globe, raycast to the sphere and convert to
  longitude/latitude. Snap: any small country's part centroid within
  14 screen pixels of the click counts as a hit. Non-playable
  territories and ocean return no country.
- Hover highlight on the country under the cursor (not on touch).

Gameplay:
- Pool = playable countries in the chosen region, filtered by LEVEL,
  shuffled each round. Header shows "CLICK ON", the target's short
  name (e.g. "Bosnia and Herz."), and "n / N".
- LEVEL (EASY / NORM / HARD) filters the pool by country area:
  Easy above 0.004 steradians, Norm above 0.0005, Hard everything.
- REGION: All, Africa, Asia, Europe, N. America, S. America, Oceania.
- HINTS ON shows the first letter, blanks for the rest, and the
  continent in the header.
- Click on a country that is not the target and not playable, or in
  the ocean: neutral ripple, nothing counted.
- Correct: country fills green (kept for the rest of the round),
  chime, ripple with label "checkmark Name", ticker line in green.
  Score and streak go up; best streak updates.
- Wrong: streak resets; the TARGET fills red (red marks countries
  you missed); buzz; a "cross clicked-country" ripple at the click
  and a green "arrow target" ripple at the target 350ms later;
  ticker line "cross clicked -> target" in red.
- Next question 1.7 seconds after any answer. Input is locked
  during that time. When the pool is empty: "Round complete" with
  the final score and a restart prompt.
- Changing REGION or LEVEL, or pressing RESTART ROUND, starts a new
  round. Score counts correct / answered.
- Audio (Web Audio, synthesized, no files): correct = 784 Hz plus
  1175 Hz sine; wrong = 196 Hz plus 147 Hz triangle. SOUND on/off.
- Ripples expand rings with fading opacity; label boxes sit near
  the click and fade.

UI layout (see the mockup):
- Top-left: "Atlas" wordmark (serif) and a ticker of the last 6
  answers, newest on top, opacity falling about 17% per line.
- Top-center: "CLICK ON" label, target name in a large serif,
  progress counter.
- Top-right card "QUIZ & OPTIONS" (about 240px wide, thin black
  border) with HIDE/SHOW. Rows: VIEW (MAP | GLOBE), REGION,
  LEVEL, HINTS, THEME, AUDIO. Below a divider: SCORE, STREAK, BEST,
  then RESTART ROUND. Selected controls use the sky-blue color.
- Extra options (question count, timer, lives, click vs type,
  multiple choice, small countries, retry misses, fill/color
  options, reset to original) go in a collapsible MORE OPTIONS
  section so the default card stays minimal.
- Responsive: at 900px wide or less the card moves to the bottom
  right; at 640px or less it starts hidden. The card must never
  cover the map or markers (reserve space for it).

## 6. Learning mode: behavior to preserve
Structure:
- Content is organized into sections (the prototype has one:
  South America, 12 countries in teaching order: Brazil, Argentina,
  Chile, Uruguay, Paraguay, Bolivia, Peru, Ecuador, Colombia,
  Venezuela, Guyana, Suriname). Teaching order starts with big
  anchor countries, then walks neighbor to neighbor.
- Each country has a mnemonic (1-2 sentences) and optional
  label nudge. Confusable pairs have a short "tell them apart" tip.
  Move the 12 mnemonics and 6 pair tips from the prototype, then
  fact-check them.

Engine (pure logic, no DOM):
- Per-country record: level 0-3 (0 new, 1 introduced, 2 known,
  3 strong), due (a question counter), streak, misses, named
  (typed correctly without hints).
- A global counter n increases by 1 after every answered question.
- Spacing after a correct answer: due = n + GAPS[min(streak, 4)],
  GAPS = [2, 4, 8, 16, 32].
- Correct without hints: level +1 (max 3), streak +1.
  Correct with hints: level unchanged, due = n + 2.
  Wrong: level -1 (min 1), streak = 0, misses +1, due = n + 2.
- choose(): the country due soonest (due at or before n) among
  seen ones, excluding the one just asked; otherwise a new country
  if fewer than 3 are at level 1; otherwise the soonest-due seen
  country.
- Question type by level: 0 = lesson, 1 = pick from three,
  2 = click it, 3 = type it.

Question types:
- Lesson (level 0): highlight the country, zoom close but keep
  neighbors in view, label it and its already-seen neighbors, show
  the mnemonic and "Borders ...", button "Got it" (sets level 1,
  due n + 1).
- Pick from three (level 1): the target plus two decoys, preferring
  its neighbors, highlighted in blue; only those three are
  clickable. Hint shows the mnemonic. Wrong answer shows the pair
  tip if one exists, otherwise the mnemonic.
- Click it (level 2): all section countries clickable. Hint 1 lists
  its neighbors; hint 2 shows the mnemonic. "I don't know" button.
- Type it (level 3): text input, Enter or Check. Normalize by
  removing diacritics and non-letters and lowercasing. Accept an
  exact match, or an edit distance of 1 or less. Hint 1 shows the
  first letter; hint 2 shows the first three letters and the length.
  A correct, hint-free answer marks the country as named.
- After an answer: map zooms out to the whole section, correct
  country green, wrong pick red, labels shown. Correct answers
  advance after 1.1 seconds; wrong ones show an explanation and a
  Continue button.

Diagnostic (first visit):
- 12 click questions in random order with a "No idea" button. Known
  countries start at level 2 (streak 1, due n + 6 + number known).
  Unknown ones stay at level 0. Then a results screen. "Skip to
  lessons" is also offered. The progress card hides country names
  until the diagnostic is done, so it doesn't give answers away.

Final check and completion:
- Offered once when every country in the section is level 3. 12
  click questions; pass mark 11 of 12 (about 90%). On pass: missed
  ones return to level 1, others become level 3 with spread-out
  review dates; section marked done. On fail: missed return to
  level 1, others below level 2 are raised to 2. The player can
  also start the final check any time from the progress card.
- Completion screen: score, missed list, count of names mastered by
  typing, "Next section" and "Keep practicing".
- Returning players see "Welcome back" and a Continue button.

UI and map behavior:
- Full-bleed ocean-colored background; countries outside the
  current section are drawn muted; section countries are white with
  a hover color. A top fade gradient keeps header text readable.
- Header: small kicker, serif title, 15px explanatory paragraph.
  Bottom-center button bar; the primary button is solid black and
  Enter triggers it.
- Top-right progress card (about 220px): "n / 12 strong" with
  HIDE, per-country rows with 3 pips and a star for typed names,
  "Take final check", Dark and Start over buttons.
- Small islands/specks inside a country are left out so the picture
  stays calm. Labels have a halo stroke so they stay readable.
- d3-zoom-like behavior: scale 0.8x to 60x, animated fly-to in
  900ms. The free area for the map excludes the header and bar.
- Layout holds at 900px wide or less (header lower, card narrower).

## 7. Shared design system
- Style: minimalist, paper-white architectural cartography.
- Type: Source Serif 4 (wordmark, target names, learning titles),
  Inter (small letter-spaced labels, paragraphs), JetBrains Mono
  (all UI: uppercase, letter-spaced, 11px). Fonts are self-hosted.
- Colors (light): page #fafafa, ink #0f172a, UI border #94a3b8,
  divider #e2e8f0, accent sky blue #0284c7. The full light and dark
  palettes live in the THEMES object of the quiz prototype and the
  CSS variables of the learning prototype; keep one shared token
  file. Correct = green, wrong = red, soft and muted.
- Dark theme is a full alternate palette (page #1a2233). THEME
  setting is shared by both modes and persisted.
- Buttons: thin border, uppercase mono, no rounded corners; selected
  state uses sky blue; primary action is solid black.
- Color is never the only signal: correct and wrong also use text
  labels (checkmark and cross) in the ticker, ripples and labels.

## 8. Architecture and stack
- Svelte with TypeScript, bundled by Vite. I'm leaning toward
  SvelteKit with adapter-static so each route (/world-map-quiz,
  /learn, /border-game) is prerendered to real HTML for SEO
  (confirm before building).
- Libraries come from npm: d3 modules (d3-geo, d3-array), topojson-client,
  topojson-simplify, three (lazy-loaded), world-atlas, font packages.
- Build step: scripts/build-map-data.ts runs the data preparation in
  section 5 and writes generated files to src/data/generated/
  (committed). The browser does no simplification.
- Folders:
  data/ (countries.json, generated map data), map/ (renderer,
  picking, zoom, globe), games/ (GameMode implementations),
  learning/ (engine, scheduling, content loading), content/
  (section files), state/ (settings, storage, migrations), ui/
  (Svelte components), audio/.
- One shared MapView API used by both modes: set fills by country
  id, set muted/clickable sets, set labels, fly to a bounding box,
  hover/click events, theme. (Proposed: implement it on canvas,
  extended with the features the SVG learning prototype needs;
  confirm before building.)
- Map code never contains game logic. Every game mode implements a
  shared GameMode interface. The learning engine is pure functions
  and unit-tested.
- Country ids are ISO alpha-3 (mapped from the numeric ids in
  world-atlas). countries.json fields: id, full name, short display
  name, accepted answer variants, continent (explicit, never
  guessed), neighbors (checked by hand), playable flag, capital and
  flag data later.

## 9. Data and storage
- QuizSettings (one object): mode, region, level, hints, theme,
  sound, plus the later options in section 5.
- Learning progress keyed by country id:
  { version: 1, countries: { BRA: { level, due, streak, misses,
  named, confused: { ARG: 2 } } }, sections: { "south-america":
  { tested, offered, done } }, counter: n }
  "confused" records which wrong country the player clicked, to
  target decoys and tips. Add a timestamp later so reviews can come
  due across days.
- Quiz stats: best streak, games played, history.
- Storage module: async load/save/export/import, a version field on
  every schema, and migration functions. Export produces one JSON
  file containing everything.

## 10. Content guidelines
- Section sizes: 8 to 14 countries. Draft list (confirm): South
  America; Central America and Mexico; Caribbean; Western Europe;
  Northern Europe; Southern Europe; Eastern Europe; North Africa;
  West Africa; Central Africa; East Africa; Southern Africa; Middle
  East; Central Asia; South Asia; East Asia; Southeast Asia;
  Oceania; plus the US/Canada.
- Mnemonics: one or two sentences, vivid, geographically anchoring
  (shape, neighbor, coast, landlocked), accurate and checkable.
  Verify every factual claim before it ships; mark uncertain ones.
  Avoid stereotypes. Tone: clear and a little witty, never silly.
- Every section needs: teaching order, mnemonics, confusable-pair
  tips, label nudges for crowded areas.

## 11. Known gaps to fix in the port
- Persist all QuizSettings and best streak (the prototype saves only
  the theme).
- Card must not cover the map or the E marker.
- Explicit continents instead of the guessed rules in the quiz
  prototype (decide Russia, Turkey, the Caucasus, Cyprus).
- Remove all CDN loads; precompute simplification; lazy-load the
  globe; readable names and modules instead of one- and
  two-letter globals.
- Learning: key progress by country id; add a version; track
  confusions; time-based review dates; fix the wording when a
  player types a different country's name; compute neighbors for
  all countries, not just the section.
- The SVG learning map draws every country at 50m detail; limit
  full detail to the current section or use the shared renderer.

## 12. Build stages
1. Project setup, data preparation script, country data.
2. Shared MapView on canvas with zoom, pick, hover.
3. Quiz game mode and options card.
4. Settings and storage module.
5. Learning engine (with tests), then the learning screens.
6. Lazy-loaded globe.
7. Audio, theme, responsive polish.
8. SEO pages, deploy, performance check.
After each stage: compare with the prototype, run the checks, commit.

## 13. SEO
Distinctive brand with keywords in title tags, headings and URLs.
Title idea: "Atlas – Free Geography Quiz & Learning Game". Meta
description idea: "Learn and test world geography with customizable
map quizzes, a guided learning mode, and a daily challenge. Free, no
account needed." Separate pages per topic (/world-map-quiz,
/capitals-quiz, /border-game), each with its own title and
description.

## 14. Quality targets
- No third-party requests at runtime; the globe code loads only on
  demand; aim for a mobile Lighthouse performance score of 90+.
- Keyboard-friendly controls, visible focus, reduced-motion support
  for ripples and animated zoom, a sound toggle that is easy to find
  (confirm sound default).
- Unit tests for the learning engine, scheduling, answer matching,
  picking, and storage migrations.

## 15. Open decisions (ask me before assuming)
- SvelteKit vs a plain Vite single page.
- One shared canvas MapView vs keeping SVG for learning.
- Exact LEVEL presets beyond the pool filter, and what hints do
  beyond the first-letter display.
- Final section list and order; pass mark per section.
- Default sound on or off.

## 16. How I want you to respond
- Show steps and explain reasoning clearly, including limits and
  assumptions.
- Use diagrams or simple visuals when they help.
- Prefer small, one-feature-at-a-time plans.
- When you write prompts for Claude Code, keep them small and name
  the files and prototype behaviors involved.
- Tell me when a decision should be added to CLAUDE.md.
- Say plainly when you've only read code and not run it.
- Point out problems and tradeoffs honestly, even in my ideas.