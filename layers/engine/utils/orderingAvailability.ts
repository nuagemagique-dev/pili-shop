/*
 * THE rule for "can this customer place an order right now?", used by every surface that gates
 * checkout (pay buttons, the /cart and drawer links, the menu banner, the post-login redirect).
 *
 * The backend (tsb-service `order_pricing.go` + `validatePreferredReadyTime`) accepts an order while
 * the restaurant is closed as long as it carries a fixed same-day slot that is inside the day's
 * ordering intervals, so ordering is possible when
 *
 *   orderingEnabled && (isOrderingCurrentlyOpen || there is still a bookable slot today, or on a day the
 *   restaurant opened to orders in advance)
 *
 * (audit finding M6: the gate used to check only isOrderingCurrentlyOpen, which made the
 * "pick a time for today" flow of the collection options unreachable).
 */

import type { OrderingPolicy } from './orderingPolicy.ts'

/** What the slot cut-off needs of the ordering policy (`RestaurantConfig.policy`). */
export type SlotPolicy = Pick<OrderingPolicy, 'minimumPreparationMinutes'>

export interface OrderingTimeSlot {
  /** Wall-clock "HH:MM" in the restaurant's time zone. */
  label: string
  /** The exact instant (ISO 8601). */
  value: string
}

/** A day after today the restaurant opened to orders in advance (New Year's Eve), with its slots. */
export interface AdvanceOrderDay<Slot extends OrderingTimeSlot = OrderingTimeSlot> {
  /** "YYYY-MM-DD" in the restaurant's time zone. */
  date: string
  slots: Slot[]
}

export interface OrderingConfigInput {
  orderingEnabled?: boolean | null
  isOrderingCurrentlyOpen?: boolean | null
  availableSlotsToday?: OrderingTimeSlot[] | null
  advanceOrderDays?: AdvanceOrderDay[] | null
  preparationMinutes?: number | null
}

/**
 * Open: orders as soon as possible; preorder: closed right now but a slot can still be booked, today or on a day open to orders in
 * advance;
 * closed: nothing can be ordered right now; disabled: ordering is switched off.
 */
export type OrderingStatus = 'open' | 'preorder' | 'closed' | 'disabled'

// Used while the config has no preparation time (not loaded, or a malformed value).
const DEFAULT_PREPARATION_MINUTES = 30

/**
 * How far ahead of now a slot must be: the backend's rule (`validatePreferredReadyTime` in tsb-service:
 * `max(preparationMinutes, policy.minimumPreparationMinutes)`, and a slot exactly on the line is accepted).
 * A missing or malformed preparation time falls back to the 30 minute default.
 */
export const preparationBufferMs = (
  preparationMinutes: number | null | undefined,
  policy: SlotPolicy,
): number => {
  const minutes =
    typeof preparationMinutes === 'number' && Number.isFinite(preparationMinutes)
      ? preparationMinutes
      : DEFAULT_PREPARATION_MINUTES
  return Math.max(minutes, policy.minimumPreparationMinutes) * 60_000
}

/**
 * The slots of today that can still be booked at `nowMs`: the same cut-off the backend applies when the
 * order is placed, so the gate, the picker and the order never disagree on a stale config.
 */
export function bookableSlots<Slot extends OrderingTimeSlot>(
  slots: Slot[] | null | undefined,
  { preparationMinutes, nowMs }: { preparationMinutes: number | null | undefined; nowMs: number },
  policy: SlotPolicy,
): Slot[] {
  const cutoff = nowMs + preparationBufferMs(preparationMinutes, policy)
  return (slots ?? []).filter((slot) => new Date(slot.value).getTime() >= cutoff)
}

/** The days open to orders in advance with the slots that can still be booked; a day without any is left out. */
export function bookableAdvanceDays<Slot extends OrderingTimeSlot>(
  days: AdvanceOrderDay<Slot>[] | null | undefined,
  at: { preparationMinutes: number | null | undefined; nowMs: number },
  policy: SlotPolicy,
): AdvanceOrderDay<Slot>[] {
  return (days ?? [])
    .map((day) => ({ ...day, slots: bookableSlots(day.slots, at, policy) }))
    .filter((day) => day.slots.length > 0)
}

export function orderingStatus(
  config: OrderingConfigInput | null | undefined,
  nowMs: number,
  policy: SlotPolicy,
): OrderingStatus {
  if (config?.orderingEnabled !== true) return 'disabled'
  if (config.isOrderingCurrentlyOpen === true) return 'open'
  const at = { preparationMinutes: config.preparationMinutes, nowMs }
  return bookableSlots(config.availableSlotsToday, at, policy).length > 0 ||
    bookableAdvanceDays(config.advanceOrderDays, at, policy).length > 0
    ? 'preorder'
    : 'closed'
}

/** The one gate: ordering is enabled and either open or still bookable ahead. */
export const canPlaceOrder = (
  config: OrderingConfigInput | null | undefined,
  nowMs: number,
  policy: SlotPolicy,
): boolean => {
  const status = orderingStatus(config, nowMs, policy)
  return status === 'open' || status === 'preorder'
}
