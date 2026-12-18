/*
 * localStorage and sessionStorage that never throw.
 *
 * Reading `window.localStorage` throws a SecurityError when the visitor blocks site data ("Block third-party cookies and
 * site data" on Chrome for Android: TSB-CORE-W, TSB-CORE-X), and some in-app WebViews give `null` (Android WebView
 * without DOM storage: YGFLIEGE-CORE-3, "Cannot read properties of null (reading 'getItem')"). `setItem` can also throw
 * when the quota is full. Either way the page broke (the menu's mount hook, the sign-in check).
 *
 * `safeLocalStorage()` / `safeSessionStorage()` use the browser's storage when it works and fall back to a store kept in
 * memory for this page otherwise: the visitor keeps a working page, only without persistence across reloads. On the
 * server there is no storage: reads give null and writes are dropped (nothing is shared between requests).
 */

type StorageKind = 'localStorage' | 'sessionStorage'

/** A `Storage` kept in memory, for a browser that has none; `has` tells a stored empty value from no value. */
export class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>();
  [name: string]: unknown

  get length(): number {
    return this.items.size
  }

  clear(): void {
    this.items.clear()
  }

  getItem(key: string): string | null {
    return this.items.get(key) ?? null
  }

  key(index: number): string | null {
    return [...this.items.keys()][index] ?? null
  }

  removeItem(key: string): void {
    this.items.delete(key)
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value)
  }

  has(key: string): boolean {
    return this.items.has(key)
  }
}

/** The browser's own storage, or null when it is missing or refuses access. */
function browserStorage(kind: StorageKind): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    // `globalThis` is the window in a browser; reading the property is what throws when site data is blocked.
    const storage: Storage | null | undefined = globalThis[kind]
    return storage ?? null
  } catch {
    return null
  }
}

/** Runs `read` on the browser's storage; `fallback` when there is none or it throws. */
function attempt<T>(kind: StorageKind, read: (storage: Storage) => T, fallback: () => T): T {
  const storage = browserStorage(kind)
  if (storage === null) return fallback()
  try {
    return read(storage)
  } catch {
    return fallback()
  }
}

/*
 * A Storage over the browser's one that falls back to memory, call by call: a value that could not be written to the
 * browser (quota) is kept in memory and read from there, so the page sees what it wrote.
 */
function guardedStorage(kind: StorageKind): Storage {
  const memory = new MemoryStorage()
  return {
    get length() {
      return attempt(
        kind,
        (s) => s.length,
        () => memory.length,
      )
    },
    clear() {
      memory.clear()
      attempt(
        kind,
        (s) => {
          s.clear()
        },
        () => undefined,
      )
    },
    getItem(key) {
      if (memory.has(key)) return memory.getItem(key)
      return attempt(
        kind,
        (s) => s.getItem(key),
        () => null,
      )
    },
    key(index) {
      return attempt(
        kind,
        (s) => s.key(index),
        () => memory.key(index),
      )
    },
    removeItem(key) {
      memory.removeItem(key)
      attempt(
        kind,
        (s) => {
          s.removeItem(key)
        },
        () => undefined,
      )
    },
    setItem(key, value) {
      const written = attempt(
        kind,
        (s) => {
          s.setItem(key, value)
          return true
        },
        () => false,
      )
      if (written) memory.removeItem(key)
      else memory.setItem(key, value)
    },
  }
}

/** On the server: no storage at all, and nothing kept between requests. */
const serverStorage: Storage = {
  length: 0,
  clear: () => undefined,
  getItem: () => null,
  key: () => null,
  removeItem: () => undefined,
  setItem: () => undefined,
}

let local: Storage | null = null
let session: Storage | null = null

/** localStorage that never throws (see the top of this file). */
export function safeLocalStorage(): Storage {
  if (typeof window === 'undefined') return serverStorage
  local ??= guardedStorage('localStorage')
  return local
}

/** sessionStorage that never throws (see the top of this file). */
export function safeSessionStorage(): Storage {
  if (typeof window === 'undefined') return serverStorage
  session ??= guardedStorage('sessionStorage')
  return session
}
