import { Howl, Howler } from 'howler'

/**
 * Every UI sound, created once at startup.
 *
 * Why Howler: it unlocks the AudioContext on the first user gesture, handles
 * format fallback (ogg -> mp3), and gives one global volume/mute for all
 * sounds. That global volume is what makes "duck the music when a video opens"
 * a one-liner.
 *
 * The "enter with / without sound" gate exists because browsers block audio
 * until the user interacts. The click on either button IS that interaction, so
 * the ambient loop can start right then. "Without sound" still starts the loop,
 * just muted, so the sound toggle later only has to unmute it.
 */
type SoundName = 'ambient' | 'hover' | 'click' | 'longclick' | 'close' | 'spiral' | 'list'

const config: Record<SoundName, { volume: number; loop?: boolean }> = {
  ambient: { volume: 0.3, loop: true },
  hover: { volume: 0.6 },
  click: { volume: 0.5 },
  longclick: { volume: 0.5 },
  close: { volume: 0.7 },
  spiral: { volume: 0.4 },
  list: { volume: 0.4 },
}

export default defineNuxtPlugin(() => {
  const sounds = Object.fromEntries(
    Object.entries(config).map(([name, c]) => [
      name,
      new Howl({ src: [`/sounds/${name}.ogg`, `/sounds/${name}.mp3`], volume: c.volume, loop: !!c.loop, preload: true }),
    ]),
  ) as Record<SoundName, Howl>

  // Silence when the tab is hidden. Cheap, and polite.
  let muted = false
  document.addEventListener('visibilitychange', () => Howler.mute(document.hidden || muted))

  /** `once`: don't restart a sound that's already playing (used for the ambient loop). */
  const play = (name: SoundName, once = false) => {
    const s = sounds[name]
    if (once && s.playing()) return
    s.play()
  }

  const mute = (value: boolean) => {
    muted = value
    Howler.mute(value)
  }

  /** Tween the GLOBAL volume (all sounds) over `ms`. Used to duck under video. */
  let fadeRaf = 0
  const fadeGlobalVolume = (to: number, ms: number) => {
    cancelAnimationFrame(fadeRaf)
    const from = Howler.volume()
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min((now - start) / ms, 1)
      Howler.volume(from + (to - from) * t)
      if (t < 1) fadeRaf = requestAnimationFrame(step)
    }
    fadeRaf = requestAnimationFrame(step)
  }

  /**
   * With the preloader disabled there's no "enter" click to unlock audio, so the
   * ambient loop starts on the first click / tap / key press anywhere instead.
   * It starts even if muted, so the sound button later only has to unmute it.
   */
  const startAmbient = () => {
    window.removeEventListener('pointerdown', startAmbient)
    window.removeEventListener('keydown', startAmbient)
    play('ambient', true)
  }
  window.addEventListener('pointerdown', startAmbient, { passive: true })
  window.addEventListener('keydown', startAmbient)

  return { provide: { audio: { play, mute, fadeGlobalVolume, sounds } } }
})
