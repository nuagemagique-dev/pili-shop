<template>
  <div
    v-if="deliveryPaused"
    role="status"
    data-testid="delivery-paused"
    class="px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-3"
  >
    <svg
      class="h-5 w-5 text-amber-700 shrink-0 mt-0.5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v4m0 4h.01" />
    </svg>
    <div class="min-w-0">
      <p class="text-amber-900 text-sm font-semibold">{{ $t('delivery.paused.title') }}</p>
      <p class="text-amber-800 text-sm mt-0.5">{{ $t('delivery.paused.details') }}</p>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useDeliveryMode } from '#engine/composables/useDeliveryMode'

/** "Deliveries are temporarily unavailable": the restaurant stopped them, pickup goes on. Nothing otherwise. */
const { deliveryPaused } = useDeliveryMode()
</script>
