// Tokyo Sushi ProductModal: an option the restaurant sold out is shown greyed out and cannot be added.
// The product query (the API) is the boundary.
// Run: `vp test run apps/tokyosushi/components/menu/ProductModal.nuxt.test.ts`.
import { expect, it, vi } from 'vite-plus/test'
import { makeChoice, makeProduct } from '../../../../test/fixtures/catalog'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { settle } from '../../../../test/helpers/settle'

const gqlFetch = vi.hoisted(() => vi.fn())
mockNuxtImport('useNuxtApp', async (original) => {
  const { withGqlFetch } = await import('../../../../test/helpers/gqlFetch')
  return () => withGqlFetch(original(), gqlFetch)
})
const { default: ProductModal } = await import('./ProductModal.vue')

it('a sold-out option is greyed out and cannot be added', async () => {
  const sweet = makeChoice({ id: 'sweet', name: 'Sucrée', isAvailable: false })
  const salty = makeChoice({ id: 'salty', name: 'Salée', isAvailable: true })
  const choices = [sweet, salty]
  const group = {
    id: 'group-1',
    productId: 'product-1',
    minSelections: 1,
    maxSelections: 1,
    sortOrder: 0,
    name: 'Sauce',
    choices,
  }
  gqlFetch.mockResolvedValue({ product: makeProduct({ choices, choiceGroups: [group] }) })
  const modal = await mountSuspended(ProductModal, { props: { product: 'product-1' } })
  await settle()

  const row = (id: string) => modal.get(`[data-testid="product-modal-choice-${id}"]`)
  const add = (id: string) => modal.get(`[data-testid="product-modal-choice-inc-${id}"]`)
  expect(row('sweet').text()).toMatch(/Indisponible|Unavailable/u)
  expect(row('salty').text()).not.toMatch(/Indisponible|Unavailable/u)
  expect(add('sweet').attributes('disabled')).toBeDefined()
  expect(add('salty').attributes('disabled')).toBeUndefined()
})
