import { onMounted } from 'vue'
import { useNuxtApp, useState } from '#imports'
import type { ScheduleException } from '#engine/utils/openingHours'

const UPCOMING_EXCEPTIONS_QUERY = /* GraphQL */ `
  query UpcomingExceptions {
    restaurantConfig {
      upcomingExceptions {
        date
        schedule {
          open
          close
          dinnerOpen
          dinnerClose
        }
      }
    }
  }
`

interface ApiDaySchedule {
  open: string
  close: string
  dinnerOpen?: string | null
  dinnerClose?: string | null
}
interface Response {
  restaurantConfig: {
    upcomingExceptions: { date: string; schedule: ApiDaySchedule | null }[]
  }
}

const toException = ({
  date,
  schedule,
}: Response['restaurantConfig']['upcomingExceptions'][number]): ScheduleException => ({
  date,
  schedule: schedule && {
    open: schedule.open,
    close: schedule.close,
    dinnerOpen: schedule.dinnerOpen ?? undefined,
    dinnerClose: schedule.dinnerClose ?? undefined,
  },
})

/**
 * The coming days whose hours are not the weekly ones, asked by the browser each time a component that shows them
 * mounts. A request of its own, not a field of the shared restaurantConfig query: the pages work without it, so a
 * backend that does not know it yet (or an API that is down) only leaves the list empty.
 */
export function useUpcomingExceptions() {
  const exceptions = useState<ScheduleException[]>('upcoming-exceptions', () => [])
  const { $gqlFetch } = useNuxtApp()
  onMounted(async () => {
    try {
      const { restaurantConfig } = await $gqlFetch<Response>(UPCOMING_EXCEPTIONS_QUERY)
      exceptions.value = restaurantConfig.upcomingExceptions.map((day) => toException(day))
    } catch {
      // The weekly hours stay on their own.
    }
  })
  return exceptions
}
