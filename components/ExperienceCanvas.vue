<script setup lang="ts">
import Experience from '~/experience/Experience'
import type { Project } from '~/data/projects'
import { useExperienceStore } from '~/stores/experience'
import { useContentStore } from '~/stores/ui'

const canvas = ref<HTMLCanvasElement | null>(null)
const store = useExperienceStore()
const content = useContentStore()
const route = useRoute()
const router = useRouter()
const audio = useAudio()

const onHome = computed(() => route.path === '/')

onMounted(() => {
  if (!canvas.value) return
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#ffffff'
  const experience = new Experience(canvas.value, content.projects, bg)
  store.setExperience(experience)

  // Three -> Vue bridge. The scene says what happened; Vue decides what that means.
  experience.logics.on('openProject', (project: Project) => {
    audio.play('longclick')
    router.push(`/projects/${project.slug}`)
  })
  experience.logics.on('hoverProject', (project: Project | null) => {
    if (project) audio.play('hover')
  })

  // A deep link (e.g. /projects/x) never shows the loader, so skip the gate.
  if (!onHome.value) store.hasEntered = true
  if (!onHome.value) experience.pause()
})

/**
 * Pause the loop off the home page, but only after 500ms: long enough for the
 * cards' hide() animation to finish playing behind the fading canvas. Coming
 * back resumes immediately.
 */
let pauseTimer: ReturnType<typeof setTimeout> | undefined
watch(onHome, (home) => {
  const exp = store.experience
  if (!exp) return
  clearTimeout(pauseTimer)
  if (home) exp.resume()
  else pauseTimer = setTimeout(() => exp.pause(), 500)
})

onBeforeUnmount(() => {
  clearTimeout(pauseTimer)
  store.destroy()
})
</script>

<template>
  <canvas ref="canvas" class="webgl" :class="{ hide: !onHome }" />
</template>

<style scoped>
.webgl {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  z-index: 0;
  /* Fade via opacity: compositor-only, no repaint of the canvas. */
  transition: opacity 0.5s ease-out;
}
.webgl.hide {
  opacity: 0;
  pointer-events: none;
}
</style>
