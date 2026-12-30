// CheckoutCollectionOptions: the day and time of the order once the restaurant opened a day to orders in advance.
// The phone field is a stub; the cart store, the slot rules and i18n are real.
// Run: `vp test run layers/engine/components/checkout/CheckoutCollectionOptions.nuxt.test.ts`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import CheckoutCollectionOptions from '#engine/components/checkout/CheckoutCollectionOptions.vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { useCartStore } from '#engine/stores/cart'

const slot = (label: string, day = '30') => ({
  label,
  value: `2026-12-${day}T${label}:00+01:00`,
  isLunchOnlyAllowed: false,
})
const eve = { date: '2026-12-31', slots: [slot('12:00', '31'), slot('12:15', '31')] }
const base = {
  orderingEnabled: true,
  isCurrentlyOpen: true,
  availableSlotsToday: [slot('19:00'), slot('19:15')],
  advanceOrderDays: [eve],
  preparationMinutes: 30,
}

const render = (props: Partial<typeof base>) =>
  mountSuspended(CheckoutCollectionOptions, {
    props: { ...base, ...props },
    global: { stubs: { CheckoutPhoneCapture: true } },
  })
let wrapper: Awaited<ReturnType<typeof render>>
/** The page hands over another config (`setProps` does not know the props of a script-setup component here). */
const update = (props: Partial<typeof base>) => wrapper.setProps(props as object)
const mount = async (props: Partial<typeof base> = {}) => {
  wrapper = await render(props)
}
const dayPicker = () => wrapper.find<HTMLSelectElement>('[data-testid=checkout-order-day]')
// A <select>, or chips for a brand with brand.pickupTimeChips.
const times = () =>
  wrapper
    .get('[data-testid=checkout-preferred-time]')
    .findAll('option, button')
    .map((time) => time.attributes('value') ?? time.attributes('data-slot-value'))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T17:00:00+01:00') })
  useCartStore().preferredReadyTime = null
})
afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
})

describe('CheckoutCollectionOptions, orders in advance', () => {
  it('shows no day while only today can be ordered for', async () => {
    await mount({ advanceOrderDays: [] })
    expect(dayPicker().exists()).toBe(false)
    expect(times()).toEqual(['ASAP', slot('19:00').value, slot('19:15').value])
  })

  it('offers the times of the chosen day, never "as soon as possible" for a later one', async () => {
    await mount()
    expect(dayPicker().element.value).toBe('today')
    expect(times()[0]).toBe('ASAP')
    await dayPicker().setValue('2026-12-31')
    expect(times()).toEqual(eve.slots.map((s) => s.value))
    expect(useCartStore().preferredReadyTime).toBe(eve.slots[0]!.value)
    await dayPicker().setValue('today')
    expect(useCartStore().preferredReadyTime).toBeNull()
  })

  it('closed for today: the later day is the only one, chosen by itself', async () => {
    await mount({ isCurrentlyOpen: false, availableSlotsToday: [] })
    expect(dayPicker().findAll('option')).toHaveLength(1)
    expect(dayPicker().element.value).toBe('2026-12-31')
    expect(useCartStore().preferredReadyTime).toBe(eve.slots[0]!.value)
  })

  it('keeps a time of a later day while the hours load, and drops it once the day is closed again', async () => {
    useCartStore().preferredReadyTime = eve.slots[1]!.value
    await mount({ availableSlotsToday: undefined, advanceOrderDays: undefined })
    expect(useCartStore().preferredReadyTime).toBe(eve.slots[1]!.value)
    await update(base)
    expect(useCartStore().preferredReadyTime).toBe(eve.slots[1]!.value)
    expect(wrapper.emitted('slot-expired')).toBeUndefined()
    await update({ ...base, advanceOrderDays: [] })
    expect(useCartStore().preferredReadyTime).toBeNull()
    expect(wrapper.emitted('slot-expired')).toHaveLength(1)
  })
})
