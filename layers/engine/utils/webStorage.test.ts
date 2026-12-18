// webStorage: localStorage / sessionStorage that never throw, falling back to memory when the browser refuses
// (TSB-CORE-W/X: site data blocked on Chrome for Android; YGFLIEGE-CORE-3: a WebView whose localStorage is null).
// Run: `vp test run layers/engine/utils/webStorage.test.ts`.
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { MemoryStorage, safeLocalStorage, safeSessionStorage } from './webStorage'

const blocked = () => {
  throw new DOMException(
    "Failed to read the 'localStorage' property from 'Window': Access is denied for this document.",
    'SecurityError',
  )
}

/** A browser whose storage properties behave as given; `window` does not exist in the unit project (node). */
const stubWindow = (descriptor: PropertyDescriptor) => {
  vi.stubGlobal('window', globalThis)
  Object.defineProperty(globalThis, 'localStorage', descriptor)
  Object.defineProperty(globalThis, 'sessionStorage', descriptor)
}

afterEach(() => {
  safeLocalStorage().clear()
  safeSessionStorage().clear()
  Reflect.deleteProperty(globalThis, 'localStorage')
  Reflect.deleteProperty(globalThis, 'sessionStorage')
})

describe('MemoryStorage', () => {
  it('behaves like a Storage', () => {
    const s = new MemoryStorage()
    s.setItem('a', '1')
    s.setItem('b', '2')
    expect(s.getItem('a')).toBe('1')
    expect(s.getItem('missing')).toBeNull()
    expect(s.length).toBe(2)
    expect(s.key(1)).toBe('b')
    expect(s.key(5)).toBeNull()
    s.removeItem('a')
    expect(s.has('a')).toBe(false)
    s.clear()
    expect(s.length).toBe(0)
  })
})

describe('safeLocalStorage', () => {
  it('uses the browser storage when it works', () => {
    const real = new MemoryStorage()
    stubWindow({ get: () => real, configurable: true })
    safeLocalStorage().setItem('cart', 'x')
    expect(real.getItem('cart')).toBe('x')
    expect(safeLocalStorage().getItem('cart')).toBe('x')
    expect(safeLocalStorage().length).toBe(1)
    expect(safeLocalStorage().key(0)).toBe('cart')
    safeLocalStorage().removeItem('cart')
    expect(real.getItem('cart')).toBeNull()
  })

  it('keeps working in memory when reading the storage throws (site data blocked)', () => {
    stubWindow({ get: blocked, configurable: true })
    const storage = safeLocalStorage()
    expect(storage.getItem('auth')).toBeNull()
    storage.setItem('auth', 'u')
    expect(storage.getItem('auth')).toBe('u')
    expect(storage.length).toBe(1)
    expect(storage.key(0)).toBe('auth')
    storage.removeItem('auth')
    expect(storage.getItem('auth')).toBeNull()
    expect(() => {
      storage.clear()
    }).not.toThrow()
  })

  it('keeps working in memory when the storage is null (WebView without DOM storage)', () => {
    stubWindow({ value: null, configurable: true })
    safeLocalStorage().setItem('k', 'v')
    expect(safeLocalStorage().getItem('k')).toBe('v')
  })

  it('keeps a value the browser refused to write (quota) and reads it back', () => {
    const real = new MemoryStorage()
    real.setItem = (): void => {
      throw new DOMException('quota', 'QuotaExceededError')
    }
    stubWindow({ get: () => real, configurable: true })
    safeLocalStorage().setItem('cart', 'big')
    expect(safeLocalStorage().getItem('cart')).toBe('big')
  })

  it('never throws from the methods of a storage that throws', () => {
    const real = new MemoryStorage()
    for (const m of ['getItem', 'removeItem', 'key', 'clear'] as const) real[m] = blocked
    Object.defineProperty(real, 'length', { get: blocked })
    stubWindow({ get: () => real, configurable: true })
    const storage = safeLocalStorage()
    expect(storage.getItem('x')).toBeNull()
    expect(storage.key(0)).toBeNull()
    expect(storage.length).toBe(0)
    expect(() => {
      storage.removeItem('x')
    }).not.toThrow()
    expect(() => {
      storage.clear()
    }).not.toThrow()
  })

  it('has no storage on the server: reads are null and nothing is kept', () => {
    vi.stubGlobal('window', undefined)
    const storage = safeLocalStorage()
    storage.setItem('a', '1')
    expect(storage.getItem('a')).toBeNull()
    expect(storage.length).toBe(0)
    expect(storage.key(0)).toBeNull()
    expect(() => {
      storage.removeItem('a')
      storage.clear()
    }).not.toThrow()
    expect(safeSessionStorage().getItem('a')).toBeNull()
  })
})

describe('safeSessionStorage', () => {
  it('falls back to memory too', () => {
    stubWindow({ get: blocked, configurable: true })
    safeSessionStorage().setItem('oidc_return_to', '/fr/checkout')
    expect(safeSessionStorage().getItem('oidc_return_to')).toBe('/fr/checkout')
    expect(safeLocalStorage().getItem('oidc_return_to')).toBeNull()
  })
})
