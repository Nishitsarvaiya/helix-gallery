<script setup lang="ts">
import { useExperienceStore } from '~/stores/experience'
import { useHomeViewStore } from '~/stores/ui'
import { fadeTransition } from '~/utils/transitions'

definePageMeta({
  pageTransition: fadeTransition,
  /**
   * Coming BACK to home from another page in spiral mode: bloom the cards
   * again. 300ms lets the canvas fade back in first.
   * (On first load the loader's enter button does this instead.)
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
</script>

<template>
  <main class="home">
    <HomeLoader />
    <HomeProjectList />
    <HomeProjectHover v-if="hover" />
  </main>
</template>

<style scoped>
.home { width: 100%; }
</style>
