<script setup lang="ts">
import Experience from '~/experience/Experience'
import type { Project } from '~/data/projects'
import { useExperienceStore } from '~/stores/experience'
import { useContentStore, useThemeStore } from '~/stores/ui'

const canvas = ref<HTMLCanvasElement | null>(null)
const store = useExperienceStore()
const content = useContentStore()
const route = useRoute()
const router = useRouter()
const audio = useAudio()
const theme = useThemeStore()

/** The current theme's text colour (CSS --fg), for the bead column and the clouds. */
function pageColors() {
  return { fg: getComputedStyle(document.documentElement).getPropertyValue('--fg').trim() || '#101114' }
}

const onHome = computed(() => route.path === '/')

onMounted(() => {
  if (!canvas.value) return
  const experience = new Experience(canvas.value, content.projects, pageColors())
  store.setExperience(experience)

  // Three -> Vue bridge. The scene says what happened; Vue decides what that means.
  experience.logics.on('openProject', (project: Project) => {
    audio.play('longclick')
    router.push(`/projects/${project.slug}`)
  })
  experience.logics.on('hoverProject', (project: Project | null) => {
    if (project) audio.play('hover')
  })
  // Gear ratchet while the spiral turns. The tick RATE follows the scroll speed
  // (one per tooth, see World.updateGear). Speed only changes the LOUDNESS; the
  // playback rate stays 1 so the click never takes on a pitch.
  // |velocity| ~0.02 slow .. 0.3+ fling.
  experience.logics.on('gearTick', (speed: number) => {
    const t = Math.min(speed / 0.3, 1)
    audio.play('gear', { volume: 0.6 + 0.4 * t })
  })

  // A deep link (e.g. /projects/x) never shows the loader, so skip the gate.
  if (!onHome.value) store.hasEntered = true
  if (!onHome.value) experience.pause()
})

// Theme switch: data-theme is already updated on <html> (the store does that
// synchronously), so the CSS tokens are current; push them into the scene.
// flush 'sync': recolour inside the same call as the toggle, so ThemeButton's
// view transition captures a canvas that's already in the new theme.
watch(() => theme.theme, () => store.experience?.setColors(pageColors()), { flush: 'sync' })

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
