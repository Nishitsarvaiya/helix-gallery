<script setup lang="ts">
import gsap from 'gsap'

/**
 * Cartoon hand that replaces the native cursor (mouse devices only): it points by
 * default and gives a thumbs-up over anything clickable.
 *
 * - Position is written straight from pointermove, with no easing: a pointer that
 *   lags feels broken. Only the tilt, hover and press are animated.
 * - The native cursor is hidden with `html.has-cursor` (main.css), added on the
 *   first mouse move, so there is never a moment with no cursor at all.
 * - Hover: DOM targets are matched with closest(). The WebGL cards aren't DOM, so
 *   for the canvas we read the inline cursor World.ts sets. That's checked every
 *   frame because cards also move under a still mouse.
 * - It has its own view-transition-name, so it keeps moving during the theme
 *   reveal instead of freezing into the page snapshot.
 */
const CLICKABLE = 'a, button, [role="button"], label, summary, [data-clickable]'
const MAX_TILT = 24 // degrees
const TILT_PER_PX = 0.75 // degrees per px moved in a frame
const TILT_EASE = 0.16

const { hover: hasMouse } = useDevice()

const root = ref<HTMLElement | null>(null)
const tiltEl = ref<HTMLElement | null>(null)
const visible = ref(false)
const pointing = ref(false)
const pressed = ref(false)

let x = 0
let lastX = 0
let tilt = 0
let target: Element | null = null
let reducedMotion = false

const onMove = (e: PointerEvent) => {
  if (e.pointerType === 'touch') return
  x = e.clientX
  target = e.target instanceof Element ? e.target : null
  if (root.value) root.value.style.transform = `translate3d(${x}px, ${e.clientY}px, 0)`
  if (!visible.value) {
    lastX = x // no tilt kick from where it left the window
    visible.value = true
    document.documentElement.classList.add('has-cursor')
  }
}
// Fires without a mouse move too, when the page scrolls under the pointer.
const onOver = (e: PointerEvent) => {
  if (e.pointerType !== 'touch') target = e.target instanceof Element ? e.target : null
}
const onDown = (e: PointerEvent) => { if (e.pointerType !== 'touch') pressed.value = true }
const onUp = () => { pressed.value = false }
const onLeave = () => { visible.value = pressed.value = false }

const tick = () => {
  if (!visible.value) return
  pointing.value = target instanceof HTMLCanvasElement
    ? target.style.cursor === 'pointer'
    : !!target?.isConnected && !!target.closest(CLICKABLE)

  if (reducedMotion || !tiltEl.value) return
  const goal = gsap.utils.clamp(-MAX_TILT, MAX_TILT, (x - lastX) * TILT_PER_PX)
  lastX = x
  tilt += (goal - tilt) * TILT_EASE
  tiltEl.value.style.transform = `rotate(${tilt.toFixed(2)}deg)`
}

const start = () => {
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.addEventListener('pointermove', onMove, { passive: true })
  window.addEventListener('pointerover', onOver, { passive: true })
  window.addEventListener('pointerdown', onDown, { passive: true })
  window.addEventListener('pointerup', onUp, { passive: true })
  window.addEventListener('pointercancel', onUp, { passive: true })
  document.documentElement.addEventListener('mouseleave', onLeave)
  gsap.ticker.add(tick)
}
const stop = () => {
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerover', onOver)
  window.removeEventListener('pointerdown', onDown)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onUp)
  document.documentElement.removeEventListener('mouseleave', onLeave)
  document.documentElement.classList.remove('has-cursor')
  gsap.ticker.remove(tick)
}

watch(hasMouse, (has) => { if (has) start() })
onBeforeUnmount(stop)
</script>

