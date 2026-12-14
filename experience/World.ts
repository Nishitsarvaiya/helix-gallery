import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Line, LineBasicMaterial, PlaneGeometry, Raycaster, Vector3 } from 'three';
import ProjectPlane from './ProjectPlane';
import GridBackdrop from './GridBackdrop';
import { damp, lerp } from './utils/math';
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

  /**
   * The helix's central axis, drawn as a thin vertical line (x = 0, z = 0).
   * It's in the 3D scene, not the DOM, so it sits INSIDE the spiral: cards in
   * front of it cover it, and it runs over the blurred cards behind. It fades
   * in and out with the cards, and the edge-fade pass softens its ends.
   *
   * While you scroll it SPLITS INTO TWO and coils into a double spring: it's drawn
   * as two strands, each point pushed off the axis on a small circle,
   * `angle = y * COIL_FREQ + phase`, the second strand half a turn (π) round from
   * the first, like a double helix. The radius follows the scroll speed. At rest
   * it eases back to 0, both strands lie on the axis and read as ONE line; the
   * second strand fades in as they separate (STRAND_FADE), so the overlap never
   * looks doubled. Handedness follows the scroll direction, and the phase turns
   * with the cards, so the spring spins with the spiral.
   */
  /** Axis line on/off. Hidden for now: the strands aren't drawn or updated. */
  static readonly AXIS_ENABLED = false;
  static readonly AXIS_OPACITY = 0.35;
  static readonly AXIS_HALF_LENGTH = 12;   // world units above and below the centre
  static readonly AXIS_SEGMENTS = 400;     // enough points for a smooth coil
  static readonly COIL_FREQ = Math.PI * 2; // radians per world unit = 1 turn per unit
  static readonly COIL_STRENGTH = 3;       // scroll speed -> coil radius (was 2)
  static readonly COIL_MAX = 0.3;          // never wider than this (world units)
  static readonly COIL_EASE = 0.12;        // how fast the radius follows the speed
  static readonly STRAND_FADE = 0.06;      // coil radius at which strand 2 is fully shown
  /** The two strands of the axis: [main, second]. See the comment above. */
  private strands: Line<BufferGeometry, LineBasicMaterial>[] = [];
  /** Background grid wrapped around the helix; turns and bends with it. */
  grid: GridBackdrop;
  private strandPositions: Float32Array[] = [];
  private coilRadius = 0;
  private coilStraight = true; // skip rewriting the points while the line is straight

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

    // Colour-space: like the edge-fade fill (see Experience.ts), the scene is
    // drawn into a linear render target and the post pass outputs raw values,
    // so the colour has to be given as sRGB numbers to look like the CSS one.
    // Points are rewritten every frame while coiled, hence DynamicDrawUsage.
    for (let k = 0; k < 2; k++) {
      const positions = new Float32Array((World.AXIS_SEGMENTS + 1) * 3);
      for (let i = 0; i <= World.AXIS_SEGMENTS; i++) {
        positions[i * 3 + 1] = -World.AXIS_HALF_LENGTH + (i / World.AXIS_SEGMENTS) * World.AXIS_HALF_LENGTH * 2;
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(positions, 3).setUsage(DynamicDrawUsage));
      const strand = new Line(
        geometry,
        new LineBasicMaterial({
          color: new Color(experience.fgColor).convertLinearToSRGB(), // CSS --fg; follows the theme
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      // The points move every frame; the line always spans the view, so don't cull it
      // (its bounding sphere would otherwise be from the straight line).
      strand.frustumCulled = false;
      experience.scene.add(strand);
      this.strands.push(strand);
      this.strandPositions.push(positions);
    }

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
    if (!this.experience.isActive || this.experience.logics.menuOpened) return;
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
    if (this.experience.controls.isTouch || this.experience.logics.menuOpened || !this.experience.isActive) return;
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

    // Axis fades with the cards: fully shown when they're all revealed, gone when collapsed.
    let hidden = 0;
    for (const p of this.planes) hidden += p.hiddenProgress;
    const shown = 1 - hidden / this.planes.length;
    const visible = World.AXIS_ENABLED && shown > 0.01;
    if (visible) this.updateCoil();
    // Strand 2 only shows once the strands have separated (see the class comment).
    const split = Math.min(this.coilRadius / World.STRAND_FADE, 1);
    this.strands.forEach((strand, k) => {
      strand.material.opacity = World.AXIS_OPACITY * shown * (k === 0 ? 1 : split * split * (3 - 2 * split));
      strand.visible = visible && (k === 0 || split > 0.001);
    });
    const { scrollOffset, velocity } = this.experience.controls;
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

  /** Theme switch (Experience.setColors). Same sRGB-numbers rule as in the constructor. */
  setAxisColor(fg: string) {
    for (const strand of this.strands) strand.material.color.set(fg).convertLinearToSRGB();
    this.grid.setColor(fg);
  }

  private updateCoil() {
    const { velocity, scrollOffset } = this.experience.controls;
    const target = Math.min(Math.abs(velocity) * World.COIL_STRENGTH, World.COIL_MAX);
    this.coilRadius = lerp(this.coilRadius, target, damp(World.COIL_EASE, this.experience.time.delta, 0.06));

    const straight = this.coilRadius < 1e-4;
    if (straight && this.coilStraight) return; // already straight, nothing to write
    this.coilStraight = straight;

    const r = straight ? 0 : this.coilRadius;
    const hand = velocity < 0 ? -1 : 1;
    // Turn with the cards: a card's angle is (index - scrollOffset) * ANGLE_GAP.
    const phase = -scrollOffset * ProjectPlane.ANGLE_GAP;
    this.strands.forEach((strand, k) => {
      const pos = this.strandPositions[k]!;
      const offset = k * Math.PI; // strand 2 sits half a turn round: a double helix
      for (let i = 0; i <= World.AXIS_SEGMENTS; i++) {
        const y = pos[i * 3 + 1]!;
        const a = hand * y * World.COIL_FREQ + phase + offset;
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 2] = Math.sin(a) * r;
      }
      (strand.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    });
  }

  destroy() {
    this.staggerTimers.forEach(clearTimeout);
    this.experience.controls.off('click', this.onClick);
    this.experience.controls.off('tap', this.onTap);
    this.planes.forEach((p) => p.dispose());
    this.geometry.dispose();
    for (const strand of this.strands) {
      strand.geometry.dispose();
      strand.material.dispose();
      this.experience.scene.remove(strand);
    }
    this.grid.dispose();
  }
}
