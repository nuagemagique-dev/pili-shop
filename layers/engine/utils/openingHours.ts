import type { BrandDayHours, BrandOpeningHours } from '../types/brand.ts'
import { getBrusselsParts } from './datetime.ts'

/*
 * The week's opening hours as the pages write them: identical days in one line ("Tous les jours · 11h30 - 22h00"
 * instead of the same hours seven times), and the days whose hours are not the weekly ones (a holiday, a late
 * opening). The hours come from the live restaurant config, else from brand.openingHours: never from a locale file.
 */

export const WEEK = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const
export type WeekDay = (typeof WEEK)[number]

/** Consecutive days that share the same hours (null: closed). */
export interface HoursRun {
  from: WeekDay
  to: WeekDay
  hours: BrandDayHours | null
}

const sameHours = (a: BrandDayHours | null, b: BrandDayHours | null): boolean =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.open === b.open &&
    a.close === b.close &&
    (a.dinnerOpen ?? '') === (b.dinnerOpen ?? '') &&
    (a.dinnerClose ?? '') === (b.dinnerClose ?? ''))

/** The week, Monday first, as runs of identical days: seven identical days are one run (every day). */
export const collapseHours = (hours: BrandOpeningHours): HoursRun[] => {
  const runs: HoursRun[] = []
  for (const day of WEEK) {
    const today = hours[day] ?? null
    const last = runs.at(-1)
    if (last && sameHours(last.hours, today)) last.to = day
    else runs.push({ from: day, to: day, hours: today })
  }
  return runs
}

/** "11:30" as the locale writes it: "11h30" in French, "11:30" elsewhere. */
export const formatHm = (hm: string, locale: string): string =>
  locale.startsWith('fr') ? hm.replace(':', 'h') : hm

/**
 * A day's hours in one line: "12h00 - 14h30, 18h00 - 22h30"; `closed` for a day without any. Services that touch or
 * overlap are one: "11h00 - 22h00", a day without a break.
 */
export const formatDayHours = (
  hours: BrandDayHours | null,
  locale: string,
  closed: string,
): string => {
  if (!hours) return closed
  const span = (open: string, close: string) =>
    `${formatHm(open, locale)} - ${formatHm(close, locale)}`
  const { open, close, dinnerOpen, dinnerClose } = hours
  if (dinnerOpen === undefined || dinnerClose === undefined) return span(open, close)
  return dinnerOpen >= open && dinnerOpen <= close
    ? span(open, dinnerClose)
    : `${span(open, close)}, ${span(dinnerOpen, dinnerClose)}`
}

/** A day whose hours replace the weekly ones (RestaurantConfig.upcomingExceptions); `schedule` null: closed. */
export interface ScheduleException {
  /** YYYY-MM-DD in the restaurant's time zone. */
  date: string
  schedule: BrandDayHours | null
}

/** The hours of the seven days that start at `now`: the weekly ones with the exceptions of those days in place. */
export const withExceptions = (
  hours: BrandOpeningHours,
  exceptions: ScheduleException[],
  now: Date = new Date(),
): BrandOpeningHours => {
  const { year, month, day } = getBrusselsParts(now)
  const today = Date.UTC(year, month - 1, day)
  const effective = { ...hours }
  for (const { date, schedule } of exceptions) {
    const at = Date.parse(date)
    const offset = (at - today) / 86_400_000
    if (offset >= 0 && offset < 7) effective[WEEK[(new Date(at).getUTCDay() + 6) % 7]!] = schedule
  }
  return effective
}
