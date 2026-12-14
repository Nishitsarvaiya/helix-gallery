import { Color, Scene } from 'three'
import Sizes from './utils/Sizes'
import Time from './utils/Time'
import Controls from './Controls'
import Logics from './Logics'
import Camera from './Camera'
import Renderer from './Renderer'
import PostProcessing from './PostProcessing'
import Resources from './Resources'
import World from './World'
import CursorPlane from './CursorPlane'
import type { Project } from '~/data/projects'

/**
 * Root of the WebGL layer: the Three.js Journey "Experience" pattern.
 *
 *   Experience (singleton)
 *   ├── Sizes, Time          viewport + the single rAF loop
 *   ├── Controls             wheel/touch -> scrollOffset + velocity
 *   ├── Logics               event bridge to Vue
 *   ├── Scene, Camera
 *   ├── Renderer, PostProcessing
 *   ├── Resources            texture loading + progress
 *   └── World                (created on resources 'ready')
 *       └── ProjectPlane x 2N
 *
 * Every subsystem receives `experience` and reads siblings from it, so there's no
 * prop drilling and no imports between siblings. The singleton guard means
 * that if Vue mounts the canvas component twice (HMR, a remount), you
 * get the same instance instead of a second WebGL context.
 *
 * Lifecycle (driven from ExperienceCanvas.vue):
 *   on '/'   -> resume()          loop runs
 *   elsewhere -> pause() after 500ms (time for hide() to play)
 */
export default class Experience {
  private static instance: Experience | null = null

  // `!` like the rest: TS can't see through the singleton early-return in the constructor.
  canvas!: HTMLCanvasElement
  sizes!: Sizes
  time!: Time
  controls!: Controls
  logics!: Logics
  scene!: Scene
  overlay!: Scene
  camera!: Camera
  renderer!: Renderer
  postprocessing!: PostProcessing
  resources!: Resources
  world: World | null = null
  cursor: CursorPlane | null = null
  isActive = true

  static get(): Experience | null {
    return Experience.instance
  }

  constructor(canvas: HTMLCanvasElement, projects: Project[], bgColor: string) {
    if (Experience.instance) {
      // Constructors can return an object: the existing instance wins.
      // eslint-disable-next-line no-constructor-return
      return Experience.instance
    }
    Experience.instance = this

    this.canvas = canvas
    this.sizes = new Sizes()
    this.time = new Time()
    this.logics = new Logics()
    this.controls = new Controls(this)
    this.scene = new Scene()
    this.overlay = new Scene()
    this.camera = new Camera(this)
    // Colour-space gotcha: `new Color('#101114')` stores LINEAR values.
    // - setClearColor expects that, and three handles the conversion itself.
    // - A uniform in a custom ShaderMaterial is passed RAW to GLSL, and our
    //   shaders output raw values with no colorspace chunk. So the fill colour
    //   must be converted back to sRGB numbers, or the faded edges come out
    //   darker than the CSS background. (Same reason the textures are left
    //   without a colorSpace, see Resources.ts.)
    const bg = new Color(bgColor)
    this.renderer = new Renderer(this, bg)
    this.postprocessing = new PostProcessing(this, bg.clone().convertLinearToSRGB())
    this.resources = new Resources(
      projects.map((p) => ({ name: p.slug, type: 'texture' as const, path: p.texture })),
    )

    this.resources.on('ready', () => {
      this.world = new World(this, projects)
      this.cursor = new CursorPlane(this) // list-view cursor image (needs the textures)
    })
    this.sizes.on('resize', this.resize)
    this.time.on('tick', this.update)
  }

  private resize = () => {
    this.camera.resize()
    this.renderer.resize()
    this.postprocessing.resize()
  }

  private update = () => {
    if (!this.isActive) return
    this.controls.update()
    this.world?.update()
    this.cursor?.update()
    this.postprocessing.render()
    this.renderer.renderOverlay(this.overlay, this.camera.instance)
  }

  pause() {
    if (!this.isActive) return
    this.isActive = false
    this.time.pause()
    this.controls.pause()
  }

  resume() {
    if (this.isActive) return
    this.isActive = true
    this.time.resume()
    this.controls.resume()
  }

  destroy() {
    this.world?.destroy()
    this.cursor?.dispose()
    this.time.destroy()
    this.sizes.destroy()
    this.controls.destroy()
    this.logics.clear()
    this.resources.dispose()
    this.postprocessing.dispose()
    this.renderer.dispose()
    this.scene.clear()
    this.overlay.clear()
    Experience.instance = null
  }
}
