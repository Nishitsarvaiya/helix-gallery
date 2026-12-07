<script setup lang="ts">
import { useExperienceStore } from '~/stores/experience'
import { fadeTransition } from '~/utils/transitions'

definePageMeta({
  pageTransition: fadeTransition,
  // Leaving the spiral for About: collapse the cards while the canvas fades.
  middleware(_to, from) {
    if (import.meta.server) return
    if (from.path === '/') useExperienceStore().experience?.world?.hide()
  },
})

useHead({ title: 'About / Helix Study' })
</script>

<template>
  <main>
    <AboutScrollText />
    <AboutMarquee />
    <AboutLinks />
  </main>
</template>
