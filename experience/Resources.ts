import { Texture, TextureLoader } from 'three'
import EventEmitter from './utils/EventEmitter'

export type Source = { name: string; type: 'texture'; path: string }

/** A loaded texture whose `image` is known to be an <img> (so `.width` / `.height` type-check). */
export type ImageTexture = Texture<HTMLImageElement>

/**
 * Loads every texture up front and reports progress.
 *
 * The loader screen's percentage is driven by `fileLoaded` (see stores/experience.ts).
 * The scene (World) is only built on `ready`, so no plane ever renders with
 * a missing texture or pops in late.
 *
 * PERF: textures are the 512px versions of the thumbnails. A card on screen
 * is ~300–450 CSS px wide; at 2x DPR plus motion and the hover darken, 512 is
 * plenty. 7 projects x 512x819 is a tiny GPU footprint.
 *
 * The original also wired up GLTF and cube-texture loaders that were never used.
 * They're left out here so they don't land in the bundle.
 */
export default class Resources extends EventEmitter {
  items: Record<string, ImageTexture> = {}
  loaded = 0
  toLoad: number
  private loader = new TextureLoader()

  constructor(private sources: Source[]) {
    super()
    this.toLoad = sources.length
    if (this.toLoad === 0) queueMicrotask(() => this.trigger('ready'))
    for (const source of sources) {
      this.loader.load(source.path, (texture) => this.onLoaded(source, texture))
    }
  }

  private onLoaded(source: Source, texture: ImageTexture) {
    // No colorSpace set on purpose: the custom fragment shader outputs the
    // texel as-is, without three's colorspace chunk, so leaving the data
    // untouched shows the sRGB image exactly as authored.
    texture.generateMipmaps = true
    this.items[source.name] = texture
    this.loaded++
    this.trigger('fileLoaded', [this.loaded, this.toLoad])
    if (this.loaded === this.toLoad) this.trigger('ready')
  }

  dispose() {
    Object.values(this.items).forEach((t) => t.dispose())
    this.clear()
  }
}
