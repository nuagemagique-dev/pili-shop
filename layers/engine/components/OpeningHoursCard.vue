<template>
  <div
    :class="[
      surface === 'white' ? 'bg-white border border-neutral-200' : 'bg-tsb-two',
      'rounded-2xl p-6 sm:p-8 h-full flex flex-col',
    ]"
  >
    <component
      :is="as"
      class="font-semibold text-neutral-900 mb-4 flex items-center gap-2 text-[15px]"
    >
      <svg
        aria-hidden="true"
        class="w-5 h-5 text-neutral-700"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        viewBox="0 0 24 24"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
      {{ $t('about.openingHoursLabel') }}
    </component>
    <dl v-if="loaded" class="space-y-2 text-sm" data-testid="opening-hours">
      <div
        v-for="line in week"
        :key="line.days"
        class="flex flex-wrap justify-between gap-x-4 gap-y-0.5"
      >
        <dt class="text-neutral-700 first-letter:uppercase">{{ line.days }}</dt>
        <dd class="text-neutral-900 tabular-nums">{{ line.hours }}</dd>
      </div>
    </dl>
    <div v-else class="space-y-2" aria-hidden="true">
      <div
        v-for="row in 4"
        :key="row"
        class="h-5 w-full rounded-sm animate-shimmer bg-[length:200%_100%] bg-linear-to-r from-neutral-200 from-25% via-neutral-100 via-50% to-neutral-200 to-75%"
      />
    </div>
    <template v-if="exceptions.length">
      <p class="mt-4 mb-2 text-sm font-semibold text-primary-700">
        {{ $t('openingHours.exceptions') }}
      </p>
      <dl class="space-y-2 text-sm" data-testid="opening-hours-exceptions">
        <div
          v-for="line in exceptions"
          :key="line.days"
          class="flex flex-wrap justify-between gap-x-4 gap-y-0.5"
        >
          <dt class="text-neutral-700 first-letter:uppercase">{{ line.days }}</dt>
          <dd class="text-neutral-900 tabular-nums">{{ line.hours }}</dd>
        </div>
      </dl>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useOpeningHours } from '#engine/composables/useOpeningHours'

// `white`: a white card with a hairline, for a brand whose page is cream (default: the tinted container surface).
const { as = 'h3', surface = 'tint' } = defineProps<{
  as?: 'h2' | 'h3'
  surface?: 'tint' | 'white'
}>()

const { loaded, week, exceptions } = useOpeningHours()
await useRestaurantConfig({ lazy: true })
</script>
