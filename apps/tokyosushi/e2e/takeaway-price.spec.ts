import {
  dismissCookieConsent,
  waitForNuxtHydration,
} from '../../../layers/engine/e2e/support/hydration'
import { expect, test } from '../../../layers/engine/e2e/support/test'
import { SEL } from '../../../layers/engine/e2e/support/selectors'

/*
 * A product with its own pickup price (Product.takeawayPrice, set in the dashboard): the modal says it, and the cart
 * charges it on a pickup order instead of the 10 % discount. French UI, desktop, mock API.
 */

test.beforeEach(({ backend }) => {
  test.skip(!backend.isMock, 'needs the mock API')
})

test('98 EUR delivered, 95 EUR for pickup: the badge and the cart total', async ({
  page,
  backend,
}) => {
  await backend.mock.product('p-mochi', { price: '98.00', takeawayPrice: '95.00' })
  await page.goto('/fr/menu')
  await waitForNuxtHydration(page)
  await dismissCookieConsent(page)
  const card = page.getByTestId('product-card').filter({ hasText: 'Mochi' })

  await card.locator('img').first().click()
  const modal = page.locator(SEL.productModal)
  await expect(modal.getByTestId('takeaway-price-badge')).toHaveText(/^\s*95,00\s€ à emporter\s*$/u)
  await expect(modal).not.toContainText('10 % à emporter')
  await page.keyboard.press('Escape')
  await expect(modal).not.toBeVisible()

  await card.getByTestId('product-add-to-cart').click()
  await page.locator(SEL.cartOptionDelivery).click()
  await expect(page.locator(SEL.cartTotal)).toHaveText(/98,\d0/u)
  await page.locator(SEL.cartOptionPickup).click()
  await expect(page.locator(SEL.cartTotal)).toHaveText(/95,\d0/u)
  await expect(page.locator(SEL.sideCart)).toContainText(/-3,00\s€/u)
})

test('a product without its own pickup price keeps the 10 % badge', async ({ page }) => {
  await page.goto('/fr/menu')
  await waitForNuxtHydration(page)
  await dismissCookieConsent(page)
  await page.getByTestId('product-card').filter({ hasText: 'Mochi' }).locator('img').first().click()
  const modal = page.locator(SEL.productModal)
  await expect(modal).toContainText('-10 % à emporter')
  await expect(modal.getByTestId('takeaway-price-badge')).toHaveCount(0)
})
