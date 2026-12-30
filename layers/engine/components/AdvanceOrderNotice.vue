<template>
  <p
    v-if="days.length > 0"
    data-testid="advance-order-notice"
    class="flex items-center gap-2 text-sm text-neutral-600"
  >
    <svg
      class="w-4 h-4 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
    {{ $t('ordering.advanceOpen', { days: label }) }}
  </p>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { formatWeekdayDate } from '#engine/utils/datetime'
import { useDateLocale } from '#engine/composables/useDateLocale'
import type { AdvanceOrderDay } from '#engine/utils/orderingAvailability'

/** "You can already order for Thursday 31 December": the days the restaurant opened to orders in advance. */
const { days = [] } = defineProps<{ days?: AdvanceOrderDay[] }>()
const dateLocale = useDateLocale()
const label = computed(() =>
  new Intl.ListFormat(dateLocale.value, { type: 'conjunction' }).format(
    days.map((day) => formatWeekdayDate(day.slots[0]!.value, dateLocale.value)),
  ),
)
</script>
