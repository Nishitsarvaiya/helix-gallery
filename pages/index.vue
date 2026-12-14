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
   * (On first load the isReady watcher below does this instead.)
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

const { hover } = useDevice()

/**
 * The preloader (HomeLoader, the "enter with / without sound" gate) is disabled.
 * Instead the site enters by itself as soon as the textures are loaded, and the
 * cards bloom in with no click. Ambient sound starts on the first click or key
 * press instead (see plugins/audio.client.ts), because browsers block audio until then.
 * To bring the loader back: render <HomeLoader /> again and remove this watcher.
 */
const exp = useExperienceStore()
const { isReady, hasEntered } = storeToRefs(exp)
watch(isReady, (ready) => { if (ready && !hasEntered.value) exp.setHasEntered() }, { immediate: true })
</script>

<template>
  <main class="home">
    <HomeProjectList />
    <HomeProjectHover v-if="hover" />
  </main>
</template>

<style scoped>
.home { width: 100%; }
</style>
