import { type Ref, onScopeDispose, shallowRef, watch } from 'vue'
import { useGqlSubscription, useNuxtApp } from '#imports'
import type { LiveProducts } from '#engine/utils/menuCatalog'
import type { Product } from '#engine/types'
import { useI18n } from 'vue-i18n'

/** A menu refetch waits this long after a change, so the clicks of one dashboard edit are one request... */
export const MENU_REFETCH_DELAY_MS = 1_500
/** ...plus a random share of this, so the menus open everywhere do not all ask at the same moment. */
export const MENU_REFETCH_JITTER_MS = 4_000

/*
 * Keeps an open menu up to date (both brands). `productUpdated` carries the price, the availability and the badges of
 * one product: they are laid over the menu at once. What it cannot carry (a new dish, its category, its options, its
 * name in this visitor's language) comes from asking the menu query again, shortly after.
 */
export function useLiveMenu<T>(
  subscription: string,
  menu: { query: string; data: Ref<T | null | undefined> },
): { live: Ref<LiveProducts> } {
  const { $gqlFetch } = useNuxtApp()
  const { locale } = useI18n()
  const live = shallowRef<LiveProducts>({})
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  const refetch = async () => {
    timer = undefined
    const askedIn = locale.value
    const before = live.value
    try {
      const fresh = await $gqlFetch<T>(menu.query, { variables: {} })
      // Another language was chosen meanwhile: the page asked for its menu itself.
      if (disposed || locale.value !== askedIn) return
      menu.data.value = fresh
      // The answer has these updates; only what came in while it was on its way still has to be laid over it.
      live.value = Object.fromEntries(
        Object.entries(live.value).filter(([id, update]) => before[id] !== update),
      )
    } catch {
      /* The menu on screen stays; the next change, or the next visit, asks again. */
    }
  }
  // The first change starts the wait and the next ones do not extend it: a busy dashboard cannot hold the menu back.
  const scheduleRefetch = () => {
    if (disposed) return
    timer ??= setTimeout(
      () => void refetch(),
      MENU_REFETCH_DELAY_MS + Math.random() * MENU_REFETCH_JITTER_MS,
    )
  }

  // Changes made while the connection was down were never sent.
  const { data } = useGqlSubscription<{ productUpdated: Partial<Product> }>(
    subscription,
    {},
    { onReconnect: scheduleRefetch },
  )
  watch(data, (value) => {
    const update = value?.productUpdated
    if (update?.id === undefined) return
    live.value = { ...live.value, [update.id]: { ...live.value[update.id], ...update } }
    scheduleRefetch()
  })

  onScopeDispose(() => {
    disposed = true
    clearTimeout(timer)
  })

  return { live }
}
