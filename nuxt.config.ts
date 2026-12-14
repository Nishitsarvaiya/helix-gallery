// https://nuxt.com/docs/api/configuration/nuxt-config
import { projects } from './data/projects'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },

  modules: ['@pinia/nuxt'],

  // The original is fully prerendered (`nuxt generate`): every route is static
  // HTML with the store state inlined. First paint needs no API and no server.
  ssr: true,
  nitro: {
    prerender: { crawlLinks: true, routes: ['/', '/about', ...projects.map((p) => `/projects/${p.slug}`)] },
  },

  css: ['~/assets/css/main.css'],

  app: {
    head: {
      title: 'Helix Study',
      htmlAttrs: { lang: 'en' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'A study rebuild of a WebGL helix portfolio.' },
      ],
      script: [
        {
          // Runs before first paint: pick the theme (saved choice, else the system
          // preference) so a dark-mode visitor never sees a white flash. Keep the
          // storage key in sync with useThemeStore in stores/ui.ts.
          tagPosition: 'head',
          innerHTML: `(function(){try{var t=localStorage.getItem('helix-theme');if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='light'}})()`,
        },
      ],
    },
  },

  // Nuxt inlines each page's component CSS into the HTML (`inlineStyles`), so
  // the first paint doesn't wait on a stylesheet request. That's why the
  // original's HTML has many <style> blocks. On by default for SSR.
  features: { inlineStyles: true },

  vite: {
    // Shaders are imported with `?raw`, so no GLSL plugin is needed.
    assetsInclude: ['**/*.vert', '**/*.frag'],
  },
})