<template>
  <div v-if="hasMouse" ref="root" class="cursor" :class="{ visible, pointing, pressed }" aria-hidden="true">
    <div ref="tiltEl" class="pivot">
      <svg class="hand point" viewBox="0 0 128 128">
        <path class="outline" d="M75.5 123.9C69.3 122.4 65.5 117.7 64.5 110.3C64.1 107.4 64.4 107.6 59.6 106.8C36.9 103.1 15.8 92.5 10.8 82.3C4.6 69.5 12.4 58.7 29 57.2C31.5 56.9 31.6 56.7 30.3 54.8C25.5 47.5 20.7 42.1 6.8 28.8C-0.5 21.8 -1.9 16.5 1.8 9.1C9.1 -5.8 33.9 -1.4 48.8 17.4C51 20.1 50.7 20 54.1 19C58.1 17.8 64 18.3 68.3 20.4C70.2 21.3 70.2 21.3 71.9 20.5C85 14.9 100.1 22.5 107.6 38.7C111.8 47.7 115.2 62.6 115.2 71.9C115.2 74.9 115.2 74.9 117.1 76.2C122.8 79.9 125.4 88.2 122.8 94.4C116.5 109.8 88.6 127.1 75.5 123.9Z" />
        <path class="shade" d="M77 118.8C72.7 117.8 70.4 115.1 69.9 110.4C69.1 103.5 71.3 99.3 78.5 93.7C79.9 92.6 78.9 92.8 76.6 93.9C73 95.8 70.2 98.4 68.7 101.5C68 102.8 68 102.8 66.4 102.6C57 101.5 43.2 97.9 35.6 94.4C34.8 94 33.5 93.4 32.6 93.1C6.6 81.9 7.8 62.6 34.5 62.1C37.8 62.1 40 61.9 40.1 61.7C40.2 61.5 38.8 58.7 37.8 57C30.9 45.5 25.1 38.5 13.9 28.4C5.1 20.5 4.1 18.5 5.8 13.1C8.9 3.9 20.8 2.8 33.6 10.6C35.5 11.7 39.2 14.8 41.3 17.1C45.3 21.2 52.5 31.1 54.5 35.1C55.1 36.3 55.9 37.1 55.9 36.6C55.9 35.4 54.2 29.8 53.1 27.3C52.2 25.3 53.1 24.5 56.9 23.8C63.8 22.7 74.5 29.9 74.5 35.6C74.5 35.9 74.6 36.1 74.8 36.1C75.5 36.1 75 31.6 73.7 27.8C73.1 26 73.3 25.7 75.1 25.2C86.8 22.1 95.6 26.7 102.2 39.6C106.3 47.5 109.9 63.1 110 72.6C110 76.6 110 76.5 107.5 77.1C105.2 77.6 100.5 80.2 101 80.7C101.1 80.8 102.4 80.5 104 80.1C119.2 76 123.8 89.7 111.2 101.8C99.6 113.1 84.5 120.6 77 118.8Z" />
        <path class="white" d="M77.8 113.9C67.7 111.3 69.5 97 80.3 93C80.6 92.9 80.6 92.8 80.4 92.5C80.2 92.3 79.5 92.4 77.8 93.2C74.4 94.6 60 95.2 52.6 94.3C47.8 93.6 44 93 42.3 92.6C41.4 92.4 40.1 92.1 39.4 91.9C19.5 87 7.4 71.9 18.6 65.9C23.9 63 26.3 62.5 34.7 62.3C39.3 62.2 40.8 62.3 42 62.7C47.2 64.2 50 61.1 47.6 56.6C47.3 56.1 47.1 55.6 47.1 55.5C47.1 55.3 46.4 54.2 44.3 51C41.9 47.5 34.8 41.5 25.2 34.9C11.3 25.4 5.3 17.1 7.6 10.4C9.4 4.8 21.3 4 30.3 8.9C30.8 9.2 31.4 9.5 31.8 9.7C36.1 12 41 16.4 45 21.5C49.3 27 53.1 32.9 55.2 36.9C57.2 40.8 58.5 39.1 57.1 34.4C56.6 32.7 56.3 32 54.2 28.6C52.5 25.8 52.6 25.3 54.8 24.5C62.1 21.9 71.5 27.1 74.2 35.3C75.2 38.4 76.3 38 76.3 34.6C76.3 32.2 75.8 30.9 74.3 28.1C73 25.9 73 26 76.2 25.1C90 21.2 101.4 31.7 106.9 53.5C110.9 69.4 111 76 107.3 76.9C104.2 77.8 100.4 80 100.4 81C100.4 81.6 100.2 81.6 102.5 80.8C112.3 77.2 119.3 86.3 113 94.5C112.9 94.8 112.5 95.4 112.3 95.8C111.8 96.9 107 102 105.7 102.8C98.6 107.6 96.7 108.8 94.7 109.8C91.9 111.1 90.4 111.7 89.9 111.7C89.6 111.7 89.3 111.8 89.2 112C89.1 112.1 88.2 112.4 87.1 112.7C86 113 84.7 113.3 84.2 113.5C83.1 113.8 78.7 114.1 77.8 113.9Z" />
      </svg>
      <svg class="hand thumb" viewBox="0 0 128 128">
        <path class="outline" d="M51.2 133.8C46.2 133 41 129.4 38.4 124.8C37.6 123.2 37.6 123.2 34.6 123.3C21.9 123.7 12.5 115.2 12.5 103.4C12.5 101 12.5 101 10.4 99.9C-2.9 93.3 -3.4 75.3 9.5 64.1C13.1 61.1 17.3 58.4 24.4 54.9C33.2 50.6 33.1 51.2 25.3 46.7C8.5 37.2 7.9 12.1 24.3 2.5C35.8 -4.3 42.4 1.2 52.9 26.4C55.4 32.2 59.4 35.6 66.8 38.1C70.5 39.3 72.5 40.2 75.6 41.9C77.2 42.8 79.7 44.6 82 46.5C83.8 48 84.9 48.7 86.1 49.1C105.2 54.9 111.5 81.6 97.3 96.8C96.3 97.9 95.4 99 95.4 99.2C95.3 103.6 87.4 113.3 82 115.8C81.5 116 80.4 117.2 79.5 118.5C71.1 130.1 61.3 135.3 51.2 133.8Z" />
        <path class="shade" d="M52.2 128.6C45.1 127.6 40 120.7 44.6 118.2C53.7 113.2 60.5 103.8 61.6 94.7C62.2 89.3 72.9 91.6 75.9 97.9C79.5 105.1 75.8 114.8 65.8 124.8C63 127.6 57.1 129.2 52.2 128.6ZM28.6 117.5C24 116.2 20.7 113.4 19.1 109.4C18.8 108.7 18.4 107.7 18.3 107.3C17.8 106.3 17.6 101.3 17.9 100.1C18.2 99.1 18.3 99.1 20.2 98.7C29.5 97.2 41.8 89.2 46.9 81.4C47.4 80.6 47.9 80 48 80C48.7 80 53 83 54.6 84.5C58.5 88.4 59.2 94.5 56.3 100.9C55.9 101.7 55.6 102.5 55.6 102.6C55.6 103.3 51.8 108.1 49.7 110.1C42.7 116.8 35.2 119.4 28.6 117.5ZM79.4 110.8C79.4 110.6 79.8 109.4 80.2 108.2C83.9 97 74.4 86.3 64 90.1C61.8 90.8 61.4 90.8 61.4 89.8C61.4 89.5 61.2 88.5 60.9 87.8C60.3 86.1 60.6 85.6 61.8 86.1C63.2 86.7 70.2 86.6 72.2 86C74.6 85.3 74.3 84.9 71.1 84.9C60.8 84.9 50.3 77.9 50.3 70.9C50.3 60.4 41.8 57 29.8 62.7C28 63.5 26.5 64.4 26.5 64.6C26.5 65 26.9 65 27.9 64.4C45 55.6 53.4 72.7 38.2 85.4C37.3 86.2 36.4 86.9 36.4 87C34.4 89.2 25.4 93.6 20.8 94.7C4.5 98.4 -0.6 79.2 13.5 67.6C17.3 64.6 20.4 62.7 28.6 58.6C35.6 55.2 36.9 54.1 36.9 51.5C36.9 48.2 34.8 46.1 27.7 42C16.4 35.7 14.3 23.8 22.3 11.6C30.2 -0.4 37.8 3.9 46.8 25.3C51.4 36.4 54.2 39 65.9 43.4C73.4 46.1 75.7 47.7 79.6 52.5C83 56.7 86.7 64.6 86.7 67.6C86.7 69 87.2 68.4 87.4 66.7C87.6 63.8 87.1 60.2 85.8 57C84.8 54.3 84.8 54.3 85.7 54.6C89.4 55.5 94.7 60.7 97.3 66C100.2 71.8 100.9 79.8 98.9 84.5C98.8 84.8 98.4 85.6 98.2 86.3C97.5 87.9 95.3 91.3 94.3 92.3C93.3 93.3 93 93 92.7 90.6C92.4 88.8 91.2 84.9 90.4 83.3C89.6 81.9 89.3 83.1 89.9 85.6C90.9 90.4 89.7 100.5 87.7 103C87.5 103.2 87.2 103.9 86.9 104.5C85.8 106.9 79.4 112.3 79.4 110.8Z" />
        <path class="white" d="M50.5 128C47.2 126.9 44.4 124.5 42.9 121.5C42 119.8 42 119.8 44.4 118.5C50.1 115.4 56.2 109.2 58.8 104C60.2 101.4 62.8 100.9 66.9 102.4C81 107.7 64.9 133 50.5 128ZM29.8 117.6C26.1 116.7 23.8 115.5 21.7 113.2C17.3 108.2 16.3 98.9 20.2 98.9C23.9 98.9 33.3 94.4 39.1 89.9C39.9 89.2 42.8 89.2 43.2 89.9C43.3 90.1 43.6 90.2 43.8 90.2C49.1 90.2 51.9 100.2 48.5 107C46.6 110.7 40.2 116.9 38.3 116.9C38.1 116.9 37.8 117.1 37.6 117.3C37.3 117.6 30.9 117.9 29.8 117.6ZM83.8 99C83.8 95.4 80.6 90.6 76.4 88C74.6 86.8 74.6 86.6 76.3 85.8C78.8 84.6 80.3 82.3 78.2 82.9C73.9 84.2 64.3 81.7 59.4 78C54.2 74.2 50.3 70.3 50.3 68.9C50.3 63.6 46 59.8 40 59.8C35.8 59.8 34.5 60.2 28.9 62.9C24.7 64.9 23.5 66.6 27.4 64.9C30.8 63.5 31.2 63.4 32.9 63.4C39.7 63.1 44.5 72.9 41.1 80C38.7 85 33.1 89.8 26.6 92.5C25.3 93 24 93.5 23.7 93.7C13.7 97.9 5.1 92.5 5.6 82.5C6.1 73.7 12.1 67 25.3 60.5C35.3 55.5 35.7 55.3 36.6 53.4C38.3 50 36 46.4 29.8 43C28.9 42.5 27.7 41.8 27.2 41.6C26.7 41.3 26.1 40.9 25.7 40.8C24.9 40.4 21 36.7 20.5 35.8C16.6 28.8 16.8 22.4 21 14.1C27.1 2.4 37.8 3.1 40.8 15.5C41.5 18.1 42.2 22.4 42.2 23.6C42.2 32.4 47.8 39.9 57.6 44.2C59 44.8 59.3 44.9 64.9 46.9C72.8 49.8 75.4 51 78.4 53.3C82.5 56.5 84.9 60.6 86.4 67C87.2 70.2 87.7 68.5 87.5 63.9C87.3 60.7 87 59.5 85.8 56.5C84.9 54.2 85.8 54.3 89.5 56.9C97 62.3 101.1 72.4 99.5 81.5C98.5 86.7 93.1 95.5 93.1 91.8C93.1 90.4 91.8 85.8 90.7 83.4C89.9 81.7 89.2 81.5 89.4 83.2C90.2 88.3 89.9 91.2 88.1 94.4C87.9 94.7 87.5 95.4 87.2 96C85.6 99 83.8 100.6 83.8 99Z" />
      </svg>
    </div>
  </div>
