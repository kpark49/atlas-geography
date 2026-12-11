import { describe, expect, it } from 'vitest';
import { memoryBackend, Store, type Schema } from './storage';

interface Prefs {
  theme: string;
  size: number;
}

const v1: Schema<Prefs> = { key: 'prefs', version: 1, defaults: () => ({ theme: 'light', size: 1 }) };

describe('Store', () => {
  it('returns defaults when nothing is saved', async () => {
    expect(await new Store(memoryBackend()).load(v1)).toEqual({ theme: 'light', size: 1 });
  });

  it('round-trips saved data', async () => {
    const store = new Store(memoryBackend());
    await store.save(v1, { theme: 'dark', size: 2 });
    expect(await store.load(v1)).toEqual({ theme: 'dark', size: 2 });
  });

  it('ignores corrupt data and wrongly typed fields', async () => {
    const backend = memoryBackend();
    const store = new Store(backend);
    await backend.set('prefs', 'not json');
    expect(await store.load(v1)).toEqual({ theme: 'light', size: 1 });
    await backend.set('prefs', JSON.stringify({ version: 1, data: { theme: 7, size: 3, extra: true } }));
    expect(await store.load(v1)).toEqual({ theme: 'light', size: 3 });
  });

  it('migrates older versions', async () => {
    const backend = memoryBackend();
    await backend.set('prefs', JSON.stringify({ version: 1, data: { dark: true } }));
    const v2: Schema<Prefs> = {
      ...v1,
      version: 2,
      migrate: (data) => ({ theme: (data as { dark: boolean }).dark ? 'dark' : 'light' }),
    };
    expect(await new Store(backend).load(v2)).toEqual({ theme: 'dark', size: 1 });
  });

  it('exports everything and imports it on another device', async () => {
    const source = new Store(memoryBackend());
    await source.save(v1, { theme: 'dark', size: 5 });
    const file = await source.exportAll();
    const target = new Store(memoryBackend());
    await target.importAll(file);
    expect(await target.load(v1)).toEqual({ theme: 'dark', size: 5 });
    await expect(target.importAll('{"app":"other"}')).rejects.toThrow();
  });
});
