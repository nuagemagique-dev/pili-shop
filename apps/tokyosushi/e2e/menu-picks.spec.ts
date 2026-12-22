import type { SeedOrderInput } from '../../../layers/engine/e2e/mock/types'
import {
  dismissCookieConsent,
  waitForNuxtHydration,
} from '../../../layers/engine/e2e/support/hydration'
import { expect, test } from '../../../layers/engine/e2e/support/test'
import type { Locator } from '@playwright/test'

/*
 * The rows at the top of the menu (engine components/menu/MenuPicksRow.vue, utils/menuPicks.ts): the products put
 * forward for everyone, then the customer's own once they have ordered. French UI, desktop, mock API (the featured
 * products come from the scenario, the customer's from the seeded orders).
 */

test.beforeEach(({ backend }) => {
  test.skip(!backend.isMock, 'needs the mock API')
})

const FEATURED = [
  'p-teriyaki',
  'p-toro', // sold out in the mock catalog: never shown
  'p-edamame',
  'p-mochi',
]

/** A collected, paid order of these plain products, two days ago. */
const collected = (...productIds: string[]): SeedOrderInput => ({
  status: 'PICKED_UP',
  online: true,
  paymentStatus: 'paid',
  items: productIds.map((productId) => ({ productId, quantity: 1 })),
  createdMinutesAgo: 3000,
})

test.describe('the row at the top of the menu', () => {
  test('shows a visitor the featured products on sale, in the server HTML, not while searching', async ({
    page,
    backend,
  }) => {
    await backend.mock.scenario({ featuredProducts: FEATURED })

    // Rendered by the server: the row is there before any script runs, so nothing below it moves.
    const html = await (await page.request.get('/fr/menu')).text()
    expect(html).toContain('data-testid="menu-picks"')

    await page.goto('/fr/menu')
    await waitForNuxtHydration(page)
    await dismissCookieConsent(page)
    const row = page.getByTestId('menu-picks')
    await expect(row).toHaveAttribute('data-kind', 'featured')
    await expect(row.getByRole('heading', { name: 'À la une' })).toBeVisible()
    const cards = row.getByTestId('menu-picks-card')
    await expect(cards).toHaveCount(3)
    await expect(row).toContainText('Poulet teriyaki')
    await expect(row).toContainText('Edamame')
    await expect(row).not.toContainText('Toro')

    // The products stay in their categories too.
    await expect(
      page.getByTestId('product-card').filter({ hasText: 'Poulet teriyaki' }),
    ).toHaveCount(1)

    await page.locator('#menuSearch').fill('edamame')
    await expect(page.getByTestId('menu-picks')).toHaveCount(0)
    await page.locator('#menuSearch').fill('')
    await expect(page.getByTestId('menu-picks')).toBeVisible()
  })

  test('shows one featured product alone, and no row when there is none', async ({
    page,
    backend,
  }) => {
    await backend.mock.scenario({ featuredProducts: ['p-edamame'] })
    await page.goto('/fr/menu')
    await waitForNuxtHydration(page)
    await expect(page.getByTestId('menu-picks-card')).toHaveCount(1)

    await backend.mock.scenario({ featuredProducts: [] })
    await page.goto('/fr/menu')
    await waitForNuxtHydration(page)
    await expect(page.getByTestId('product-card').first()).toBeVisible()
    await expect(page.getByTestId('menu-picks')).toHaveCount(0)
  })

  test('shows a returning customer their own products under the featured ones: "Déjà commandés", then "Vos favoris"', async ({
    authenticatedPage: page,
    backend,
  }) => {
    await backend.mock.scenario({ featuredProducts: FEATURED })
    await backend.seedOrder(collected('p-miso', 'p-cola'))

    await page.goto('/fr/menu')
    await expect(page.getByTestId('menu-picks')).toHaveCount(2)
    await expect(page.getByTestId('menu-picks').first()).toHaveAttribute('data-kind', 'featured')
    const row = page.getByTestId('menu-picks').nth(1)
    await expect(row).toHaveAttribute('data-kind', 'ordered')
    await expect(row.getByRole('heading', { name: 'Déjà commandés' })).toBeVisible()
    await expect(row.getByTestId('menu-picks-card')).toHaveCount(2)
    await expect(row).toContainText('Soupe miso')
    await expect(row).not.toContainText('Poulet teriyaki')

    // Ordered a second time: a favourite, first in the row.
    await backend.seedOrder(collected('p-cola'))
    await page.reload()
    await expect(row).toHaveAttribute('data-kind', 'favorites')
    await expect(row.getByRole('heading', { name: 'Vos favoris' })).toBeVisible()
    await expect(row.getByTestId('menu-picks-card').first()).toContainText('Coca')
  })

  test('lays the row out like a category, in a grid with the same card width, on a phone and on desktop', async ({
    page,
    backend,
  }) => {
    await backend.mock.scenario({ featuredProducts: FEATURED })
    const picksCards = page.getByTestId('menu-picks-card')
    const box = async (card: Locator) => {
      const b = await card.boundingBox()
      return { y: Math.round(b?.y ?? Number.NaN), width: Math.round(b?.width ?? Number.NaN) }
    }
    const overflowsSideways = () =>
      page
        .getByTestId('menu-picks')
        .locator('ul')
        .evaluate((list) => list.scrollWidth > list.clientWidth + 1)

    // A phone: 2 columns, so the 3rd card wraps below the first two.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/fr/menu')
    await waitForNuxtHydration(page)
    await expect(picksCards).toHaveCount(3)
    const [first, second, third] = await Promise.all([0, 1, 2].map((i) => box(picksCards.nth(i))))
    expect(second!.y).toBe(first!.y)
    expect(third!.y).toBeGreaterThan(first!.y)
    expect(first!.width).toBe((await box(page.getByTestId('product-card').first())).width)
    expect(await overflowsSideways()).toBe(false)

    // Desktop: the same grid as a category, nothing to scroll.
    await page.setViewportSize({ width: 1280, height: 900 })
    await expect
      .poll(async () => (await box(picksCards.first())).width)
      .toBe((await box(page.getByTestId('product-card').first())).width)
    expect(await overflowsSideways()).toBe(false)
  })

  test('adds a product to the cart from the row', async ({ page, backend }) => {
    await backend.mock.scenario({ featuredProducts: FEATURED })
    await page.goto('/fr/menu')
    await waitForNuxtHydration(page)
    await dismissCookieConsent(page)

    const edamame = page
      .getByTestId('menu-picks')
      .getByTestId('menu-picks-card')
      .filter({ hasText: 'Edamame' })
    await edamame.getByTestId('product-add-to-cart').click()
    await expect(page.getByTestId('side-cart')).toContainText('Edamame')
  })
})
