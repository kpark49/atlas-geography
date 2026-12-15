/**
 * Country flags: one SVG per playable country in src/data/flags/, copied
 * from the flag-icons package by scripts/copy-flags.ts and bundled with the
 * site. Each is fetched only when it is first shown.
 */

const FLAGS = import.meta.glob<string>('../data/flags/*.svg', { query: '?url', import: 'default' });

/** Flag URL loaders by country id. */
const LOADERS = new Map(Object.entries(FLAGS).map(([path, load]) => [path.slice(path.lastIndexOf('/') + 1, -4), load]));

const loaded = new Map<string, Promise<string | null>>();

/** A country's flag, as a URL to show: decoded already, so it appears the moment it's used. Null if it has none or it failed to load. */
export function loadFlag(id: string): Promise<string | null> {
  let flag = loaded.get(id);
  if (!flag) {
    const load = LOADERS.get(id);
    flag = load
      ? load().then(async (url) => {
          const image = new Image();
          image.src = url;
          await image.decode().catch(() => {});
          return url;
        })
      : Promise.resolve(null);
    flag = flag.catch(() => null);
    loaded.set(id, flag);
  }
  return flag;
}

export const hasFlag = (id: string): boolean => LOADERS.has(id);
