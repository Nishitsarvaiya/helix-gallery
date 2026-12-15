import { PlaneGeometry, Raycaster, Vector3 } from 'three';
import ProjectPlane from './ProjectPlane';
import GridBackdrop from './GridBackdrop';
import ParticleColumn from './ParticleColumn';
import type Experience from './Experience';
import type { Project } from '~/data/projects';

/**
 * Owns the planes, hover detection, and click/tap -> open project.
 *
 * Change vs original: the original calls useNuxtApp().$router / $audio from
 * inside the Three code. Here the World only *emits* (`openProject`, `hoverProject`)
 * and Vue decides what happens (route + sound). The scene stays framework-agnostic
 * and you can run it in a plain Vite page.
 */
export default class World {
  planes: ProjectPlane[] = [];
  hovered: ProjectPlane | null = null;
  /** The card front and centre on screen (null while the spiral is hidden). */
  centered: ProjectPlane | null = null;

  private geometry: PlaneGeometry;
  private raycaster = new Raycaster();
  private staggerTimers: number[] = [];
  private tmp = new Vector3();

  /** Swirling column of grains in the centre, driven by the scroll. */
  column: ParticleColumn;
  /** Background grid wrapped around the helix; turns and bends with it. */
  grid: GridBackdrop;

  /**
   * Gear sound: the spiral is treated as a ratchet wheel with GEAR_TEETH_PER_CARD
   * teeth per card. Every time the scroll offset passes a tooth, `gearTick` is
   * emitted (Vue plays the sound). Faster scrolling crosses teeth faster, so the
   * click RATE follows the scroll speed by itself, and it slows to a stop as the
   * spiral coasts. Capped at one tick per GEAR_MIN_INTERVAL_MS so a fling is a
   * fast rattle, not a wall of overlapping sounds.
   */
  static readonly GEAR_TEETH_PER_CARD = 3;
  static readonly GEAR_MIN_INTERVAL_MS = 35; // ~28 ticks/s at most
  private gearTooth = 0;
  private lastGearAt = 0;

  constructor(private experience: Experience, projects: Project[]) {
    // PERF: ONE geometry for every plane. 8x8 segments so the vertex shader
    // bends look smooth; that's 81 vertices per card, which is trivial.
    this.geometry = new PlaneGeometry(1, 1, 8, 8);

    // Repeat the list until the helix has at least MIN_SLOTS cards, so the
    // top-to-bottom wrap always happens off-screen. 7 x 2 = 14 isn't enough.
    const MIN_SLOTS = 24;
    const copies = Math.max(2, Math.ceil(MIN_SLOTS / projects.length));
    const slots = Array.from({ length: copies }, () => projects).flat();
    slots.forEach((project, i) => {
      const texture = experience.resources.items[project.slug];
      if (!texture) throw new Error(`Missing texture for "${project.slug}"`);
      this.planes.push(new ProjectPlane(experience, i, project, slots.length, this.geometry, texture));
    });

    this.column = new ParticleColumn(experience);
    this.grid = new GridBackdrop(experience);

    // Start on the current tooth, so building the world doesn't click.
    this.gearTooth = Math.floor(experience.controls.scrollOffset * World.GEAR_TEETH_PER_CARD);

    experience.controls.on('click', this.onClick);
    experience.controls.on('tap', this.onTap);
  }

  // ---------------------------------------------------------------- input
  private onClick = () => {
    if (!this.hovered?.interactive || !this.experience.isActive) return;
    this.experience.canvas.style.cursor = 'default';
    this.open(this.hovered.project);
  };

  private onTap = (e: TouchEvent) => {
    if (!this.experience.isActive) return;
    const t = e.changedTouches[0];
    if (!t) return;
    this.experience.controls.normalizedMouse.set(
      (t.clientX / this.experience.sizes.width) * 2 - 1,
      -(t.clientY / this.experience.sizes.height) * 2 + 1,
    );
    const plane = this.pick();
    if (plane) this.open(plane.project);
  };

  private open(project: Project) {
    this.experience.logics.trigger('openProject', [project]);
    this.hide();
  }

  /**
   * Raycast and return the front-facing, fully visible plane under the pointer.
   *
   * The facing test (normal · rayDir < 0) matters: DoubleSide planes on the far
   * side of the helix are hit by the ray too, through the gaps. Without the
   * test you could hover a blurry card behind the one you're looking at.
   */
  private pick(): ProjectPlane | null {
    this.raycaster.setFromCamera(this.experience.controls.normalizedMouse, this.experience.camera.instance);
    const hit = this.raycaster.intersectObjects(this.planes, false)[0];
    if (!hit || !hit.face) return null;
    const plane = hit.object as ProjectPlane;
    const normal = hit.face.normal.clone().transformDirection(plane.matrixWorld);
    const facing = normal.dot(this.raycaster.ray.direction) < 0;
    return facing && plane.interactive ? plane : null;
  }

