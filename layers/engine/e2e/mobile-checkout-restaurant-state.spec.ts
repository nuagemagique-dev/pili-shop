import {
  chooseCollection,
  choosePayment,
  fillCart,
  gotoCheckout,
  gotoMenu,
  openCart,
  payButton,
  timePicker,
  waitForQuote,
} from './support/order-flow'
import { expect, test } from './support/test'

/*
 * What the customer can do when the restaurant is closed, only open for pre-orders, switched off, or changes state while
 * they are on the checkout (pushed by the live restaurant-config subscription), both brands, on a phone. The opening
 * state is the mock's `restaurant()` scenario; the order the app sends is read back from the mock.
 */

test.skip(({ mock }) => !mock, 'needs the mock tsb-service (restaurant scenarios, live push)')
test.skip(({ isMobile }) => !isMobile, 'phone layout')

const PHONE = '+32470123456'
const GYOZA = /Gyoza/u

test.beforeEach(async ({ backend }) => {
  await backend.mock.user({ phoneNumber: PHONE })
})

test.describe('Closed restaurant', () => {
  test('the menu says so, the cart cannot go to checkout and the checkout refuses the order', async ({
    authenticatedPage: page,
    backend,
    brand,
  }) => {
    await fillCart(page, [GYOZA]) // Open: possible to add
    await backend.mock.restaurant('closed')

    await test.step('menu: a closed banner (the cart can still be filled, ordering is what is blocked)', async () => {
      await gotoMenu(page)
      await expect(page.getByTestId('menu-restaurant-closed')).toBeVisible()
      const card = page.getByTestId('product-card').filter({ hasText: 'Mochi' }).first()
      await card.scrollIntoViewIfNeeded()
      await expect(card.getByTestId('product-add-to-cart')).toBeEnabled()
    })

    await test.step('cart sheet: ordering is unavailable and checkout is blocked', async () => {
      const sheet = await openCart(page)
      // TS defaults to delivery, whose 25,00 minimum would block the link by itself: take pickup out of the way.
      if (brand === 'tokyosushi') await sheet.getByTestId('cart-switch-to-pickup').click()
      await expect(sheet).toContainText('Commandes indisponibles')
      await expect(sheet.getByRole('link', { name: 'Valider la commande' })).toHaveAttribute(
        'aria-disabled',
        'true',
      )
    })

    await test.step('checkout: closed banner with the next opening, pay disabled, nothing sent', async () => {
      await page.goto('/fr/checkout')
      const banner = page.getByTestId('checkout-restaurant-closed')
      await expect(banner).toBeVisible()
      await expect(banner).toContainText('actuellement fermé')
      await expect(banner).toContainText('Ouverture à')
      await expect(payButton(page)).toBeDisabled()
      // The collection card has nothing to pick a time from.
      await expect(page.getByTestId('checkout-preferred-time')).toHaveCount(0)
      expect(await backend.mock.operations('createOrder')).toHaveLength(0)
    })
  })

  test('with ordering switched off the checkout says "disabled" and pay stays off', async ({
    authenticatedPage: page,
    backend,
  }) => {
    await fillCart(page, [GYOZA])
    await backend.mock.restaurant('disabled')
    await page.goto('/fr/checkout')
    // Ordering off is not a closed restaurant: the banner is about online ordering (each brand words it its own way:
    // "momentanément indisponible", "bientôt disponible"), never "fermé".
    const banner = page.getByTestId('checkout-restaurant-closed')
    await expect(banner).toBeVisible()
    await expect(banner).toContainText(/commande en ligne/iu)
    await expect(banner).not.toContainText('fermé')
    await expect(page.getByText('Les commandes sont actuellement désactivées')).toBeVisible()
    await expect(payButton(page)).toBeDisabled()
    // The menu does not take new products either.
    await gotoMenu(page)
    const card = page.getByTestId('product-card').filter({ hasText: 'Mochi' }).first()
    await card.scrollIntoViewIfNeeded()
    await expect(card.getByTestId('product-add-to-cart')).toBeDisabled()
  })
})

