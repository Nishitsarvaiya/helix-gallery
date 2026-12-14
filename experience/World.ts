import { PlaneGeometry, Raycaster } from 'three'
import ProjectPlane from './ProjectPlane'
import type Experience from './Experience'
import type { Project } from '~/data/projects'

/**
 * Owns the planes, hover detection, and click/tap -> open project.
 *
 * Change vs original: the original calls useNuxtApp().$router / $audio from
 * inside the Three code. Here the World only *emits* (`openProject`, `hoverProject`)
 * and Vue decides what happens (route + sound). The scene stays framework-agnostic
 * and you can run it in a plain Vite page.
 */
export default class World {
  planes: ProjectPlane[] = []
  hovered: ProjectPlane | null = null

  private geometry: PlaneGeometry
  private raycaster = new Raycaster()
  private staggerTimers: number[] = []

  constructor(private experience: Experience, projects: Project[]) {
    // PERF: ONE geometry for every plane. 8x8 segments so the vertex shader
    // bends look smooth; that's 81 vertices per card, which is trivial.
    this.geometry = new PlaneGeometry(1, 1, 8, 8)

    // Repeat the list until the helix has at least MIN_SLOTS cards, so the
    // top-to-bottom wrap always happens off-screen. 7 x 2 = 14 isn't enough.
    const MIN_SLOTS = 18
    const copies = Math.max(2, Math.ceil(MIN_SLOTS / projects.length))
    const slots = Array.from({ length: copies }, () => projects).flat()
    slots.forEach((project, i) => {
      const texture = experience.resources.items[project.slug]
      if (!texture) throw new Error(`Missing texture for "${project.slug}"`)
      this.planes.push(new ProjectPlane(experience, i, project, slots.length, this.geometry, texture))
    })

    experience.controls.on('click', this.onClick)
    experience.controls.on('tap', this.onTap)
  }

  // ---------------------------------------------------------------- input
  private onClick = () => {
    if (!this.hovered?.interactive || !this.experience.isActive) return
    this.experience.canvas.style.cursor = 'default'
    this.open(this.hovered.project)
  }

  private onTap = (e: TouchEvent) => {
    if (!this.experience.isActive || this.experience.logics.menuOpened) return
    const t = e.changedTouches[0]
    if (!t) return
    this.experience.controls.normalizedMouse.set(
      (t.clientX / this.experience.sizes.width) * 2 - 1,
      -(t.clientY / this.experience.sizes.height) * 2 + 1,
    )
    const plane = this.pick()
    if (plane) this.open(plane.project)
  }

  private open(project: Project) {
    this.experience.logics.trigger('openProject', [project])
    this.hide()
  }

  /**
   * Raycast and return the front-facing, fully visible plane under the pointer.
   *
   * The facing test (normal · rayDir < 0) matters: DoubleSide planes on the far
   * side of the helix are hit by the ray too, through the gaps. Without the
   * test you could hover a blurry card behind the one you're looking at.
   */
  private pick(): ProjectPlane | null {
    this.raycaster.setFromCamera(this.experience.controls.normalizedMouse, this.experience.camera.instance)
    const hit = this.raycaster.intersectObjects(this.planes, false)[0]
    if (!hit || !hit.face) return null
    const plane = hit.object as ProjectPlane
    const normal = hit.face.normal.clone().transformDirection(plane.matrixWorld)
    const facing = normal.dot(this.raycaster.ray.direction) < 0
    return facing && plane.interactive ? plane : null
  }

  private updateHover() {
    if (this.experience.controls.isTouch || this.experience.logics.menuOpened || !this.experience.isActive) return
    const plane = this.pick()
    if (plane === this.hovered) return

    this.hovered?.setHovered(false)
    this.hovered = plane
    plane?.setHovered(true)
    this.experience.canvas.style.cursor = plane ? 'pointer' : 'default'
    this.experience.logics.hoverProject(plane?.project ?? null)
  }

  // ------------------------------------------------------------ show/hide
  /**
   * Staggered by `index % 4`, so neighbouring cards fall in small waves instead of
   * all at once or one by one (which would take too long with 21).
   */
  hide() {
    this.stagger((p) => p.hide(), 30)
    if (this.hovered) {
      this.hovered.setHovered(false)
      this.hovered = null
      this.experience.logics.hoverProject(null)
    }
  }

  reveal() {
    this.experience.resume()
    this.stagger((p) => p.reveal(), 50)
  }

  private stagger(fn: (p: ProjectPlane) => void, stepMs: number) {
    // Fix vs original: cancel pending timers so a quick reveal->hide can't let
    // a late "reveal" timer pop a card back open.
    this.staggerTimers.forEach(clearTimeout)
    this.staggerTimers = this.planes.map((p, i) => window.setTimeout(() => fn(p), (i % 4) * stepMs))
  }

  // ---------------------------------------------------------------- loop
  update() {
    this.updateHover()
    for (const p of this.planes) p.update()
  }

  destroy() {
    this.staggerTimers.forEach(clearTimeout)
    this.experience.controls.off('click', this.onClick)
    this.experience.controls.off('tap', this.onTap)
    this.planes.forEach((p) => p.dispose())
    this.geometry.dispose()
  }
}
