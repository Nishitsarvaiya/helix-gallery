<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useExperienceStore } from '~/stores/experience'
import { useHomeViewStore } from '~/stores/ui'
import { fadeTransition } from '~/utils/transitions'

definePageMeta({
  pageTransition: fadeTransition,
  /**
   * Coming BACK to home from another page in spiral mode: bloom the cards
   * again. 300ms lets the canvas fade back in first.
   * (On first load, the watcher below does this instead.)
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

/**
 * The preloader (HomeLoader, the "enter with / without sound" gate) is disabled: the
 * cards bloom in by themselves once the textures have loaded. It watches targetProgress,
 * the real progress; `isReady` waits about 4s more for the loader's counter to catch up.
 * Sounds unlock on the visitor's first click.
 * To bring the loader back: render <HomeLoader /> and remove this watcher.
 */
const exp = useExperienceStore()
const { targetProgress, hasEntered } = storeToRefs(exp)
watch(targetProgress, (loaded) => { if (loaded === 100 && !hasEntered.value) exp.setHasEntered() }, { immediate: true })
</script>

<template>
  <main class="home">
    <HomeProjectList />
    <HomeSpiralTitle />
  </main>
</template>

<style scoped>
.home { width: 100%; }
</style>
