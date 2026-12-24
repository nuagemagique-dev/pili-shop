// useGqlSubscription with the REAL graphql-ws client: only the browser's WebSocket is replaced. It covers what the fake
// client of useGqlSubscription.nuxt.test.ts cannot show: what happens when the WebSocket constructor itself throws
// (Sentry YGFLIEGE-CORE-7). graphql-ws opens the socket in an async function nobody awaits, so an unguarded throw is an
// unhandled rejection (which also fails this run) and leaves the subscription waiting for ever.
// Run: `vp test run layers/engine/composables/useGqlSubscription.socket.nuxt.test.ts`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { effectScope } from 'vue'
import { useRuntimeConfig } from '#imports'

vi.mock('#engine/composables/useOidc', () => ({
  useOidc: () => ({ getAccessToken: () => Promise.resolve(null) }),
}))

const SUB = 'subscription Updated { updated { id } }'
const CONSTRUCTOR_ERROR =
  "Failed to construct 'WebSocket': The URL's scheme must be either 'http', 'https', 'ws', or 'wss'."

/** Whether the next sockets throw in their constructor. */
let broken = false
let attempts = 0
const sockets: FakeSocket[] = []

/** A graphql-transport-ws server in a socket: acknowledges the connection and answers a subscription with one payload. */
class FakeSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3
  readyState = FakeSocket.CONNECTING
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onclose: ((event: { code: number; reason: string }) => void) | null = null
  onerror: ((error: unknown) => void) | null = null

  constructor(
    readonly url: string,
    readonly protocol: string,
  ) {
    attempts++
    if (broken) throw new SyntaxError(CONSTRUCTOR_ERROR)
    sockets.push(this)
    queueMicrotask(() => {
      this.readyState = FakeSocket.OPEN
      this.onopen?.()
    })
  }

  send(raw: string) {
    const message = JSON.parse(raw) as { id?: string; type: string }
    if (message.type === 'connection_init') this.reply({ type: 'connection_ack' })
    if (message.type === 'subscribe')
      this.reply({ id: message.id, type: 'next', payload: { data: { updated: { id: 'a' } } } })
  }

  close(code = 1000, reason = '') {
    if (this.readyState === FakeSocket.CLOSED) return
    this.readyState = FakeSocket.CLOSED
    this.onclose?.({ code, reason })
  }

  private reply(message: unknown) {
    queueMicrotask(() => this.onmessage?.({ data: JSON.stringify(message) }))
  }
}

const scopes: ReturnType<typeof effectScope>[] = []

/** A fresh copy of the module (the shared client is module state) and a way to subscribe in a scope. */
async function load() {
  vi.resetModules()
  const { useGqlSubscription } = await import('./useGqlSubscription')
  return () => {
    const scope = effectScope()
    scopes.push(scope)
    return scope.run(() => useGqlSubscription<{ updated: { id: string } }>(SUB))!
  }
}

beforeEach(() => {
  broken = false
  attempts = 0
  sockets.length = 0
  vi.stubGlobal('WebSocket', FakeSocket)
})

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop()
  vi.unstubAllGlobals()
})

describe('the socket of a subscription', () => {
  it('opens on the configured URL with the graphql-transport-ws protocol, and delivers the pushes', async () => {
    const subscribe = await load()
    const { data, error } = subscribe()
    await vi.waitFor(() => {
      expect(data.value).toEqual({ updated: { id: 'a' } })
    })
    expect(error.value).toBeNull()
    expect(sockets).toHaveLength(1)
    expect(sockets[0]!.url).toBe(useRuntimeConfig().public.graphqlWs)
    expect(sockets[0]!.protocol).toBe('graphql-transport-ws')
  })

  it('that the browser refuses to build becomes the error of every subscription, without a retry', async () => {
    broken = true
    const subscribe = await load()
    const first = subscribe()
    const second = subscribe()
    await vi.waitFor(() => {
      expect(String(first.error.value)).toContain(CONSTRUCTOR_ERROR)
      expect(String(second.error.value)).toContain(CONSTRUCTOR_ERROR)
    })
    // A constructor that throws would throw again: no endless reconnection loop.
    expect(attempts).toBe(1)
    expect(first.data.value).toBeUndefined()
  })

  it('is tried again when the page comes back, and the subscription recovers', async () => {
    broken = true
    const subscribe = await load()
    const { data, error } = subscribe()
    await vi.waitFor(() => {
      expect(error.value).not.toBeNull()
    })

    broken = false
    window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    await vi.waitFor(() => {
      expect(data.value).toEqual({ updated: { id: 'a' } })
    })
    expect(error.value).toBeNull()
  })
})
