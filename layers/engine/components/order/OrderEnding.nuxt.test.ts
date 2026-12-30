// What a customer reads when an order ended badly or was refunded: the confirmation page's title and text, the
// payment line of the receipt, and the refund line of the order lists.
// Run: `vp test run layers/engine/components/order/OrderEnding.nuxt.test.ts`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { makeOrder, makePayment } from '../../../../test/fixtures/order'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import type { Order } from '#engine/types'
import OrderReceipt from '#engine/components/OrderReceipt.vue'
import OrderRefundLine from '#engine/components/order/OrderRefundLine.vue'
import { clearNuxtData } from '#imports'
import { settle } from '../../../../test/helpers/settle'

const gqlFetch = vi.hoisted(() => vi.fn())
mockNuxtImport('useNuxtApp', async (original) => {
  const { withGqlFetch } = await import('../../../../test/helpers/gqlFetch')
  return () => withGqlFetch(original(), gqlFetch)
})
mockNuxtImport('useGqlSubscription', async () => {
  const { ref } = await import('vue')
  return () => ({ data: ref<unknown>(null) })
})
const { default: OrderCompletedPage } = await import('#engine/pages/order-completed/[orderId].vue')

const paidWith = (amountRefunded: number | null) => makePayment({ status: 'paid', amountRefunded })

describe('the confirmation page of an order that is over', () => {
  // A day before the order placed ahead: on the day itself the page shows the time alone.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T17:00:00+01:00') })
    clearNuxtData()
  })
  afterEach(() => vi.useRealTimers())
  const open = async (order: Partial<Order>) => {
    gqlFetch.mockResolvedValue({
      myOrder: makeOrder({
        payment: paidWith(null),
        estimatedReadyTime: '2026-10-04T18:00:00Z',
        ...order,
      }),
    })
    const page = await mountSuspended(OrderCompletedPage, { route: '/fr/order-completed/order-1' })
    await settle()
    return page
  }

  it('cancelled: says so, without thanks nor estimated time', async () => {
    const page = await open({ status: 'CANCELLED' })
    expect(page.get('[data-testid="order-completed-title"]').text()).toBe('Commande annulée')
    expect(page.text()).toContain('Votre commande a été annulée')
    expect(page.text()).not.toContain('Votre commande a bien été enregistrée')
    expect(page.text()).not.toContain('Heure estimée')
  })

  it('failed: is not called cancelled', async () => {
    const page = await open({ status: 'FAILED' })
    expect(page.get('[data-testid="order-completed-title"]').text()).toBe('Commande non aboutie')
    expect(page.text()).toContain("Votre commande n'a pas pu aboutir")
    expect(page.text()).not.toContain('annulée')
  })

  it('an order under way keeps its thanks and its time', async () => {
    const page = await open({ status: 'PREPARING' })
    expect(page.text()).toContain('Votre commande a bien été enregistrée')
    expect(page.text()).toContain('Heure estimée')
  })

  it('an order placed ahead shows the day and time asked for until the kitchen answers', async () => {
    const page = await open({
      status: 'PENDING',
      isOnlinePayment: false,
      payment: null,
      estimatedReadyTime: null,
      preferredReadyTime: '2026-12-31T11:30:00Z',
    })
    const badge = page.get('[data-testid="order-ready-time"]').text()
    expect(badge).toContain('Heure souhaitée')
    expect(badge).toContain('31/12/2026, 12:30')
  })

  it('an order for as soon as possible shows no time before the kitchen answers', async () => {
    const page = await open({ status: 'PENDING', isOnlinePayment: false, estimatedReadyTime: null })
    expect(page.find('[data-testid="order-ready-time"]').exists()).toBe(false)
  })
})

describe('a refund', () => {
  const payment = async (order: Partial<Order>) =>
    (await mountSuspended(OrderReceipt, { props: { order: makeOrder(order) } }))
      .get('[data-testid="receipt-payment"]')
      .text()

  it('replaces "paid online" when everything was given back', async () => {
    const text = await payment({ payment: paidWith(10.3) })
    expect(text).toMatch(/Remboursé : 10,30/u)
    expect(text).not.toContain('Payé en ligne')
  })

  it('is added to it when a part was given back', async () => {
    const text = await payment({ payment: paidWith(4) })
    expect(text).toContain('Payé en ligne')
    expect(text).toMatch(/Remboursé : 4,00/u)
  })

  it('is not mentioned when there is none', async () => {
    expect(await payment({ payment: paidWith(null) })).not.toContain('Remboursé')
    const line = await mountSuspended(OrderRefundLine, {
      props: { order: makeOrder({ payment: paidWith(0) }) },
    })
    expect(line.find('[data-testid="order-refunded"]').exists()).toBe(false)
  })

  it('shows in the order lists', async () => {
    const line = await mountSuspended(OrderRefundLine, {
      props: { order: makeOrder({ payment: paidWith(10.3) }) },
    })
    expect(line.text()).toMatch(/Remboursé : 10,30/u)
  })
})
