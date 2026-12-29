// useLiveMenu: an open menu follows the dashboard. A change is laid over the menu at once; what the event cannot carry
// (new dishes, names, options, categories) comes from one refetch shortly after, spread over the open menus.
// Boundaries: the GraphQL transport, the WebSocket subscription and the clock.
// Run: `vp test run layers/engine/composables/useLiveMenu.nuxt.test.ts`.
import type * as VueI18NModule from 'vue-i18n'
import {
  MENU_REFETCH_DELAY_MS,
  MENU_REFETCH_JITTER_MS,
  useLiveMenu,
} from '#engine/composables/useLiveMenu'
import { type Ref, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { Product } from '#engine/types'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { mountComposable } from '../../../test/helpers/mountComposable'

const gqlFetch = vi.hoisted(() => vi.fn())
const socket = vi.hoisted(() => ({ data: null as unknown, onReconnect: () => {} }))
const language = vi.hoisted(() => ({ locale: { value: 'fr' } }))
vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof VueI18NModule>()),
  useI18n: () => language,
}))
mockNuxtImport('useNuxtApp', async (original) => {
  const { withGqlFetch } = await import('../../../test/helpers/gqlFetch')
  return () => withGqlFetch(original(), gqlFetch)
})
mockNuxtImport('useGqlSubscription', async () => {
  const vue = await import('vue')
  return (_query: string, _variables: object, options: { onReconnect: () => void }) => {
    socket.data = vue.ref(null)
    socket.onReconnect = options.onReconnect
    return { data: socket.data }
  }
})

interface Menu {
  dishes: string[]
}
const LONGEST = MENU_REFETCH_DELAY_MS + MENU_REFETCH_JITTER_MS
let view: ReturnType<typeof open>
const open = () => {
  const data = ref<Menu | null>({ dishes: ['old'] })
  const mounted = mountComposable(() => useLiveMenu('subscription', { query: 'MENU', data }))
  return { data, live: mounted.result.live, unmount: mounted.unmount }
}
const push = async (update: Partial<Product>) => {
  ;(socket.data as Ref<unknown>).value = { productUpdated: update }
  await vi.advanceTimersByTimeAsync(0)
}

beforeEach(() => {
  vi.useFakeTimers()
  gqlFetch.mockReset().mockResolvedValue({ dishes: ['old', 'new'] })
  view = open()
})
afterEach(() => {
  view.unmount()
  vi.useRealTimers()
})

describe('useLiveMenu', () => {
  it('lays a change over the menu at once, then asks for the menu again', async () => {
    await push({ id: 'p1', isAvailable: false })
    expect(view.live.value).toEqual({ p1: { id: 'p1', isAvailable: false } })
    expect(gqlFetch).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(LONGEST)
    expect(gqlFetch).toHaveBeenCalledExactlyOnceWith('MENU', { variables: {} })
    expect(view.data.value).toEqual({ dishes: ['old', 'new'] })
    expect(view.live.value, 'the new menu already has it').toEqual({})
  })

  it('several changes in a row are one request, and do not hold it back', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    await push({ id: 'p1', price: '5.00' })
    await vi.advanceTimersByTimeAsync(MENU_REFETCH_DELAY_MS - 100)
    await push({ id: 'p1', isAvailable: false })
    expect(view.live.value.p1).toEqual({ id: 'p1', price: '5.00', isAvailable: false })
    await vi.advanceTimersByTimeAsync(100)
    expect(gqlFetch).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(LONGEST)
    expect(gqlFetch).toHaveBeenCalledOnce()
  })

  it('a change that comes while the menu is on its way stays on screen and is asked for again', async () => {
    const { promise, resolve: answer } = Promise.withResolvers<Menu>()
    gqlFetch.mockReturnValueOnce(promise)
    await push({ id: 'p1', price: '5.00' })
    await vi.advanceTimersByTimeAsync(LONGEST)
    await push({ id: 'p2', price: '6.00' })
    answer({ dishes: ['old'] })
    await vi.advanceTimersByTimeAsync(0)
    expect(Object.keys(view.live.value)).toEqual(['p2'])
    await vi.advanceTimersByTimeAsync(LONGEST)
    expect(gqlFetch).toHaveBeenCalledTimes(2)
    expect(view.live.value).toEqual({})
  })

  it('a menu that cannot be fetched leaves the one on screen', async () => {
    gqlFetch.mockRejectedValueOnce(new Error('offline'))
    await push({ id: 'p1', price: '5.00' })
    await vi.advanceTimersByTimeAsync(LONGEST)
    expect(view.data.value).toEqual({ dishes: ['old'] })
    expect(view.live.value.p1).toBeDefined()
  })

  it('an answer in the previous language is dropped', async () => {
    const { promise, resolve: answer } = Promise.withResolvers<Menu>()
    gqlFetch.mockReturnValueOnce(promise)
    await push({ id: 'p1', price: '5.00' })
    await vi.advanceTimersByTimeAsync(LONGEST)
    language.locale.value = 'nl'
    answer({ dishes: ['wrong language'] })
    await vi.advanceTimersByTimeAsync(0)
    language.locale.value = 'fr'
    expect(view.data.value).toEqual({ dishes: ['old'] })
  })

  it('asks again after a lost connection, ignores an empty event, and stops with the page', async () => {
    await push({})
    await vi.advanceTimersByTimeAsync(LONGEST)
    expect(gqlFetch).not.toHaveBeenCalled()
    socket.onReconnect()
    await vi.advanceTimersByTimeAsync(LONGEST)
    expect(gqlFetch).toHaveBeenCalledOnce()
    socket.onReconnect()
    view.unmount()
    socket.onReconnect()
    await vi.advanceTimersByTimeAsync(LONGEST)
    expect(gqlFetch).toHaveBeenCalledOnce()
  })
})
