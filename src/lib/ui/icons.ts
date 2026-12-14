/**
 * Small line icons on a 20×20 grid, drawn with a stroke (no fill) so they
 * follow the text color. Shared by the settings window.
 */
export const ICONS = {
  // Settings
  regions: 'M2 5l5-2 6 2 5-2v12l-5 2-6-2-5 2zM7 3v12M13 5v12',
  level: 'M3 16h3v-4H3zM8.5 16h3V8h-3zM14 16h3V4h-3z',
  question: 'M10 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM7.5 7.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.7M10 14.5v.1',
  typing: 'M4 4h12M10 4v12M7 16h6',
  answered: 'M3 10.5l4 4 10-10',
  attempts: 'M15.5 6.5A6.5 6.5 0 1 0 16.5 12M16 2.5v4h-4',
  timer: 'M10 5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM10 8v3.5l2 1.5M8 2h4M10 2v3',
  seconds: 'M6 2h8M6 18h8M7 2c0 5 6 5 6 8s-6 3-6 8M13 2c0 5-6 5-6 8s6 3 6 8',
  miss: 'M4 4l12 12M16 4L4 16',
  view: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM2.5 10h15M10 2.5c-3.5 4-3.5 11 0 15M10 2.5c3.5 4 3.5 11 0 15',
  islands: 'M1.5 16c2.5-1.5 4.5-1.5 7 0s4.5 1.5 7 0M5 13c1-3 3-4.5 6-4.5M11 8.5L8.5 5.5M11 8.5l3-2M11 8.5V4.5',
  theme: 'M10 2a8 8 0 1 0 0 16zM10 2a8 8 0 0 1 0 16',
  sound: 'M3 7.5h3l4-3.5v12l-4-3.5H3zM13.5 7c1.3 1.6 1.3 4.4 0 6M15.8 4.8c2.6 3 2.6 7.4 0 10.4',

  // Choices
  fifty: 'M2.5 16h3v-5h-3z',
  hundred: 'M2.5 16h3v-5h-3zM8.5 16h3V8h-3z',
  all: 'M2.5 16h3v-5h-3zM8.5 16h3V8h-3zM14.5 16h3V4h-3z',
  pointer: 'M5 2.5l10 7.5-4.5 1 2.5 5.5-2.2 1-2.5-5.5L5 15.5z',
  keyboard: 'M2 5h16v10H2zM5 8h1M8 8h1M11 8h1M14 8h1M6 11.5h8',
  exact: 'M4 7.5h12M4 12.5h12',
  loose: 'M3.5 7.5c2-2 4-2 6.5 0s4.5 2 6.5 0M3.5 12.5c2-2 4-2 6.5 0s4.5 2 6.5 0',
  keep: 'M4 4h12v12H4zM4 9h12M4 13h12M8 4v12M12 4v12',
  fade: 'M4 4h12v12H4zM4 4l12 12M4 10l6 6M10 4l6 6',
  one: 'M10 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  two: 'M6.5 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM13.5 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  three: 'M4 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM10 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM16 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  noClock: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 6.5V10l2 1.5M3 3l14 14',
  hourglass: 'M6 2h8M6 18h8M7 2c0 5 6 5 6 8s-6 3-6 8M13 2c0 5-6 5-6 8s6 3 6 8',
  stopwatch: 'M10 5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM10 8v3.5M8 2h4M10 2v3M15 5l1.5-1.5',
  next: 'M3 10h13M11.5 5.5L16 10l-4.5 4.5',
  again: 'M16 10a6 6 0 1 1-1.8-4.3M16 3v4h-4',
  flatMap: 'M2 5l5-2 6 2 5-2v12l-5 2-6-2-5 2zM7 3v12M13 5v12',
  globe: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM2.5 10h15M10 2.5c-3.5 4-3.5 11 0 15M10 2.5c3.5 4 3.5 11 0 15',
  panelOn: 'M2 4h16v12H2zM2 11h6v5M4.5 14c.5-1 1.5-1.5 2.5-1.5',
  panelOff: 'M2 4h16v12H2zM2 2l16 16',
  sun: 'M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6L16 16M4 16l1.4-1.4M14.6 5.4L16 4',
  moon: 'M16 12.5A7 7 0 0 1 7.5 4 7 7 0 1 0 16 12.5z',
  auto: 'M10 2.5a7.5 7.5 0 1 0 0 15zM10 2.5a7.5 7.5 0 0 1 0 15',
  soundOn: 'M3 7.5h3l4-3.5v12l-4-3.5H3zM13.5 7c1.3 1.6 1.3 4.4 0 6M15.8 4.8c2.6 3 2.6 7.4 0 10.4',
  soundOff: 'M3 7.5h3l4-3.5v12l-4-3.5H3zM13 7.5l5 5M18 7.5l-5 5',
  chevron: 'M7 4l6 6-6 6',
} as const;

export type IconName = keyof typeof ICONS;
