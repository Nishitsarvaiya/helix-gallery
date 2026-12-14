<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { gsap } from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { useExperienceStore } from '~/stores/experience'
import { useAudioStore } from '~/stores/ui'

/**
 * Loader + sound gate.
 * The original plays a Lottie here and waits for both (a) the Lottie's end and
 * (b) `isReady` before showing the buttons. This study swaps the Lottie for the
 * eased percentage counter, so it's one condition: isReady.
 */
const exp = useExperienceStore()
const { isReady, hasEntered, progress } = storeToRefs(exp)
const audioStore = useAudioStore()
const audio = useAudio()

const tagline = ref<HTMLElement | null>(null)
let split: SplitText | null = null

onMounted(() => {
  if (!tagline.value) return
  // Lines start pushed up and invisible; their parent `.line` is overflow:hidden,
  // so each line appears to slide out from behind a mask.
  split = new SplitText(tagline.value, { type: 'lines', linesClass: 'line', mask: 'lines' })
  gsap.set(split.lines, { yPercent: 100 })
})

watch(isReady, (ready) => {
  if (ready && split) gsap.to(split.lines, { yPercent: 0, duration: 0.7, ease: 'power3.out', stagger: 0.1 })
}, { immediate: false })

onBeforeUnmount(() => split?.revert())

function enter(withSound: boolean) {
  if (!withSound) {
    audio.mute(true)
    audioStore.setEnabled(false)
  }
  // This click is the user gesture that unlocks audio (no ambient loop any more).
  audio.play('click')
  exp.setHasEntered()
}
</script>

<template>
  <Transition name="loader">
    <div v-if="!hasEntered" class="loader">
      <p ref="tagline" class="tagline">a study of a webgl helix portfolio, rebuilt from scratch</p>
      <div class="actions" :class="{ show: isReady }">
        <button class="enter" @click="enter(true)">enter with sound</button>
        <button class="quiet u-link" @click="enter(false)">enter without sound</button>
      </div>
      <p class="count">{{ Math.round(progress).toString().padStart(3, '0') }}</p>
    </div>
  </Transition>
</template>

<style scoped>
.loader {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: var(--bg);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 32rem;
  /* Leave = slide the whole sheet down, revealing the canvas beneath. */
  transition: transform 0.6s var(--ease-quad-in-out);
}
.loader-leave-to { transform: translateY(100%); }

.tagline { font-size: 24rem; font-weight: 500; max-width: 320px; text-align: center; }
.tagline :deep(.line) { display: block; }

.actions { display: flex; flex-direction: column; align-items: center; gap: 20rem; opacity: 0; pointer-events: none; transition: opacity 0.3s ease-out 0.2s; }
.actions.show { opacity: 1; pointer-events: auto; }
.enter { background: var(--surface); color: var(--on-surface); padding: 14rem 22rem; border-radius: 9999px; corner-shape: squircle; font-weight: 500; }
.quiet { font-size: 14rem; opacity: 0.7; }

.count {
  position: absolute;
  left: var(--grid-margin);
  bottom: var(--grid-margin);
  font-size: 64rem;
  font-weight: 600;
  /* Tabular figures so the counter doesn't jitter as digits change width. */
  font-variant-numeric: tabular-nums;
}
</style>
