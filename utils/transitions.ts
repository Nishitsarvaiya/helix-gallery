/**
 * Page transitions. The CSS lives in main.css (.fade-*, .project-*); the JS hooks
 * keep Lenis in sync:
 *
 *  - beforeLeave: stop Lenis so wheel input during the fade doesn't scroll the
 *    outgoing page.
 *  - beforeEnter: jump to the top INSTANTLY, behind the fade, so the new page
 *    never animates a scroll from where the old one was.
 *  - afterEnter: restart, and resize because the document height changed.
 *
 * mode: 'out-in' means the old page fully leaves before the new one mounts.
 * That's simpler than overlapping pages, at the cost of ~0.35s. Here it's fine
 * because the WebGL canvas (outside <NuxtPage>) keeps the background alive.
 */
const lenis = () => (useNuxtApp().$lenis as any)?.value

const hooks = {
  onBeforeLeave() { lenis()?.stop() },
  onBeforeEnter() {
    window.scrollTo(0, 0)
    lenis()?.scrollTo(0, { immediate: true })
  },
  onAfterEnter() {
    lenis()?.start()
    lenis()?.resize()
  },
}

export const fadeTransition = { name: 'fade', mode: 'out-in' as const, ...hooks }
export const projectTransition = { name: 'project', mode: 'out-in' as const, ...hooks }
