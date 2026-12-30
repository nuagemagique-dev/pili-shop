<template>
  <p
    v-if="days.length > 0"
    data-testid="advance-order-notice"
    class="px-4 py-3 bg-tsb-four border border-primary rounded-lg text-sm font-semibold text-neutral-900"
  >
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
