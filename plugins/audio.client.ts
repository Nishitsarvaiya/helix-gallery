import { Howl, Howler } from 'howler'
import { SPRITE_DATA, resolveSoundUrl, type SoundName as LibrarySound } from 'button-sounds'

/**
 * Every UI sound, from Josh W. Comeau's `button-sounds` (MIT, see
 * public/sounds/button-sounds/LICENSE.txt): real recorded keyboard switches,
 * knobs and toggles. Each file is a SPRITE of 5-8 takes of the same press and
 * release; every play picks one at random, so repeats never sound identical
 * (what the old synthesized sounds faked with a random playback rate).
 *
 * We use the library's FILES and SPRITE MAP (which slice of each file is which
 * take), but play them through our own Howl instances, not its press()/release().
 * Why: its player loads Howler with a dynamic `import('howler')` and reads
 * `{ Howl }` off it. howler is CommonJS, and in Vite's dev server a dynamic
 * import of a CJS dependency only has `default`, so `Howl` is undefined and the
 * error is swallowed: no sound at all in dev. A static import (below) works
 * everywhere. Bonus: one Howler, so one global mute/volume covers everything
 * (the mute button, the hidden-tab mute and the video ducking below).
 *
 * Self-hosted: only the files we use are copied to public/sounds/button-sounds/,
 * instead of loading them from the library's default CDN (jsDelivr). The files
 * of the chosen kit are preloaded at startup (7-8 files, ~1-1.4 MB).
 *
 * Browsers block audio until the first user gesture; Howler unlocks it then.
 */
type SoundName = 'hover' | 'click' | 'longclick' | 'close' | 'spiral' | 'list' | 'gear' | 'theme'

type SoundConfig = {
  sound: LibrarySound
  volume: number
  /** Which takes to play: 'down' = press (default), 'up' = release. */
  variant?: 'down' | 'up'
  /** Also play the RELEASE take this many ms after the press (a full keystroke). */
  releaseAfter?: number
}

/**
 * SOUND KITS. Every fresh page load picks one at random (never the one from the
 * previous load, see pickKit), so the site sounds a little different each visit.
 * Navigation doesn't reload this plugin, so a kit lasts the whole visit.
 * Each kit is one consistent "device". The gear is the same knob in every kit:
 * it has to work as a fast-repeating, untoned detent, and few sounds do.
 * Volumes: the library's author suggests 25-50% for UI sounds. File loudness is
 * evened out separately by PEAK_DB below, so these are purely per-event choices.
 */
type Kit = Omit<Record<SoundName, SoundConfig>, 'gear'>

const KITS: Record<string, Kit> = {
  keyboard: {
    hover: { sound: 'uhk-soft', volume: 0.25 },
    click: { sound: 'hi75-medium', volume: 0.4, releaseAfter: 70 },
    longclick: { sound: 'hi75-space', volume: 0.45, releaseAfter: 120 }, // spacebar
    close: { sound: 'ergo-mx', volume: 0.4, releaseAfter: 60 },
    spiral: { sound: 'guitar-toggle-on', volume: 0.45 },
    list: { sound: 'guitar-toggle-off', volume: 0.45 },
    theme: { sound: 'led-blacklight', volume: 0.4 },                    // a light switch
  },
  controller: {
    hover: { sound: 'ps5-dull', volume: 0.25 },
    click: { sound: 'ps5-clicky', volume: 0.4, releaseAfter: 60 },
    longclick: { sound: 'ps5-paddle', volume: 0.45, releaseAfter: 90 },
    close: { sound: 'ps5-clicky', volume: 0.4, variant: 'up' },
    spiral: { sound: 'ps5-double', volume: 0.45 },                      // press...
    list: { sound: 'ps5-double', volume: 0.45, variant: 'up' },         // ...and release
    theme: { sound: 'ps5-snappy', volume: 0.4 },
  },
  desk: {
    hover: { sound: 'asus-mouse', volume: 0.25 },
    click: { sound: 'mx-master-3', volume: 0.4, releaseAfter: 60 },
    longclick: { sound: 'asus-kbd-space', volume: 0.45, releaseAfter: 120 },
    close: { sound: 'rival-3', volume: 0.4, releaseAfter: 60 },
    spiral: { sound: 'kvm-switch', volume: 0.45 },
    list: { sound: 'kvm-switch', volume: 0.45, variant: 'up' },
    theme: { sound: 'heated-blanket', volume: 0.4 },                    // a rocker switch
  },
  synth: {
    hover: { sound: 'sd-clicky', volume: 0.25 },
    click: { sound: 'sd-standard', volume: 0.4, releaseAfter: 60 },
    longclick: { sound: 'sd-resonant', volume: 0.45, releaseAfter: 100 },
    close: { sound: 'sd-metallic', volume: 0.4 },
    spiral: { sound: 'synth-on', volume: 0.45 },
    list: { sound: 'synth-off', volume: 0.45 },
    theme: { sound: 'tonal-on', volume: 0.4 },
  },
}

