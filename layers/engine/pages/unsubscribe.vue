<template>
  <div class="mx-auto max-w-xl px-6 py-16 text-center">
    <p class="text-sm font-semibold uppercase tracking-wide text-primary-700">{{ brand.name }}</p>
    <PageTitle class="mt-1">
      {{ t(state === 'done' ? 'unsubscribe.doneTitle' : 'unsubscribe.title') }}
    </PageTitle>

    <p v-if="state === 'done'" role="status" class="mt-4 text-neutral-700">
      {{ t('unsubscribe.doneBody') }}
    </p>

    <template v-else-if="state === 'invalid'">
      <p role="alert" class="mt-4 text-neutral-700">{{ t('unsubscribe.invalid') }}</p>
      <NuxtLinkLocale
        to="/me"
        class="mt-4 inline-flex min-h-11 items-center font-semibold text-primary-700 underline"
        >{{ t('unsubscribe.account') }}</NuxtLinkLocale
      >
    </template>

    <template v-else>
      <p class="mt-4 text-neutral-700">{{ t('unsubscribe.body') }}</p>
      <button
        type="button"
        data-testid="unsubscribe-confirm"
        class="mt-8 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary-700 focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
        :disabled="state === 'busy'"
        @click="unsubscribe"
      >
        {{ t('unsubscribe.confirm') }}
      </button>
      <p v-if="state === 'failed'" role="alert" class="mt-4 text-sm font-medium text-red-700">
        {{ t('unsubscribe.failed') }}
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { reportError } from '#engine/utils/reportError'
import { useAuthStore } from '#engine/stores/auth'

/*
 * The unsubscribe link of promotional e-mails (pili-api, docs/unsubscribe.md): no sign-in, the token in the address
 * says who it is. The page asks for a click and never unsubscribes by itself, because mail scanners open the links of
 * an e-mail on their own. The call is a plain $fetch: `$api` would attach the session of whoever is signed in here.
 */
definePageMeta({ public: true })

const { t } = useI18n()
const { brand } = useAppConfig()
const route = useRoute()
const config = useRuntimeConfig()
const authStore = useAuthStore()

const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const state = ref<'ready' | 'busy' | 'done' | 'failed' | 'invalid'>(
  token.value === '' ? 'invalid' : 'ready',
)

const statusOf = (err: unknown): unknown =>
  typeof err === 'object' && err !== null && 'status' in err ? err.status : undefined

const unsubscribe = async () => {
  state.value = 'busy'
  try {
    await $fetch('/unsubscribe', {
      baseURL: config.public.api,
      method: 'POST',
      query: { token: token.value },
      credentials: 'omit',
    })
    // The account page shows the stored profile: keep its switch in step for a customer signed in on this device.
    if (authStore.user) authStore.updateUser({ notifyMarketing: false })
    state.value = 'done'
  } catch (err: unknown) {
    // 400 and 404: the link was cut or altered; trying again cannot help.
    if ([400, 404].includes(Number(statusOf(err)))) {
      state.value = 'invalid'
      return
    }
    state.value = 'failed'
    reportError(err, 'unsubscribe')
  }
}

useSeoMeta({
  title: () => `${t('unsubscribe.title')} - ${brand.name}`,
  robots: 'noindex,nofollow',
})
</script>
