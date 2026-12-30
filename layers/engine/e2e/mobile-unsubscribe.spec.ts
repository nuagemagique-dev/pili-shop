import { expect, test } from './support/test'
import { expectAccessible } from './support/a11y'
import { expectMobileLayout } from './support/layout'
import { UNSUBSCRIBE_TOKEN } from './mock/auth'
import { waitForNuxtHydration } from './support/hydration'

/*
 * The unsubscribe link of a promotional e-mail, opened on a phone by someone who is not signed in. Opening it must change
 * nothing (mail scanners open links); one tap unsubscribes.
 */

test.beforeEach(async ({ backend }) => {
  test.skip(!backend.isMock, 'needs the mock unsubscribe endpoint')
  await backend.mock.user({ notifyMarketing: true })
})

const LINK = `/fr/unsubscribe?token=${UNSUBSCRIBE_TOKEN}`

test('one tap unsubscribes without signing in, and opening the link alone does not', async ({
  page,
  backend,
}) => {
  await page.goto(LINK)
  await waitForNuxtHydration(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ne plus recevoir nos offres')
  await expectMobileLayout(page, 'unsubscribe')
  await expectAccessible(page, 'unsubscribe')
  expect(await backend.mock.restCalls('/unsubscribe')).toHaveLength(0)
  expect((await backend.mock.state()).user.notifyMarketing).toBe(true)

  await page.getByRole('button', { name: 'Me désabonner' }).tap()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vous êtes désabonné(e)')
  expect(page.url()).toContain('/fr/unsubscribe')
  expect((await backend.mock.state()).user.notifyMarketing).toBe(false)
  const calls = await backend.mock.restCalls('/unsubscribe')
  expect(calls).toHaveLength(1)
  expect(calls[0]).toMatchObject({ method: 'POST', authenticated: false })
})

test('the link without a language keeps its token', async ({ page }) => {
  await page.goto(`/unsubscribe?token=${UNSUBSCRIBE_TOKEN}`)
  await waitForNuxtHydration(page)
  expect(new URL(page.url()).pathname).toMatch(/^\/[a-z]{2}\/unsubscribe$/u)
  await expect(page.getByTestId('unsubscribe-confirm')).toBeVisible()
})

test('a cut or altered link says so and offers the account', async ({ page }) => {
  await page.goto('/fr/unsubscribe')
  await expect(page.getByRole('main').getByRole('alert')).toContainText("Ce lien n'est pas complet")
  await expect(page.getByRole('link', { name: 'Aller à mon compte' })).toHaveAttribute(
    'href',
    '/fr/me',
  )

  await page.goto('/fr/unsubscribe?token=nobody')
  await waitForNuxtHydration(page)
  await page.getByRole('button', { name: 'Me désabonner' }).tap()
  await expect(page.getByRole('main').getByRole('alert')).toContainText("Ce lien n'est pas complet")
})

test('a failure is reported and the button can be tapped again', async ({ page, backend }) => {
  await backend.mock.scenario({ unsubscribeFailure: true })
  await page.goto(LINK)
  await waitForNuxtHydration(page)
  await page.getByRole('button', { name: 'Me désabonner' }).tap()
  await expect(page.getByRole('main').getByRole('alert')).toContainText(
    "Le désabonnement n'a pas fonctionné",
  )

  await backend.mock.scenario({ unsubscribeFailure: false })
  await page.getByRole('button', { name: 'Me désabonner' }).tap()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vous êtes désabonné(e)')
})
