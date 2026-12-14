<script setup lang="ts">
import { gsap } from 'gsap'
import { ScrambleTextPlugin } from 'gsap/ScrambleTextPlugin'
import { useExperienceStore } from '~/stores/experience'
import type { Project } from '~/data/projects'
import type Experience from '~/experience/Experience'

/**
 * Project title in the bottom-left corner of the viewport, for the spiral.
 *
 * Shows the HOVERED card if there is one, otherwise the card currently front and
 * centre (World.updateCentered). Both come from Logics events, so the scene never
 * touches the DOM. Empty while the spiral is hidden (list view, other pages),
 * because the scene then reports no centred card.
 *
 * Title change = SCRAMBLE: the letters flicker through random characters and
 * settle left to right into the new title (GSAP ScrambleTextPlugin). The text is
 * written by GSAP, not Vue, so a new change simply overwrites the running tween
 * and scrambles on from whatever is on screen. Quick changes never queue up.
 *
 * Below the title: the year, and an external-link icon. The icon opens the
 * project's `externalUrl` in a new tab if it has one, otherwise its project page.
 *
 * Mounted on touch devices too: there's no hover there, but the centred title works.
 */
const SCRAMBLE = {
  duration: 0.4,
  // Symbols too. NOT < > &: ScrambleText writes innerHTML, so those could form tags/entities.
  chars: 'abcdefghijklmnopqrstuvwxyz#%*@$!?/+=~',
  speed: 0.4,        // how often the random letters change (0..1)
  revealDelay: 0, // seconds of pure noise before letters start to settle
}

const exp = useExperienceStore()
const hovered = ref<Project | null>(null)
const centered = ref<Project | null>(null)
const project = computed(() => hovered.value ?? centered.value)
const audio = useAudio()

const link = computed(() => {
  const p = project.value
  if (!p) return null
  return p.externalUrl
    ? { to: p.externalUrl, external: true }
    : { to: `/projects/${p.slug}`, external: false }
})
function onLinkClick() {
  if (!link.value?.external) audio.play('longclick')
}

const titleEl = ref<HTMLElement | null>(null)
const yearEl = ref<HTMLElement | null>(null)

const onHover = (p: Project | null) => { hovered.value = p }
const onCenter = (p: Project | null) => { centered.value = p }

// The Experience may not exist yet when this mounts, so (re)subscribe whenever it appears.
watch(() => exp.experience as Experience | null, (e, _old, onCleanup) => {
  if (!e) return
  hovered.value = e.logics.hoveredProject
  centered.value = e.logics.centeredProject
  e.logics.on('hoverProject', onHover).on('centerProject', onCenter)
  onCleanup(() => { e.logics.off('hoverProject', onHover).off('centerProject', onCenter) })
}, { immediate: true })

function scrambleTo(p: Project | null) {
  if (!titleEl.value || !yearEl.value) return
  // overwrite: kill the tween still running on this element; the new one starts
  // from the half-scrambled text that's on screen right now.
  gsap.to(titleEl.value, {
    scrambleText: { text: p?.title ?? '', chars: SCRAMBLE.chars, speed: SCRAMBLE.speed, revealDelay: SCRAMBLE.revealDelay },
    duration: SCRAMBLE.duration,
    ease: 'none',
    overwrite: true,
  })
  gsap.to(yearEl.value, {
    scrambleText: { text: p ? String(p.year) : '', chars: '0123456789', speed: SCRAMBLE.speed },
    duration: SCRAMBLE.duration * 0.8,
    ease: 'none',
    overwrite: true,
  })
}

// Compare by slug: the same project on another card (the helix repeats them) isn't a change.
watch(() => project.value?.slug, () => scrambleTo(project.value))
onMounted(() => {
  gsap.registerPlugin(ScrambleTextPlugin) // client only; registering twice is a no-op
  scrambleTo(project.value)
})
onBeforeUnmount(() => gsap.killTweensOf([titleEl.value, yearEl.value]))
</script>

<template>
  <div class="spiral-title">
    <!-- The scrambling text is noise to a screen reader: hide it, announce the clean title instead. -->
    <p aria-hidden="true" class="title"><span ref="titleEl" /></p>
    <div class="meta">
      <span ref="yearEl" class="year" aria-hidden="true" />
      <Transition name="link-fade">
        <NuxtLink
          v-if="link && project"
          class="link"
          :to="link.to"
          :external="link.external"
          :target="link.external ? '_blank' : undefined"
          :rel="link.external ? 'noopener noreferrer' : undefined"
          :aria-label="link.external ? `${project.title} (opens in a new tab)` : `Open ${project.title}`"
          @click="onLinkClick"
        >
          <!-- external-link icon: box with an arrow out of the top-right corner -->
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 4h6v6" />
            <path d="M20 4 11 13" />
            <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
          </svg>
        </NuxtLink>
      </Transition>
    </div>
    <p class="sr-only" aria-live="polite">{{ project ? `${project.title}, ${project.year}` : '' }}</p>
  </div>
</template>

<style scoped>
.spiral-title {
  position: fixed;
  left: var(--grid-margin);
  bottom: var(--grid-margin);
  z-index: 10;
  pointer-events: none;
}
.title {
  font-size: 44rem;
  font-weight: 600;
  letter-spacing: -0.05em;
  line-height: 1;
  white-space: nowrap;
}
.meta {
  display: flex;
  align-items: center;
  gap: 10rem;
  margin-top: 10rem;
  min-height: 22rem; /* keeps the title from jumping when year + icon are empty */
}
.year {
  font-size: 16rem;
  font-weight: 500;
  letter-spacing: -0.02em;
  opacity: 0.5;
  font-variant-numeric: tabular-nums; /* digits don't change width while scrambling */
}
.link {
  pointer-events: auto; /* the wrapper ignores the mouse; the icon doesn't */
  display: grid;
  place-items: center;
  width: 22rem;
  height: 22rem;
  transition: opacity 0.2s ease, transform 0.25s var(--ease-spring);
}
.link:hover { transform: translate(2rem, -2rem); color: var(--accent); }
.link svg {
  width: 18rem;
  height: 18rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.link-fade-enter-from, .link-fade-leave-to { opacity: 0; }
.link-fade-enter-active, .link-fade-leave-active { transition: opacity 0.25s ease; }
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@media (max-width: 900px) {
  .title { font-size: 30rem; }
}
</style>
