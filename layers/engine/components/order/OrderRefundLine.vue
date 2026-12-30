<template>
  <div
    v-if="refundedCents > 0"
    data-testid="order-refunded"
    class="mt-1.5 text-right text-xs font-semibold text-neutral-700 tabular-nums"
  >
    {{ $t('orderCompleted.receipt.refunded', { amount: formatCents(refundedCents) }) }}
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import type { Order } from '#engine/types'
import { formatCents } from '#engine/lib/price'
import { refundedCentsOf } from '#engine/utils/orderReceipt'

// What was given back on an order of the customer's lists (/me and /me/orders); nothing when nothing was.
const { order } = defineProps<{ order: Pick<Order, 'payment'> }>()
const refundedCents = computed(() => refundedCentsOf(order))
</script>
