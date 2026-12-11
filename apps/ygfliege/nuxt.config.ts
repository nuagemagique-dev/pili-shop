import { defineNuxtConfig } from 'nuxt/config'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { buildCsp } from '../../layers/engine/lib/csp'

// ─────────────────────────────────────────────────────────────────────────────
// Yangguofu Malatang Liège app; the main app for ygfliege.be. Extends the
// Shared engine layer and owns everything visual: pages, components, layouts,
// Theme, assets, copy, and the brand identity (brand.ts / app.config.ts /
// Locale overrides).
//
//   #engine → the shared layer (app files import engine code via this alias;
//             Engine-internal imports keep using ~/ which resolves per-layer).
//   #brand  → this app's root, so engine files that import brand data
//             (i18n.config.ts, server/routes/robots.txt.ts) and
//             UseAppConfig().brand resolve against this brand.
// ─────────────────────────────────────────────────────────────────────────────

// An empty variable counts as unset: it falls back like a missing one (CI passes unset repository variables as '').
const envOr = (name: string, fallback: string): string => {
  const value = process.env[name]
  return value !== undefined && value !== '' ? value : fallback
}

const appDir = fileURLToPath(new URL('.', import.meta.url))

export default defineNuxtConfig({
  extends: [fileURLToPath(new URL('../../layers/engine', import.meta.url))],

  alias: {
    '#engine': fileURLToPath(new URL('../../layers/engine', import.meta.url)),
    '#brand': appDir,
  },

  css: [
    // Tailwind: theme tokens, base layer, utilities, and (imported) the commerce component vocabulary; must come first.
    '~/assets/css/tailwind.css',
    '~/assets/css/main.css',
    // YGF design tokens (--ygf-* custom properties) + page background.
    '~/assets/css/brand.css',
  ],

  // Modules that are UI/brand concerns (fonts). Engine registers the
  // Rest (i18n, pinia, sitemap, sentry); module arrays concat across layers.
  modules: ['@nuxt/fonts'],

  // Tailwind 4 runs as a Vite plugin; the theme lives in assets/css/tailwind.css.
  vite: {
    plugins: [tailwindcss()],
  },

  $meta: {
    title: 'Yangguofu Malatang Liège',
    description:
      'Yangguofu Malatang à Liège : composez votre bol de malatang, bouillon aux herbes cuit minute. Le bonheur tient dans un bol.',
  },

  app: {
    pageTransition: { name: 'page', mode: 'out-in' },
    head: {
      title: 'Yangguofu Malatang Liège',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        {
          name: 'description',
          content:
            'Yangguofu Malatang à Liège : composez votre bol de malatang, bouillon aux herbes cuit minute. Le bonheur tient dans un bol.',
        },
        { name: 'theme-color', content: '#EB6202' },
        // Light only (no dark theme): stops Android auto-dark from inverting the UI.
        { name: 'color-scheme', content: 'only light' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'icon', type: 'image/png', sizes: '512x512', href: '/icon-512.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
      ],
    },
  },

  // Inter for body text; Archivo (the display face of the redesign) is self-hosted by hand in assets/css/brand.css, its
  // variable font with the width axis the module cannot request, so the family is listed with provider 'none' below.
  // Noto Sans SC (CJK) and Noto Serif SC (the Chinese calligraphy accents, 杨国福麻辣烫)
  // Are not requested from Google Fonts any more (audit PR 6.3, P13): the module saved every unicode-range slice of a CJK
  // Family under one file name, so ~100 rules per weight (500 KB of the stylesheet) pointed at a single slice and most
  // Glyphs came from the visitor's own font anyway, at the price of a 75 KB download. The CJK glyphs are set in the
  // System's CJK font (see --font-chinese in brand.css); the accents use a 24 KB subset of Noto Serif SC, family 'YGF Accent Serif' (brand.css).
  // Inter is fetched from Google at build time and self-hosted (same origin, no runtime request to Google). The size-adjusted
  // Fallback faces are hand-written in assets/css/brand.css, so the module's generated ones are switched off (fallbacks: []).
  fonts: {
    // The module resolves every family named in a font stack: 'none' keeps Noto Sans SC (--font-chinese) a system font.
    families: [
      {
        name: 'Inter',
        provider: 'google',
        global: true,
        preload: true,
        fallbacks: [],
        weights: [400, 500, 600, 700],
        styles: ['normal'],
      },
      { name: 'Noto Sans SC', provider: 'none' },
      { name: 'Archivo', provider: 'none' },
    ],
    defaults: {
      weights: [400, 500, 600, 700],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
    },
    // Url-only sources, as before: no local() lookup of a same-named installed font.
    experimental: { disableLocalFallbacks: true },
  },

  /*
   * @sentry/nuxt module (registered by the engine layer when SENTRY_DSN is
   * set): the ygfliege-core project in the shared EU org. CI passes the DSN
   * and org/project as YGF_SENTRY_* repo variables.
   */
  sentry: {
    org: envOr('SENTRY_ORG', 'nuagemagiquedev'),
    project: envOr('SENTRY_PROJECT', 'ygfliege-core'),
    authToken: process.env.SENTRY_AUTH_TOKEN,
    sourcemaps: {
      upload: envOr('SENTRY_AUTH_TOKEN', '') !== '',
      injectDebugIds: envOr('SENTRY_AUTH_TOKEN', '') !== '',
    },
  },

  // The brand's own static pages join the engine's list of pages answered from memory (see the engine nuxt.config).
  runtimeConfig: {
    staticPageCache: { pages: ['about', 'concept'] },
    // The composer-only shop (data/composer.ts): NUXT_PUBLIC_COMPOSER_ONLY=false brings the full menu back.
    // The composer announced but not open yet (data/composer.ts): /menu is a "coming soon" page and no price shows
    // anywhere on the site; NUXT_PUBLIC_COMPOSER_COMING_SOON=false opens the composer.
    public: { composerOnly: true, composerComingSoon: true },
  },

  // The engine's CSP plus Google's hosts, for the Google Ads tag of brand.googleAdsId (loaded after cookie consent).
  routeRules: {
    '/**': { headers: { 'Content-Security-Policy': buildCsp({ googleAds: true }) } },
  },

  // Per-subdirectory long cache headers for static assets. Nitro's
  // Public-asset handler sets Cache-Control directly; routeRules headers
  // Don't override it.
  nitro: {
    publicAssets: [
      { baseURL: '/images', dir: `${appDir}public/images`, maxAge: 60 * 60 * 24 * 365 },
      { baseURL: '/videos', dir: `${appDir}public/videos`, maxAge: 60 * 60 * 24 * 365 },
    ],
  },
})
