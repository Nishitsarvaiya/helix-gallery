<script setup lang="ts">
import { useExperienceStore } from '~/stores/experience'
import { useHomeViewStore } from '~/stores/ui'
import { fadeTransition } from '~/utils/transitions'

definePageMeta({
  pageTransition: fadeTransition,
  /**
   * Coming BACK to home from another page in spiral mode: bloom the cards
   * again. 300ms lets the canvas fade back in first.
   * (On first load, entering through HomeLoader does this instead.)
   */
  middleware(to, from) {
    if (import.meta.server) return
    const exp = useExperienceStore()
    const view = useHomeViewStore()
    if (from.path !== '/' && exp.hasEntered && view.mode === 'spiral') {
      setTimeout(() => exp.experience?.world?.reveal(), 300)
    }
  },
})
</script>

<template>
  <main class="home">
    <!-- Preloader + "enter with / without sound" gate. Its click is the user
         gesture that unlocks audio, and entering blooms the cards in. -->
    <HomeLoader />
    <HomeProjectList />
    <HomeSpiralTitle />
  </main>
</template>

<style scoped>
.home { width: 100%; }
</style>
