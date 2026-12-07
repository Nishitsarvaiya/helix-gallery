import { onMounted, ref } from 'vue'

/**
 * `hover` = a real mouse (hover: hover and pointer: fine).
 * Components use it to skip mouse-only UI (cursor image, hover pill, the
 * next-project wheel gesture) on touch devices: they aren't just hidden,
 * they aren't mounted at all, so their listeners and rAF loops don't exist.
 *
 * Starts false and is set on mount, so SSR HTML and the first client
 * render match (no hydration mismatch).
 */
export function useDevice() {
  const hover = ref(false)
  const touch = ref(false)
  onMounted(() => {
    hover.value = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    touch.value = 'ontouchstart' in window || navigator.maxTouchPoints > 0
  })
  return { hover, touch }
}

export const useAudio = () => {
  const nuxt = useNuxtApp()
  // Server render has no audio plugin (it's .client). Return no-ops.
  return (nuxt.$audio as any) ?? { play() {}, mute() {}, fadeGlobalVolume() {} }
}

export const useLenis = () => useNuxtApp().$lenis as any