  private updateHover() {
    if (this.experience.controls.isTouch || !this.experience.isActive) return;
    const plane = this.pick();
    if (plane === this.hovered) return;

    this.hovered?.setHovered(false);
    this.hovered = plane;
    plane?.setHovered(true);
    this.experience.canvas.style.cursor = plane ? 'pointer' : 'default';
    this.experience.logics.hoverProject(plane?.project ?? null);
  }

  /**
   * Which card is "the centred one"? NOT the k = 0 slot: on this helix that card
   * sits side-on at the right. Instead: of the cards facing the camera, the one
   * whose centre projects closest to the middle of the screen. Works for any
   * ANGLE_GAP / VERTICAL_GAP. 21 projections per frame is nothing.
   * Emits only when the project changes.
   */
  private updateCentered() {
    const cam = this.experience.camera.instance;
    let best: ProjectPlane | null = null;
    let bestDist = Infinity;
    for (const p of this.planes) {
      if (p.isHidden) continue;
      // Outward normal of the card from its Y rotation, vs. direction to the camera.
      const facing = Math.sin(p.rotation.y) * (cam.position.x - p.position.x)
        + Math.cos(p.rotation.y) * (cam.position.z - p.position.z);
      if (facing <= 0) continue;
      const ndc = this.tmp.copy(p.position).project(cam);
      const dist = ndc.x * ndc.x + ndc.y * ndc.y;
      if (dist < bestDist) { bestDist = dist; best = p; }
    }
    if (best === this.centered) return;
    const changed = best?.project !== this.centered?.project;
    this.centered = best;
    if (changed) this.experience.logics.centerProject(best?.project ?? null);
  }

  // ------------------------------------------------------------ show/hide
  /**
   * Staggered by `index % 4`, so neighbouring cards fall in small waves instead of
   * all at once or one by one (which would take too long with 21).
   */
  hide() {
    this.stagger((p) => p.hide(), 30);
    if (this.hovered) {
      this.hovered.setHovered(false);
      this.hovered = null;
      this.experience.logics.hoverProject(null);
    }
  }

  reveal() {
    this.experience.resume();
    this.stagger((p) => p.reveal(), 50);
  }

  private stagger(fn: (p: ProjectPlane) => void, stepMs: number) {
    // Fix vs original: cancel pending timers so a quick reveal->hide can't let
    // a late "reveal" timer pop a card back open.
    this.staggerTimers.forEach(clearTimeout);
    this.staggerTimers = this.planes.map((p, i) => window.setTimeout(() => fn(p), (i % 4) * stepMs));
  }

  // ---------------------------------------------------------------- loop
  update() {
    this.updateHover();
    for (const p of this.planes) p.update();
    this.updateCentered();

    // 1 = every card revealed, 0 = all collapsed (list view).
    let hidden = 0;
    for (const p of this.planes) hidden += p.hiddenProgress;
    const shown = 1 - hidden / this.planes.length;
    const { scrollOffset, velocity } = this.experience.controls;
    this.column.update(scrollOffset, velocity, shown);
    this.grid.update(scrollOffset, velocity, shown);
    this.updateGear(shown > 0.5);
  }

  private updateGear(spiralShown: boolean) {
    const { scrollOffset, velocity } = this.experience.controls;
    const tooth = Math.floor(scrollOffset * World.GEAR_TEETH_PER_CARD);
    if (tooth === this.gearTooth) return;
    this.gearTooth = tooth; // always track, so there's no burst of clicks on reveal
    if (!spiralShown || !this.experience.isActive) return;
    const now = this.experience.time.current;
    if (now - this.lastGearAt < World.GEAR_MIN_INTERVAL_MS) return;
    this.lastGearAt = now;
    this.experience.logics.trigger('gearTick', [Math.abs(velocity)]);
  }

  /** Theme switch (Experience.setColors). */
  setColor(fg: string) {
    this.column.setColor(fg);
    this.grid.setColor(fg);
  }

  destroy() {
    this.staggerTimers.forEach(clearTimeout);
    this.experience.controls.off('click', this.onClick);
    this.experience.controls.off('tap', this.onTap);
    this.planes.forEach((p) => p.dispose());
    this.geometry.dispose();
    this.column.dispose();
    this.grid.dispose();
  }
}
