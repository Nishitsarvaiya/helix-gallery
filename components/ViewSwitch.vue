<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useExperienceStore } from '~/stores/experience'
import { useHomeViewStore } from '~/stores/ui'

const exp = useExperienceStore()
const view = useHomeViewStore()
const { mode } = storeToRefs(view)
const audio = useAudio()

/**
 * The whole spiral <-> list switch is two independent animations started together:
 *  - Three: world.hide()/reveal() (staggered damped lerps, see World.ts)
 *  - DOM:   ProjectList's <Transition :css="false"> GSAP stagger
 * Neither knows about the other. Their timings are just tuned to overlap.
 */
function set(next: 'spiral' | 'list') {
  if (mode.value === next) return
  view.setMode(next)
  audio.play(next)
  if (next === 'spiral') exp.experience?.world?.reveal()
  else exp.experience?.world?.hide()
}
</script>

<template>
  <div class="switch">
    <div v-for="m in (['spiral', 'list'] as const)" :key="m" class="item" :class="{ active: mode === m }">
      <!-- Two stacked copies of the label: hover rolls the first out and the second in. -->
      <button @click="set(m)"><span>{{ m }}</span><span aria-hidden="true">{{ m }}</span></button>
    </div>
  </div>
</template>

<style scoped>
.switch {
  position: fixed;
  top: calc(var(--grid-margin) + 4rem);
  left: 50%;
  transform: translateX(-50%);
  z-index: 20;
  display: flex;
  gap: 24rem;
}
.item { opacity: 0.4; transition: opacity 0.3s ease-out; font-weight: 500; }
.item.active { opacity: 1; }
button { position: relative; overflow: hidden; display: block; }
span { display: block; transition: transform 0.35s var(--ease-spring), opacity 0.3s ease; }
span:nth-child(2) { position: absolute; inset: 0; transform: translateY(-100%); opacity: 0; }
button:hover span:first-child, .active span:first-child { transform: translateY(100%); opacity: 0; }
button:hover span:nth-child(2), .active span:nth-child(2) { transform: translateY(0); opacity: 1; }
</style>
