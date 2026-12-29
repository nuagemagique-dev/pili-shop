import {
  type HoursRun,
  type ScheduleException,
  WEEK,
  type WeekDay,
  collapseHours,
  formatDayHours,
} from '#engine/utils/openingHours'
import { type ComputedRef, computed } from 'vue'
import type { BrandOpeningHours } from '#engine/types/brand'
import { useAppConfig } from '#imports'
import { useDateLocale } from './useDateLocale'
import { useI18n } from 'vue-i18n'
import { useRestaurantConfigState } from './useRestaurantConfig'
import { useUpcomingExceptions } from './useUpcomingExceptions'

export interface HoursLine {
  days: string
  hours: string
}

/**
 * The opening hours in the page's language: the week (identical days in one line) and the coming exceptions. The
 * hours are the live ones; brand.openingHours while the config is not there. Something on the page has to ask for the
 * config: the layout of both apps does.
 */
export function useOpeningHours(): {
  /** False while the live hours are not there: `week` is the brand's. */
  loaded: ComputedRef<boolean>
  week: ComputedRef<HoursLine[]>
  exceptions: ComputedRef<HoursLine[]>
  /** The exceptions as the API gives them, for a clock that needs them (open or closed now). */
  upcoming: ReturnType<typeof useUpcomingExceptions>
} {
  const { t, locale } = useI18n()
  const dateLocale = useDateLocale()
  const { brand } = useAppConfig()
  const state = useRestaurantConfigState()
  const upcoming = useUpcomingExceptions()

  const live = computed(() => state.value?.restaurantConfig?.openingHours)
  const loaded = computed(() => live.value !== undefined && live.value !== null)

  const dayName = (day: WeekDay): string =>
    // Monday 12 October 2026 + n.
    new Intl.DateTimeFormat(dateLocale.value, { weekday: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2026, 9, 12 + WEEK.indexOf(day), 12)),
    )
  const runDays = ({ from, to }: HoursRun): string => {
    if (from === 'monday' && to === 'sunday') return t('openingHours.everyDay')
    return from === to ? dayName(from) : `${dayName(from)} – ${dayName(to)}`
  }
  const text = (schedule: ScheduleException['schedule']): string =>
    formatDayHours(schedule, locale.value, t('openingHours.closed'))

  return {
    loaded,
    upcoming,
    week: computed(() =>
      collapseHours((live.value as BrandOpeningHours | undefined) ?? brand.openingHours ?? {}).map(
        (run) => ({ days: runDays(run), hours: text(run.hours) }),
      ),
    ),
    exceptions: computed(() =>
      upcoming.value.map(({ date, schedule }) => ({
        days: new Intl.DateTimeFormat(dateLocale.value, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          timeZone: 'UTC',
        }).format(new Date(date)),
        hours: text(schedule),
      })),
    ),
  }
}
