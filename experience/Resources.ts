import { ImageBitmapLoader, RepeatWrapping, Texture, TextureLoader } from 'three'
import EventEmitter from './utils/EventEmitter'

export type Source = { name: string; type: 'texture'; path: string; /** Its left and right edges join up (a sky). */ wraps?: boolean }

/** A loaded texture whose image has a known size (`.width` / `.height` type-check). */
export type ImageTexture = Texture<ImageBitmap | HTMLImageElement>

/**
 * Loads every texture up front and reports progress.
 *
 * The loader screen's percentage is driven by `fileLoaded` (see stores/experience.ts).
 * The scene (World) is only built on `ready`, so no plane ever renders with
 * a missing texture or pops in late.
 *
 * PERF, three things keep this from stuttering the page:
 *  1. Size: textures are 800x470 AVIFs (~13-48 KB each), already cropped to the card's
 *     shape, so nothing is uploaded only to be cut off. The DOM uses the same files.
 *  2. Decode OFF the main thread: ImageBitmapLoader uses createImageBitmap, which
 *     decodes in the background. TextureLoader uses an <img>, which the browser
 *     decodes on the main thread at the moment of the first GPU upload, i.e. in
 *     the middle of the reveal animation. (Older Safari/Firefox ignore the
 *     flipY option, so they fall back to TextureLoader, like three's GLTFLoader.)
 *  3. Upload EARLY: `prepare` (renderer.initTexture) pushes each texture to the
 *     GPU as soon as it arrives, while the page is idle, not on the first frame
 *     that draws it.
 *
 * The original also wired up GLTF and cube-texture loaders that were never used.
 * They're left out here so they don't land in the bundle.
 */
export default class Resources extends EventEmitter {
  items: Record<string, ImageTexture> = {}
  loaded = 0
  toLoad: number

  constructor(private sources: Source[], private prepare?: (texture: ImageTexture) => void) {
    super()
    this.toLoad = sources.length
    if (this.toLoad === 0) queueMicrotask(() => this.trigger('ready'))

    if (Resources.canUseImageBitmap()) {
      // Flip during decode (WebGL's Y is up); the texture itself must then NOT flip.
      const loader = new ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' })
      for (const source of sources) {
        loader.load(source.path, (bitmap) => {
          const texture: ImageTexture = new Texture(bitmap)
          texture.flipY = false
          texture.needsUpdate = true
          this.onLoaded(source, texture)
        })
      }
    } else {
      const loader = new TextureLoader()
      for (const source of sources) {
        loader.load(source.path, (texture) => this.onLoaded(source, texture))
      }
    }
  }

  /** Same browser check three's GLTFLoader uses before trusting createImageBitmap options. */
  private static canUseImageBitmap() {
    if (typeof createImageBitmap === 'undefined') return false
    const ua = navigator.userAgent
    const safari = /^((?!chrome|android).)*safari/i.test(ua)
    const safariVersion = safari ? Number(ua.match(/Version\/(\d+)/)?.[1] ?? 0) : -1
    const firefoxVersion = ua.includes('Firefox') ? Number(ua.match(/Firefox\/(\d+)/)?.[1] ?? 0) : -1
    return !(safari && safariVersion < 17) && !(firefoxVersion > -1 && firefoxVersion < 98)
  }

  private onLoaded(source: Source, texture: ImageTexture) {
    // No colorSpace set on purpose: the custom fragment shader outputs the
    // texel as-is, without three's colorspace chunk, so leaving the data
    // untouched shows the sRGB image exactly as authored.
    texture.generateMipmaps = true
    if (source.wraps) texture.wrapS = RepeatWrapping
    this.prepare?.(texture)
    this.items[source.name] = texture
    this.loaded++
    this.trigger('fileLoaded', [this.loaded, this.toLoad])
    if (this.loaded === this.toLoad) this.trigger('ready')
  }

  dispose() {
    Object.values(this.items).forEach((t) => {
      t.dispose()
      if (typeof ImageBitmap !== 'undefined' && t.image instanceof ImageBitmap) t.image.close()
    })
    this.clear()
  }
}
