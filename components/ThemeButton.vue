<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useThemeStore } from '~/stores/ui'

/**
 * Light/dark switch, between the sound button and the info button (top right).
 * The theme is already on <html> before this mounts (inline head script);
 * init() only syncs the store with it.
 *
 * The switch spreads OUT OF THE BUTTON: a View Transition snapshots the page
 * before and after the toggle, and the new snapshot is revealed through a growing
 * circular MASK centred on the button. Unlike a clip-path circle (always a hard
 * edge), the mask is a radial gradient, so the circle's rim is feathered: the
 * new theme fades in over the outer FEATHER part of the radius. The canvas is
 * redrawn in the new colours synchronously during the toggle (see
 * ExperienceCanvas.vue), so it's part of the reveal too. No View Transitions
 * support, or reduced motion: the theme just switches instantly.
 */
const store = useThemeStore()
const { theme } = storeToRefs(store)
const audio = useAudio()

onMounted(() => store.init())

const REVEAL_MS = 1400
/** Soft rim, as a fraction of the circle's radius (0 = hard edge). */
const FEATHER = 0.25
/** Gentle in-out (sine-like): soft start, soft landing, no sharp middle. */
const EASING = 'cubic-bezier(0.45, 0, 0.55, 1)'

/** Id of the latest switch. A quick second click skips the first transition, whose
 *  cleanup must then NOT remove the mask class the second one just added. */
let switchId = 0

function toggle(e: MouseEvent) {
  audio.play('theme')
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || reduce) {
    store.toggle()
    return
  }

  // Circle centre = the button's centre (also right for keyboard activation,
  // where the event has no pointer position).
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const x = r.left + r.width / 2
  const y = r.top + r.height / 2
  // The SOLID part of the circle must reach the farthest viewport corner, so the
  // final gradient radius is that distance / (1 - FEATHER).
  const corner = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const end = corner / (1 - FEATHER)

  const id = ++switchId
  const root = document.documentElement
  root.style.setProperty('--reveal-solid', `${(1 - FEATHER) * 100}%`)
  // Start fully hidden (zero-size mask) until the animation takes over: no flash.
  root.style.setProperty('--reveal-size', '0px 0px')
  root.style.setProperty('--reveal-pos', `${x}px ${y}px`)
  root.classList.add('theme-reveal') // turns the mask on, see main.css
  const transition = document.startViewTransition(() => store.toggle())
  transition.ready.then(() => {
    // Grow the mask's SIZE (a box of 2r centred on the button). Size and position
    // both change linearly, so the centre stays put; both interpolate natively.
    root.animate(
      {
        maskSize: ['0px 0px', `${end * 2}px ${end * 2}px`],
        maskPosition: [`${x}px ${y}px`, `${x - end}px ${y - end}px`],
      },
      { duration: REVEAL_MS, easing: EASING, fill: 'both', pseudoElement: '::view-transition-new(root)' },
    )
  })
  transition.finished.finally(() => {
    if (id !== switchId) return // a newer switch owns the mask now
    root.classList.remove('theme-reveal')
  })
}
</script>

<template>
  <button
    class="theme u-squircle"
    :aria-label="theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
    :aria-pressed="theme === 'dark'"
    @click="toggle"
  >
    <!-- Sun when dark (click for light), moon when light (click for dark). -->
    <svg v-if="theme === 'dark'" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
    <svg v-else viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
    </svg>
  </button>
</template>

<style scoped>
.theme {
  position: fixed;
  top: var(--grid-margin);
  /* left of the info button (44rem) with an 8rem gap */
  right: calc(var(--grid-margin) + 44rem + 8rem);
  z-index: 20;
  width: 44rem;
  height: 44rem;
  background: var(--surface);
  color: var(--on-surface);
  display: grid;
  place-items: center;
  transition: transform 0.15s ease-out;
}
.theme:hover { transform: scale(0.92); }
svg {
  width: 18rem;
  height: 18rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
