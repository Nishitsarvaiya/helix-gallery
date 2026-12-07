import { defineStore } from 'pinia'
import { markRaw } from 'vue'
import type Experience from '~/experience/Experience'

// Not state: just a handle to stop the easing loop.
let cancelEase: (() => void) | null = null

/**
 * Glue between the Three Experience and the UI.
 *
 * `progress` is EASED, not raw. Raw load progress jumps 0 -> 33 -> 100 with
 * three files. The loader counter instead chases `targetProgress` at 2% of the
 * gap per frame, so it always reads as a smooth count-up. `isReady` flips only
 * when the eased value has actually arrived near 100, so the "enter" button
 * never appears while the counter still says 74%.
 *
 * `markRaw`: the Experience is a big graph of Three objects. If Pinia made it
 * reactive, Vue would wrap every Vector3 in a Proxy, and every `position.set()`
 * at 60fps would go through Vue's dependency tracking. markRaw opts the whole
 * object out. This is one of the biggest "why is my R3F/Vue + Three slow"
 * traps, so it's worth remembering.
 */
export const useExperienceStore = defineStore('experience', {
  state: () => ({
    experience: null as Experience | null,
    progress: 0,
    targetProgress: 0,
    isReady: false,
    hasEntered: false,
  }),
  actions: {
    setExperience(experience: Experience) {
      this.experience = markRaw(experience)
      const { resources } = experience

      const sync = () => { this.targetProgress = (resources.loaded / Math.max(resources.toLoad, 1)) * 100 }
      sync()
      resources.on('fileLoaded', sync)
      resources.on('ready', () => { this.targetProgress = 100 })

      let raf = 0
      const ease = () => {
        this.progress += (this.targetProgress - this.progress) * 0.02
        if (this.targetProgress === 100 && 100 - this.progress < 0.5) {
          this.progress = 100
          this.isReady = true
          return // stop the loop, nothing left to ease
        }
        raf = requestAnimationFrame(ease)
      }
      raf = requestAnimationFrame(ease)
      cancelEase = () => cancelAnimationFrame(raf)
    },

    /** Called by the loader's enter buttons, or automatically on deep links. */
    setHasEntered() {
      this.hasEntered = true
      // Small delay so the loader's slide-out has started before cards bloom.
      setTimeout(() => this.experience?.world?.reveal(), 200)
    },

    destroy() {
      cancelEase?.()
      this.experience?.destroy()
      this.experience = null
      this.progress = this.targetProgress = 0
      this.isReady = false
    },
  },
})
