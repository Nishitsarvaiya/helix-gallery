<script setup lang="ts">
/**
 * "Keep scrolling to go to the next project" gesture.
 *
 * Once the page is at the very bottom, further wheel deltas (which no longer
 * scroll anything) are accumulated up to 1000px. A bar shows the fill;
 * reaching 1 navigates.
 *
 * Two details make it feel right:
 *  - The bar is DAMPED toward the accumulated value (0.1 up, 0.05 down), so it
 *    never jumps with chunky mouse-wheel notches.
 *  - If no wheel event arrives for 150ms, it resets. You have to *keep*
 *    scrolling; a single flick and stop drains back to zero.
 */
const props = defineProps<{ path: string }>()
const router = useRouter()
const audio = useAudio()

const MAX = 1000
const shown = ref(0)
let target = 0
let accumulated = 0
let atBottom = false
let lastWheel = 0
let raf = 0

function tick() {
  shown.value += (target - shown.value) * (target === 0 ? 0.05 : 0.1)
  if (atBottom && performance.now() - lastWheel > 150) { target = 0; accumulated = 0 }
  raf = requestAnimationFrame(tick)
}

function onScroll() {
  const bottom = window.innerHeight + window.scrollY >= document.body.offsetHeight - 2
  if (!bottom) { target = 0; accumulated = 0 }
  atBottom = bottom
}

function onWheel(e: WheelEvent) {
  if (!atBottom || e.deltaY <= 0) return
  lastWheel = performance.now()
  accumulated = Math.min(accumulated + e.deltaY, MAX)
  target = accumulated / MAX
  if (target >= 1) {
    atBottom = false
    setTimeout(() => { audio.play('longclick'); router.push(props.path) }, 300)
  }
}

onMounted(() => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('wheel', onWheel, { passive: true })
  onScroll()
  tick()
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  window.removeEventListener('scroll', onScroll)
  window.removeEventListener('wheel', onWheel)
})
</script>

<template>
  <div class="track">
    <!-- scaleY, not height: transform-only, so no layout each frame. -->
    <div class="fill" :style="{ transform: `scaleY(${shown})` }" />
  </div>
</template>

<style scoped>
.track {
  position: absolute;
  right: var(--grid-margin);
  top: 50%;
  translate: 0 -50%;
  width: 6rem;
  height: 40vh;
  border-radius: 100rem;
  overflow: hidden;
  background: var(--fg-dim); /* was #ffffff22: invisible on the light theme */
}
.fill { height: 100%; background: var(--fg); border-radius: 100rem; transform-origin: center; }
</style>
