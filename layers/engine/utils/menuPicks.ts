import type { Product } from '../types/index.ts'

/*
 * The rows at the top of the menu (components/menu/MenuPicksRow.vue). Pure: this decides what they show.
 *
 *   - "À la une", for everyone: the products the restaurant puts forward in the dashboard (`isFeatured`), in the
 *     menu's order. One product is enough.
 *   - The signed-in customer's own products, when their past orders still give MENU_PICKS_MIN products on sale, most
 *     often ordered first: "Vos favoris" once one of them was ordered twice, "Déjà commandés" before that. On the
 *     shop's data, 85% of second orders and over 90% of later ones repeat a product ordered before (2026-10).
 *   - Nothing to show: no row.
 *
 * Only products of the menu as it is now and on sale are shown (the menu's live updates may have taken some away).
 */

/** How often a product was ordered, as `myOrderedProducts` sends it. */
export interface ProductOrderCount {
  productId: string
  orderCount: number
}

export type MenuPicksKind = 'featured' | 'favorites' | 'ordered'

export interface MenuPicks {
  kind: MenuPicksKind
  products: Product[]
}

/** Fewer of the customer's products than this and their row is not worth the space it takes above the menu. */
export const MENU_PICKS_MIN = 2
export const MENU_PICKS_MAX = 8

/** The counted products found on the menu and on sale, in the counts' order, at most `max`. */
export const matchMenuProducts = (
  counts: readonly ProductOrderCount[],
  products: readonly Product[],
  max = MENU_PICKS_MAX,
): { product: Product; orderCount: number }[] => {
  const byId = new Map(products.map((p) => [p.id, p]))
  return counts
    .flatMap(({ productId, orderCount }) => {
      const product = byId.get(productId)
      return product?.isAvailable === true ? [{ product, orderCount }] : []
    })
    .slice(0, max)
}

/** The rows to show, top first. */
export const pickMenuRows = ({
  mine,
  products,
}: {
  /** The signed-in customer's products, null when nobody is signed in or they are not loaded (yet). */
  mine: readonly ProductOrderCount[] | null
  products: readonly Product[]
}): MenuPicks[] => {
  const rows: MenuPicks[] = []
  const featured = products.filter((p) => p.isFeatured === true && p.isAvailable)
  if (featured.length > 0) {
    rows.push({ kind: 'featured', products: featured.slice(0, MENU_PICKS_MAX) })
  }
  const own = matchMenuProducts(mine ?? [], products)
  if (own.length >= MENU_PICKS_MIN) {
    rows.push({
      kind: own.some((p) => p.orderCount >= 2) ? 'favorites' : 'ordered',
      products: own.map((p) => p.product),
    })
  }
  return rows
}
