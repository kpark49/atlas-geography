/**
 * The one place the app saves and loads data.
 *
 * Every record is stored as { version, data } and read through a schema that
 * supplies defaults and migrates old versions. The backend is async so
 * localStorage can later be swapped for an API without changing callers.
 */

export interface StorageBackend {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export interface Schema<T> {
  key: string;
  version: number;
  defaults(): T;
  /** Turn data saved by an older version into the current shape. */
  migrate?(data: unknown, fromVersion: number): unknown;
  /** Fix values of the right type but out of range (an unknown option, say). */
  validate?(data: T): T;
}

interface Envelope {
  version: number;
  data: unknown;
}

const PREFIX = 'atlas:';

export function localStorageBackend(): StorageBackend {
  const store = (): Storage | null => {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      return null; // Blocked by privacy settings.
    }
  };
  return {
    async get(key) {
      return store()?.getItem(PREFIX + key) ?? null;
    },
    async set(key, value) {
      try {
        store()?.setItem(PREFIX + key, value);
      } catch {
        // Full or blocked: progress just isn't kept.
      }
    },
    async remove(key) {
      store()?.removeItem(PREFIX + key);
    },
    async keys() {
      const s = store();
      if (!s) return [];
      return Array.from({ length: s.length }, (_, i) => s.key(i))
        .filter((k): k is string => k !== null && k.startsWith(PREFIX))
        .map((k) => k.slice(PREFIX.length));
    },
  };
}

export function memoryBackend(): StorageBackend {
  const map = new Map<string, string>();
  return {
    async get(key) {
      return map.get(key) ?? null;
    },
    async set(key, value) {
      map.set(key, value);
    },
    async remove(key) {
      map.delete(key);
    },
    async keys() {
      return [...map.keys()];
    },
  };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Keep only known fields whose type matches the defaults, so bad data can't break the app. */
function sanitize<T>(data: unknown, defaults: T): T {
  if (!isObject(defaults) || !isObject(data)) return defaults;
  const result: Record<string, unknown> = { ...defaults };
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = data[key];
    if (value === undefined) continue;
    if (Array.isArray(fallback) ? Array.isArray(value) : typeof value === typeof fallback && value !== null) {
      result[key] = value;
    }
  }
  return result as T;
}

export interface ExportFile {
  app: 'atlas';
  exportedAt: string;
  records: Record<string, Envelope>;
}

export class Store {
  constructor(private readonly backend: StorageBackend) {}

  async load<T>(schema: Schema<T>): Promise<T> {
    const defaults = schema.defaults();
    try {
      const raw = await this.backend.get(schema.key);
      if (!raw) return defaults;
      const envelope = JSON.parse(raw) as Envelope;
      let data = envelope.data;
      if (envelope.version > schema.version) return defaults; // Saved by a newer app; don't guess.
      if (envelope.version < schema.version && schema.migrate) data = schema.migrate(data, envelope.version);
      const clean = sanitize(data, defaults);
      return schema.validate ? schema.validate(clean) : clean;
    } catch {
      return defaults;
    }
  }

  async save<T>(schema: Schema<T>, data: T): Promise<void> {
    const envelope: Envelope = { version: schema.version, data };
    await this.backend.set(schema.key, JSON.stringify(envelope));
  }

  /** Everything the app has saved, as one JSON file the player can move to another device. */
  async exportAll(): Promise<string> {
    const records: Record<string, Envelope> = {};
    for (const key of await this.backend.keys()) {
      const raw = await this.backend.get(key);
      if (!raw) continue;
      try {
        records[key] = JSON.parse(raw) as Envelope;
      } catch {
        // Skip anything unreadable.
      }
    }
    const file: ExportFile = { app: 'atlas', exportedAt: new Date().toISOString(), records };
    return JSON.stringify(file, null, 2);
  }

  async importAll(json: string): Promise<void> {
    const file = JSON.parse(json) as Partial<ExportFile>;
    if (file.app !== 'atlas' || !isObject(file.records)) throw new Error('This is not an Atlas export file.');
    for (const [key, envelope] of Object.entries(file.records)) {
      if (isObject(envelope) && typeof envelope.version === 'number') {
        await this.backend.set(key, JSON.stringify(envelope));
      }
    }
  }
}

export const store = new Store(localStorageBackend());
