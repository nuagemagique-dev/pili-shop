// useOpeningHours + useUpcomingExceptions, and the two places that show them (OpeningHoursCard, the FAQ page): the live
// week in the page's language, the coming exceptions, and what is left when the API does not know them. The GraphQL
// transport is the boundary; i18n and the brand (tokyosushi) are real.
// Run: `vp test run layers/engine/composables/useOpeningHours.nuxt.test.ts`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { clearNuxtState, useNuxtApp } from '#imports'
import { mountComposableInNuxt } from '../../../test/helpers/mountComposable'
import { settle } from '../../../test/helpers/settle'

const gqlFetch = vi.hoisted(() => vi.fn())
mockNuxtImport('useNuxtApp', async (original) => {
  const { withGqlFetch } = await import('../../../test/helpers/gqlFetch')
  return () => withGqlFetch(original(), gqlFetch)
})

const { useOpeningHours } = await import('./useOpeningHours')
const { useRestaurantConfigState } = await import('./useRestaurantConfig')
const { default: OpeningHoursCard } = await import('../components/OpeningHoursCard.vue')
const { default: FaqPage } = await import('../pages/faq.vue')

const day = { open: '12:00', close: '14:30', dinnerOpen: '18:00', dinnerClose: '22:30' }
const openingHours = {
  monday: day,
  tuesday: day,
  wednesday: day,
  thursday: day,
  friday: day,
  saturday: { open: '12:00', close: '23:00' },
  sunday: null,
}
const config = { restaurantConfig: { openingHours } }
let exceptions: () => Promise<unknown>
const i18n = () => useNuxtApp().$i18n as unknown as { setLocale: (code: string) => Promise<void> }

beforeEach(async () => {
  await i18n().setLocale('fr')
  clearNuxtState(['restaurant-config', 'upcoming-exceptions'])
  exceptions = () =>
    Promise.resolve({
      restaurantConfig: {
        upcomingExceptions: [
          { date: '2026-12-31', schedule: { open: '12:00', close: '17:00', dinnerOpen: null } },
          { date: '2027-01-01', schedule: null },
        ],
      },
    })
  gqlFetch.mockImplementation((query: string) =>
    query.includes('upcomingExceptions') ? exceptions() : Promise.resolve(config),
  )
})
afterEach(() => {
  gqlFetch.mockReset()
})

describe('useOpeningHours', () => {
  it('writes the live week, identical days in one line, and the coming exceptions', async () => {
    useRestaurantConfigState().value = config as never
    const { result } = await mountComposableInNuxt(() => useOpeningHours())
    await settle()
    expect(result.loaded.value).toBe(true)
    expect(result.week.value).toEqual([
      { days: 'lundi – vendredi', hours: '12h00 - 14h30, 18h00 - 22h30' },
      { days: 'samedi', hours: '12h00 - 23h00' },
      { days: 'dimanche', hours: 'Fermé' },
    ])
    expect(result.exceptions.value).toEqual([
      { days: 'jeudi 31 décembre', hours: '12h00 - 17h00' },
      { days: 'vendredi 1 janvier', hours: 'Fermé' },
    ])
  })

  it('uses the hours of the brand while the live ones are not there', async () => {
    const { result } = await mountComposableInNuxt(() => useOpeningHours())
    expect(result.loaded.value).toBe(false)
    expect(result.week.value).toContainEqual({ days: 'mardi', hours: 'Fermé' })
  })

  it('says "every day" for seven identical days', async () => {
    const week = Object.fromEntries(Object.keys(openingHours).map((name) => [name, day]))
    useRestaurantConfigState().value = { restaurantConfig: { openingHours: week } } as never
    const { result } = await mountComposableInNuxt(() => useOpeningHours())
    expect(result.week.value.map((line) => line.days)).toEqual(['Tous les jours'])
  })

  it('has no exception when the backend does not know the field', async () => {
    exceptions = () => Promise.reject(new Error('Cannot query field "upcomingExceptions"'))
    const { result } = await mountComposableInNuxt(() => useOpeningHours())
    await settle()
    expect(result.exceptions.value).toEqual([])
  })
})

describe('where the hours show', () => {
  it('the card lists the live days and the exceptions', async () => {
    const card = await mountSuspended(OpeningHoursCard)
    await settle()
    expect(card.get('[data-testid="opening-hours"]').text()).toMatch(/dimanche\s*Fermé/u)
    expect(card.get('[data-testid="opening-hours-exceptions"]').text()).toContain(
      'vendredi 1 janvier',
    )
  })

  it('the FAQ answers with the live hours, and says that far deliveries are by phone only', async () => {
    useRestaurantConfigState().value = config as never
    const page = await mountSuspended(FaqPage)
    await settle()
    expect(page.html()).toContain('• lundi – vendredi : 12h00 - 14h30, 18h00 - 22h30<br>')
    expect(page.text()).toContain('vendredi 1 janvier : Fermé')
    expect(page.text()).toMatch(/uniquement par téléphone au \+32 4 222 98 88/u)
    expect(page.text()).toContain('Beyne-Heusay (4610)')
    expect(page.text()).toMatch(/Télécharger la facture/u)
  })

  it('the FAQ quotes the delivery rules of the backend, not typed figures', async () => {
    const state = useRestaurantConfigState()
    state.value = {
      restaurantConfig: {
        openingHours,
        policy: {
          deliveryMinimum: '35.00',
          deliveryMaxDistanceKm: 5,
          deliveryFeeTiers: [
            { upToKm: 2, fee: '0' },
            { upToKm: 5, fee: '4.50' },
          ],
          excludedPostcodes: [],
        },
      },
    } as never
    const page = await mountSuspended(FaqPage)
    await settle()
    expect(page.text()).toMatch(/à partir de 35,00\s€ de commande/u)
    expect(page.text()).toMatch(/Moins de 2 km\s: Gratuit/u)
    expect(page.text()).toMatch(/2-5 km\s: 4,50\s€/u)
    expect(page.text()).toContain('Au-delà de 5 km')
    expect(page.text()).not.toContain('Nous ne livrons pas')
  })
})
