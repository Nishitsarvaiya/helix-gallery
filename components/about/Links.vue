<script setup lang="ts">
import { useContentStore } from '~/stores/ui'
const { socialLinks, email } = useContentStore()
const audio = useAudio()
</script>

<template>
  <section class="links">
    <a v-for="l in socialLinks" :key="l.label" :href="l.url" target="_blank" rel="noopener noreferrer" @mouseenter="audio.play('hover')">{{ l.label.toLowerCase() }}</a>
    <a :href="`mailto:${email}`" class="mail u-link">{{ email }}</a>
  </section>
</template>

<style scoped>
.links { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8rem; padding: var(--grid-margin); }
a:not(.mail) { font-size: 64rem; font-weight: 600; transition: opacity 0.3s ease, color 0.3s ease; }
.mail { margin-top: 40rem; font-size: 16rem; opacity: 0.6; }
@media (hover: hover) and (pointer: fine) {
  .links:has(a:not(.mail):hover) a:not(.mail):not(:hover) { opacity: 0.35; }
  a:not(.mail):hover { color: var(--accent); }
}
</style>
