import { computed } from 'vue'
import { useAppConfig } from '#imports'
import { useOrderingPolicy } from '#engine/composables/useOrderingPolicy'

/**
 * Whether the shop offers home delivery, for every surface that shows a delivery toggle (cart sheet, delivery-zone
 * picker, checkout). It takes both switches: the brand flag (`brand.deliveryEnabled`, takeaway-only for a launch) AND
 * the API's delivery policy (`RestaurantConfig.policy.deliveryEnabled`, which the backend enforces: a delivery order is
 * refused with DELIVERY_UNAVAILABLE when it is off).
 *
 * `deliveryHidden`: the brand itself is takeaway-only (`brand.deliveryEnabled: false`), so delivery is not shown at
 * all (no disabled toggle): the surfaces show the pickup address instead.
 *
 * `deliveryPaused`: the brand delivers but the API alone switched delivery off, i.e. the restaurant stopped its
 * deliveries for now. The toggle stays visible and disabled, next to DeliveryPausedNotice.
 */
export const useDeliveryMode = () => {
  const { policy } = useOrderingPolicy()
  const { deliveryEnabled: brandFlag = true } = useAppConfig().brand
  const deliveryEnabled = computed(() => brandFlag && policy.value.deliveryEnabled)
  const deliveryPaused = computed(() => brandFlag && !policy.value.deliveryEnabled)
  return { deliveryEnabled, deliveryHidden: !brandFlag, deliveryPaused }
}