// One knob detent per gear tooth while the spiral turns (World.updateGear), in
// every kit. Played at rate 1 always, so it never takes on a pitch.
const GEAR: SoundConfig = { sound: 'hi75-knob', volume: 0.3 }

/**
 * Peak level of each file (dB, from `ffmpeg -af volumedetect`). The recordings
 * range from -3 to -16 dB, so without this some kits would be twice as loud as
 * others. Every sound is scaled to the peak of hi75-medium (REF_PEAK_DB).
 * Re-measure if you add a file; unknown files just play unscaled.
 */
const REF_PEAK_DB = -6.6
const PEAK_DB: Partial<Record<LibrarySound, number>> = {
  'asus-kbd-space': -6.2, 'asus-mouse': -3.3, 'ergo-mx': -10.2, 'guitar-toggle-off': -3.7,
  'guitar-toggle-on': -3.3, 'heated-blanket': -5.0, 'hi75-knob': -6.8, 'hi75-medium': -6.6,
  'hi75-space': -6.7, 'kvm-switch': -16.2, 'led-blacklight': -5.7, 'mx-master-3': -10.7,
  'ps5-clicky': -5.4, 'ps5-double': -9.1, 'ps5-dull': -7.0, 'ps5-paddle': -3.9,
  'ps5-snappy': -6.9, 'rival-3': -10.3, 'sd-clicky': -7.1, 'sd-metallic': -3.5,
  'sd-resonant': -8.7, 'sd-standard': -8.9, 'synth-off': -13.0, 'synth-on': -13.2,
  'tonal-on': -8.2, 'uhk-soft': -8.1,
}
const trim = (sound: LibrarySound) => 10 ** ((REF_PEAK_DB - (PEAK_DB[sound] ?? REF_PEAK_DB)) / 20)

const KIT_STORAGE_KEY = 'helix-sound-kit'

/** Random kit, excluding the previous load's, so a reload always sounds different. */
function pickKit(): string {
  const names = Object.keys(KITS)
  let last: string | null = null
  try { last = localStorage.getItem(KIT_STORAGE_KEY) } catch { /* storage blocked */ }
  const options = names.length > 1 ? names.filter((n) => n !== last) : names
  const kit = options[Math.floor(Math.random() * options.length)]!
  try { localStorage.setItem(KIT_STORAGE_KEY, kit) } catch { /* storage blocked */ }
  return kit
}

const BASE_URL = '/sounds/button-sounds/'

/** The sprite ids of one variant: 'down1'..'downN' (press) or 'up1'..'upN' (release). */
const takes = (sound: LibrarySound, variant: 'down' | 'up') =>
  Object.keys(SPRITE_DATA[sound]).filter((id) => id.startsWith(variant))

export default defineNuxtPlugin(() => {
  const kitName = pickKit()
  const config: Record<SoundName, SoundConfig> = { ...KITS[kitName]!, gear: GEAR }

  // One Howl per library sound of THIS kit (two of our names may share one).
  // Only the chosen kit downloads. Created at startup, so the files load while
  // the page settles, not on the first hover.
  const howls = new Map<LibrarySound, Howl>()
  for (const c of Object.values(config)) {
    if (howls.has(c.sound)) continue
    howls.set(c.sound, new Howl({
      src: [resolveSoundUrl(c.sound, BASE_URL)],
      sprite: SPRITE_DATA[c.sound],
      format: ['mp3'],
      preload: true,
    }))
  }

  // Random take, but never the same one twice in a row (pure random repeats
  // ~1 in 6 times, which is exactly the "robotic" sound the takes are there to avoid).
  const lastTake = new Map<string, string>()
  const playTake = (sound: LibrarySound, variant: 'down' | 'up', volume: number) => {
    const ids = takes(sound, variant)
    const key = `${sound}:${variant}`
    const options = ids.length > 1 ? ids.filter((id) => id !== lastTake.get(key)) : ids
    const id = options[Math.floor(Math.random() * options.length)]
    if (!id) return
    lastTake.set(key, id)
    const howl = howls.get(sound)!
    const playId = howl.play(id)
    howl.volume(volume, playId)
  }

  // Silence when the tab is hidden. Cheap, and polite.
  let muted = false
  document.addEventListener('visibilitychange', () => Howler.mute(document.hidden || muted))

  /** `opts.volume` scales the sound's configured volume for this one play (0..1+). */
  const play = (name: SoundName, opts: { volume?: number } = {}) => {
    const c = config[name]
    // Howler caps volume at 1: a very quiet file (kvm-switch) can't fully catch up.
    const volume = Math.min(c.volume * trim(c.sound) * (opts.volume ?? 1), 1)
    playTake(c.sound, c.variant ?? 'down', volume)
    if (c.releaseAfter !== undefined) {
      window.setTimeout(() => playTake(c.sound, 'up', volume), c.releaseAfter)
    }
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

  return { provide: { audio: { play, mute, fadeGlobalVolume, kit: kitName } } }
})