test.describe('Closed, with time slots still bookable today (pre-order)', () => {
  test.beforeEach(async ({ backend }) => {
    await backend.mock.restaurant('scheduled-only')
  })

  test('only fixed slots are offered, the first one is preselected and the order carries the chosen slot', async ({
    authenticatedPage: page,
    backend,
  }) => {
    await fillCart(page, [GYOZA])
    await gotoCheckout(page)
    await chooseCollection(page, 'pickup')

    const banner = page.getByTestId('checkout-preorder-banner')
    await expect(banner).toContainText('Nous sommes fermés pour le moment')
    await expect(page.getByTestId('checkout-restaurant-closed')).toHaveCount(0)

    // A <select>, or a row of chips for a brand with brand.pickupTimeChips.
    const picker = timePicker(page)
    await expect(picker.root).toBeVisible()
    await expect(page.getByText('« dès que possible »')).toBeVisible()
    // No "as soon as possible" while closed: only fixed times, the first one chosen.
    const values = await picker.values()
    expect(values.length).toBeGreaterThan(2)
    expect(await picker.countWithText('Dès que possible')).toBe(0)
    const [first] = values
    await expect.poll(picker.selected).toBe(first)
    // The banner names the slot that is preselected.
    await expect(banner).toContainText(await picker.firstLabel())

    // Another slot, then a cash order.
    const third = values[2] ?? ''
    expect(third).not.toBe(first)
    await picker.choose(third)
    await expect.poll(picker.selected).toBe(third)
    await choosePayment(page, 'cash')
    await page.getByTestId('cash-acknowledge').check()
    await waitForQuote(page)
    await expect(payButton(page)).toBeEnabled()
    await payButton(page).click()
    await page.waitForURL('**/fr/order-completed/**')

    const [order] = await backend.mock.createdOrders()
    expect(order?.input).toMatchObject({ preferredReadyTime: third, orderType: 'PICKUP' })
    expect((await backend.mock.operations('quoteOrder')).at(-1)?.args.input).toMatchObject({
      preferredReadyTime: third,
    })
  })

  test('a slot that goes by while the customer reads the page is replaced by the next one, with a notice', async ({
    authenticatedPage: page,
  }) => {
    await page.clock.install()
    await fillCart(page, [GYOZA])
    await gotoCheckout(page)
    await chooseCollection(page, 'pickup')
    const picker = timePicker(page)
    const [first] = await picker.values()
    await expect.poll(picker.selected).toBe(first)

    // 45 minutes later the first slot is inside the preparation window: it is no longer offered.
    await page.clock.fastForward('45:00')
    await expect(page.getByText('Votre créneau horaire a expiré').first()).toBeVisible()
    await expect.poll(picker.values).not.toContain(first)
    await expect.poll(picker.selected).not.toBe(first)
    await expect.poll(picker.selected).toBe((await picker.values())[0])
  })

  test('the cart sheet advertises the pre-order time instead of "unavailable"', async ({
    authenticatedPage: page,
    brand,
  }) => {
    await fillCart(page, [GYOZA])
    const sheet = await openCart(page)
    if (brand === 'tokyosushi') await sheet.getByTestId('cart-switch-to-pickup').click()
    await expect(sheet.getByTestId('cart-preorder-hint')).toContainText(
      'Nous sommes fermés pour le moment',
    )
    await expect(sheet).not.toContainText('Commandes indisponibles')
    await expect(sheet.getByRole('link', { name: 'Valider la commande' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })
})

test.describe('Deliveries stopped, pickup goes on', () => {
  test('every page says so, delivery cannot be chosen, and a pickup order goes through', async ({
    authenticatedPage: page,
    backend,
    brand,
  }) => {
    test.skip(brand !== 'tokyosushi', 'a takeaway-only brand has no delivery to stop')
    await fillCart(page, [GYOZA])
    const notice = page.getByTestId('delivery-paused')
    await expect(notice).toHaveCount(0)

    // Stopped while the customer is on the checkout with a delivery: the live config takes it back to pickup.
    await gotoCheckout(page)
    const delivery = page.getByTestId('checkout-option-delivery')
    await delivery.click()
    await expect(delivery).toHaveAttribute('aria-checked', 'true')
    await backend.mock.restaurant('pickup-only')
    await expect(notice).toContainText('Les livraisons sont temporairement désactivées')
    await expect(delivery).toBeDisabled()
    await expect(delivery).toContainText('Temporairement indisponible')
    await expect(page.getByTestId('checkout-option-pickup')).toHaveAttribute('aria-checked', 'true')

    for (const path of ['/fr', '/fr/menu', '/fr/cart']) {
      await page.goto(path)
      await expect(notice).toBeVisible()
    }

    await gotoCheckout(page)
    await choosePayment(page, 'cash')
    await page.getByTestId('cash-acknowledge').check()
    await waitForQuote(page)
    await payButton(page).click()
    await page.waitForURL('**/fr/order-completed/**')
    const [order] = await backend.mock.createdOrders()
    expect(order?.input).toMatchObject({ orderType: 'PICKUP' })
  })
})

test.describe('A later day open to orders in advance', () => {
  test('the menu says so, and the order carries a time of the day chosen at checkout', async ({
    authenticatedPage: page,
    backend,
  }) => {
    await backend.mock.restaurant('advance')
    await fillCart(page, [GYOZA])
    await gotoMenu(page)
    await expect(page.getByTestId('advance-order-notice')).toContainText('déjà commander pour')

    await gotoCheckout(page)
    await chooseCollection(page, 'pickup')
    const picker = timePicker(page)
    const day = page.getByTestId('checkout-order-day')
    // Today first, as soon as possible, as ever.
    await expect(day).toHaveValue('today')
    expect(await picker.countWithText('Dès que possible')).toBe(1)

    await day.selectOption({ index: 1 })
    expect(await picker.countWithText('Dès que possible')).toBe(0)
    const values = await picker.values()
    expect(values).toHaveLength(4)
    await expect.poll(picker.selected).toBe(values[0])
    const chosen = values[2] ?? ''
    await picker.choose(chosen)

    // The choice survives a reload: it must not silently become an order for now.
    await page.reload()
    await expect(day).not.toHaveValue('today')
    await expect.poll(picker.selected).toBe(chosen)

    await choosePayment(page, 'cash')
    await page.getByTestId('cash-acknowledge').check()
    await waitForQuote(page)
    await payButton(page).click()
    await page.waitForURL('**/fr/order-completed/**')
    const [order] = await backend.mock.createdOrders()
    expect(order?.input).toMatchObject({ preferredReadyTime: chosen })

    // Until the kitchen accepts it, the customer still reads which day and time they asked for.
    const brussels = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat('fr-BE', { timeZone: 'Europe/Brussels', ...options }).format(
        new Date(chosen),
      )
    const date = brussels({ day: '2-digit', month: '2-digit', year: 'numeric' })
    const time = brussels({ hour: '2-digit', minute: '2-digit' })
    const asked = page.getByTestId('order-ready-time')
    await expect(asked).toContainText('Heure souhaitée')
    await expect(asked).toContainText(`${date}, ${time}`)
    await page.goto('/fr/me/orders')
    await expect(asked).toContainText(`${date} ${time}`)
  })
})

test.describe('The restaurant changes state while the customer is on the checkout', () => {
  const subscribed = (backend: {
    mock: { waitFor: (p: (s: { subscriptions: string[] }) => boolean) => Promise<unknown> }
  }) => backend.mock.waitFor((state) => state.subscriptions.includes('restaurantConfigUpdated'))

  test('opening: the closed banner goes away and the order can be paid', async ({
    authenticatedPage: page,
    backend,
  }) => {
    await fillCart(page, [GYOZA])
    await backend.mock.restaurant('closed')
    await gotoCheckout(page)
    await chooseCollection(page, 'pickup')
    await choosePayment(page, 'cash')
    await page.getByTestId('cash-acknowledge').check()
    await expect(page.getByTestId('checkout-restaurant-closed')).toBeVisible()
    await expect(payButton(page)).toBeDisabled()
    await subscribed(backend)

    await backend.mock.restaurant('open')
    await expect(page.getByTestId('checkout-restaurant-closed')).toHaveCount(0)
    await expect(payButton(page)).toBeEnabled()
    await payButton(page).click()
    await page.waitForURL('**/fr/order-completed/**')
    expect(await backend.mock.createdOrders()).toHaveLength(1)
  })

  test('closing: the customer is sent back to the cart with a notice, and nothing is ordered', async ({
    authenticatedPage: page,
    backend,
  }) => {
    await fillCart(page, [GYOZA])
    await gotoCheckout(page)
    await subscribed(backend)

    await backend.mock.restaurant('closed')
    await page.waitForURL('**/fr/cart')
    await expect(
      page.getByText('Les commandes ne sont pas disponibles actuellement').first(),
    ).toBeVisible()
    expect(await backend.mock.operations('createOrder')).toHaveLength(0)
  })

  test('opening hours that cannot be loaded give an error with Retry, not a "closed" restaurant', async ({
    authenticatedPage: page,
    backend,
  }) => {
    await fillCart(page, [GYOZA])
    await backend.mock.failOperation('restaurantConfig', { code: 'INTERNAL' })
    await page.goto('/fr/checkout')
    const error = page.getByTestId('checkout-config-error')
    await expect(error).toBeVisible()
    await expect(error).toContainText('Impossible de vérifier si les commandes sont ouvertes')
    await expect(page.getByTestId('checkout-restaurant-closed')).toHaveCount(0)

    await backend.mock.failOperation('restaurantConfig', null)
    await error.getByTestId('load-error-retry').click()
    await expect(error).toHaveCount(0)
    await expect(payButton(page)).toBeVisible()
    await chooseCollection(page, 'pickup')
    await waitForQuote(page)
    await expect(payButton(page)).toBeEnabled()
  })
})
