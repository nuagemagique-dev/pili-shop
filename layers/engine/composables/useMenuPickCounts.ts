import { computed, watch, type ComputedRef } from 'vue'
import { useNuxtApp, useState } from '#imports'
import type { ProductOrderCount } from '#engine/utils/menuPicks'
import { reportError } from '#engine/utils/reportError'
import { useAuthStore } from '#engine/stores/auth'

/*
 * The signed-in customer's own products, for their row at the top of the menu (utils/menuPicks.ts decides what it
 * shows). Client only (the session lives in the browser), loaded once per customer and kept in `useState`, forgotten
 * on sign-out. Null until loaded.
 *
 * A failed load shows no row (it is a shortcut, never in the way) and is reported.
 */

const MY_ORDERED_PRODUCTS = /* GraphQL */ `
  query MyOrderedProducts {
    myOrderedProducts {
      productId
      orderCount
    }
  }
`

interface LoadedCounts {
  userId: string
  counts: ProductOrderCount[]
}

export interface MenuPickCounts {
  mine: ComputedRef<ProductOrderCount[] | null>
}

export function useMenuPickCounts(): MenuPickCounts {
  const authStore = useAuthStore()
  const { $gqlFetch } = useNuxtApp()
  const loaded = useState<LoadedCounts | null>('menu-picks-mine', () => null)

  const load = async (userId: string): Promise<void> => {
    try {
      const data = await $gqlFetch<{ myOrderedProducts: ProductOrderCount[] }>(MY_ORDERED_PRODUCTS)
      // Signed out (or another account) while the request was out: the answer is someone else's.
      if (authStore.user?.id !== userId) return
      loaded.value = { userId, counts: data.myOrderedProducts }
    } catch (error) {
      reportError(error, 'useMenuPickCounts.load')
    }
  }

  // On the server nobody is signed in (the session lives in the browser), so this only ever loads in the browser.
  watch(
    () => authStore.user?.id,
    (userId) => {
      if (userId === undefined) {
        loaded.value = null
        return
      }
      if (loaded.value?.userId !== userId) void load(userId)
    },
    { immediate: true },
  )

  return {
    mine: computed(() =>
      loaded.value !== null && loaded.value.userId === authStore.user?.id
        ? loaded.value.counts
        : null,
    ),
  }
}