</template>

<style scoped>
/* A zero-size point at the mouse; everything pivots around it, so the tip of
   the finger (or thumb) stays on the exact click position. */
.cursor {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 2000; /* above the preloader (1000) */
  width: 0;
  height: 0;
  opacity: 0;
  pointer-events: none;
  will-change: transform;
  view-transition-name: cursor;
}
.cursor.visible { opacity: 1; }
.pivot { width: 0; height: 0; }

.hand {
  --size: 36px;
  /* The tip of the finger / thumb in the 128 viewBox: it sits on the pivot. */
  --tip-x: 5;
  --tip-y: 5;
  position: absolute;
  top: calc(var(--size) * var(--tip-y) / -128);
  left: calc(var(--size) * var(--tip-x) / -128);
  width: var(--size);
  height: var(--size);
  overflow: visible;
  transform-origin: calc(100% * var(--tip-x) / 128) calc(100% * var(--tip-y) / 128);
  transition: transform 0.28s cubic-bezier(0.34, 1.8, 0.5, 1);
}
.thumb { --tip-x: 32; --tip-y: 1; }

/* Fixed colours: they read on both themes and on photos. */
.outline { fill: #000000; }
.shade { fill: #c5c5c5; }
.white { fill: #ffffff; }

/* Swap instantly (a cross-fade shows two hands); the incoming one springs up. */
.thumb,
.pointing .point { visibility: hidden; transform: scale(0.7); }
.pointing .thumb { visibility: visible; transform: none; }
.pressed .point,
.pressed .thumb { transform: scale(0.85); transition-duration: 0.1s; }

@media (prefers-reduced-motion: reduce) {
  .hand { transition: none; }
}
</style>
