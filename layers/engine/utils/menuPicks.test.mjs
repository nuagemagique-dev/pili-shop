// menuPicks: which rows the top of the menu shows, with which products.
// Run: `vp test run layers/engine/utils/menuPicks.test.mjs`.

import { MENU_PICKS_MAX, matchMenuProducts, pickMenuRows } from './menuPicks.ts'
import assert from 'node:assert/strict'
import { test } from 'vite-plus/test'

const product = (id, over = {}) => ({
  id,
  name: `Product ${id}`,
  isAvailable: true,
  isVisible: true,
  ...over,
})
const count = (productId, orderCount = 1) => ({ productId, orderCount })
const ids = (picks) => picks.products.map((p) => p.id)

const menu = ['a', 'b', 'c', 'd', 'e'].map((id) => product(id))

test('the products put forward: one is enough, for everyone, in the menu order', () => {
  const products = [product('a'), product('b', { isFeatured: true }), product('c')]
  for (const mine of [null, []]) {
    const rows = pickMenuRows({ mine, products })
    assert.deepEqual(
      rows.map((row) => row.kind),
      ['featured'],
    )
    assert.deepEqual(ids(rows[0]), ['b'])
  }
})

test('a sold out product is not put forward', () => {
  const products = [product('a', { isFeatured: true, isAvailable: false }), product('b')]
  assert.deepEqual(pickMenuRows({ mine: null, products }), [])
})

test("a returning customer sees their own products below, in the server's order", () => {
  const products = [product('new', { isFeatured: true }), ...menu]
  const rows = pickMenuRows({ mine: [count('c', 3), count('a', 1)], products })
  assert.deepEqual(
    rows.map((row) => [row.kind, ids(row)]),
    [
      ['featured', ['new']],
      ['favorites', ['c', 'a']],
    ],
  )
})

test('"already ordered" until one product was ordered twice', () => {
  const [row] = pickMenuRows({ mine: [count('c'), count('a')], products: menu })
  assert.equal(row.kind, 'ordered')
  assert.deepEqual(ids(row), ['c', 'a'])
})

test('nothing put forward and fewer than two own products: no row', () => {
  assert.deepEqual(pickMenuRows({ mine: null, products: menu }), [])
  assert.deepEqual(pickMenuRows({ mine: [count('a', 5), count('gone', 4)], products: menu }), [])
  assert.deepEqual(pickMenuRows({ mine: [count('a'), count('b')], products: [] }), [])
})

test('products off the menu or sold out since the counts were made are skipped, not counted', () => {
  const products = [product('a'), product('b', { isAvailable: false }), product('c')]
  const matched = matchMenuProducts(
    [count('gone'), count('b'), count('c', 2), count('a')],
    products,
  )
  assert.deepEqual(
    matched.map((m) => [m.product.id, m.orderCount]),
    [
      ['c', 2],
      ['a', 1],
    ],
  )
})

test(`at most ${MENU_PICKS_MAX} products per row`, () => {
  const many = Array.from({ length: 12 }, (_, i) => product(`p${i}`, { isFeatured: true }))
  const counts = many.map((p) => count(p.id))
  const rows = pickMenuRows({ mine: counts, products: many })
  assert.deepEqual(
    rows.map((row) => row.products.length),
    [MENU_PICKS_MAX, MENU_PICKS_MAX],
  )
  assert.equal(matchMenuProducts(counts, many, 3).length, 3)
})
