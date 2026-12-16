import { Scene } from 'three'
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
  /** Current page text colour (CSS --fg). The bead column and the clouds pick their greys by it. */
  fgColor = '#101114'

  static get(): Experience | null {
    return Experience.instance
  }

  /** `colors.fg` = the CSS --fg of the current theme; see setColors() for switches. */
  constructor(canvas: HTMLCanvasElement, projects: Project[], colors: { fg: string }) {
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
    // The canvas is transparent (Renderer.ts) and the edges fade to transparent
    // (edgeFade.frag), so the scene no longer needs the page's bg colour at all:
    // the page itself shows through. Only --fg is used (the bead column and the clouds).
    this.fgColor = colors.fg
    this.renderer = new Renderer(this)
    this.postprocessing = new PostProcessing(this)
    this.resources = new Resources(
      [
        ...projects.map((p) => ({ name: p.slug, type: 'texture' as const, path: p.texture })),
        // What the beads and cards reflect, per theme (World.setColor). A few KB; both up front, so switching is instant.
        { name: 'sky-light', type: 'texture' as const, path: '/sky/light.avif', wraps: true },
        { name: 'sky-dark', type: 'texture' as const, path: '/sky/dark.avif', wraps: true },
      ],
      // Upload each texture to the GPU as soon as it loads (idle time), not on
      // the first frame that draws it (mid-reveal). See Resources.ts.
      (texture) => this.renderer.instance.initTexture(texture),
    )

    this.resources.on('ready', () => {
      this.world = new World(this, projects)
      this.cursor = new CursorPlane(this) // list-view cursor image (needs the textures)
    })
    this.sizes.on('resize', this.resize)
    this.time.on('tick', this.update)
  }

  /**
   * Theme switch: recolour what in the scene copies a page colour. With the
   * transparent canvas that's only the bead column and the clouds (--fg); the background is the
   * page itself. The cards are photos and don't change.
   */
  setColors({ fg }: { fg: string }) {
    this.fgColor = fg
    this.world?.setColor(fg)
    // Draw NOW rather than on the next tick: the theme switch's view transition
    // snapshots the page right after the DOM update, and the canvas must already
    // show the new colours in that snapshot.
    if (this.isActive) this.render()
  }

  private resize = () => {
    this.camera.resize()
    this.renderer.resize()
    this.postprocessing.resize()
    this.world?.column.resize()
    this.world?.fog.resize()
    this.world?.cardGrains.resize()
  }

  private update = () => {
    if (!this.isActive) return
    this.controls.update()
    this.world?.update()
    this.cursor?.update()
    this.render()
  }

  /** Draw the current state (no simulation step). */
  private render() {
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
