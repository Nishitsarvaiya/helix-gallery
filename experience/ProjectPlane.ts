import { DoubleSide, Mesh, PlaneGeometry, ShaderMaterial, Uniform, Vector2 } from 'three';
import vertexShader from './shaders/plane.vert?raw';
import fragmentShader from './shaders/plane.frag?raw';
import sky from './shaders/sky.glsl?raw';
import { damp, lerp } from './utils/math';
import CardGrains from './CardGrains';
import type Experience from './Experience';
import type { ImageTexture } from './Resources';
import type { Project } from '~/data/projects';

/**
 * One card on the helix.
 *
 * Nothing here is animated with GSAP. Every value is a target plus a
 * per-frame damped lerp, which means:
 *   - interruptions are free (hover off mid-animation just changes the target),
 *   - no tween objects are allocated per interaction,
 *   - everything shares the single Time loop.
 */
export default class ProjectPlane extends Mesh<PlaneGeometry, ShaderMaterial> {
  // ---- Layout constants (from the original) ----------------------------
  static readonly SCALE_X = 1.7;     // cards are 1.7:1
  static readonly SCALE_Y = 1;
  static readonly VERTICAL_GAP = 0.33; // world units between consecutive cards (was 0.3)
  static readonly ANGLE_GAP = 0.66;    // radians between consecutive cards (~52°, was 0.82)
  static readonly RADIUS = 2.6;         // helix radius
  // Depth: cards shrink toward the top/bottom of the screen, so the centre card
  // reads as closest. Scale is 1 at screen centre (y = 0), easing down to
  // EDGE_SCALE at EDGE_RANGE world units above/below (~the viewport edge).
  static readonly EDGE_SCALE = 0.9;
  static readonly EDGE_RANGE = 2.5;

  /** How glossy the photos are: the sky's reflection, strongest at steep angles. 0 = matte. */
  static readonly GLOSS = 0.7;

  hoverProgress = 0;
  hoverTarget = 0;
  /** 1 = hidden (collapsed), 0 = fully revealed. Starts hidden, so the first reveal animates in. */
  hiddenProgress = 1;
  hiddenTarget = 1;
  isHovered = false;
  isHidden = true;

  private centerIndex: number;

  constructor(
    private experience: Experience,
    public readonly index: number,
    public readonly project: Project,
    private slotCount: number, // NOT `count`: that name is a three.js Mesh property
    geometry: PlaneGeometry, // shared by every plane, see World
    texture: ImageTexture,
    grain: Record<string, Uniform<unknown>>, // shared by every plane, see World
  ) {
    // Material is built before super() so Mesh doesn't allocate a throwaway default one.
    super(geometry, ProjectPlane.createMaterial(texture, grain, index));
    this.centerIndex = Math.floor(slotCount / 2);
    this.scale.set(ProjectPlane.SCALE_X, ProjectPlane.SCALE_Y, 1);
    experience.scene.add(this);
    this.update();
  }

  /**
   * One material per plane (each has its own texture + hover state). With
   * ~21 planes that's 21 draw calls, which is nothing. See ARCHITECTURE.md for
   * when an InstancedMesh + texture atlas would be worth it.
   * Same shader source = three compiles the program ONCE and shares it.
   */
  private static createMaterial(texture: ImageTexture, grain: Record<string, Uniform<unknown>>, index: number) {
    return new ShaderMaterial({
      uniforms: {
        uTexture: new Uniform(texture),
        uColorStrength: new Uniform(0),
        uZoom: new Uniform(1),
        uPlaneSizes: new Uniform(new Vector2(ProjectPlane.SCALE_X, ProjectPlane.SCALE_Y)),
        uImageSizes: new Uniform(new Vector2(texture.image.width, texture.image.height)),
        uRevealProgress: new Uniform(0),
        uScrollSpeed: new Uniform(0),
        uTile: new Uniform(CardGrains.tile(index)), // this card's part of uGrains
        ...grain,
      },
      defines: { GLOSS: ProjectPlane.GLOSS.toFixed(5) },
      vertexShader,
      fragmentShader: sky + fragmentShader,
      transparent: true, // the reveal mask writes alpha
      side: DoubleSide,  // back faces get the blurred look
    });
  }

  reveal() { this.isHidden = false; this.hiddenTarget = 0; }
  hide() { this.isHidden = true; this.hiddenTarget = 1; }

  setHovered(value: boolean) {
    this.isHovered = value;
    this.hoverTarget = value ? 1 : 0;
  }

  update() {
    const { delta } = this.experience.time;
    const { scrollOffset, velocity } = this.experience.controls;

    // ---- Animate state toward targets (frame-rate independent) ----
    this.hoverProgress = lerp(this.hoverProgress, this.hoverTarget, damp(this.isHovered ? 0.09 : 0.07, delta, 0.2));
    this.hiddenProgress = lerp(this.hiddenProgress, this.hiddenTarget, damp(0.05, delta, 0.15));

    // ---- Where am I on the helix? ----
    // Slot = my index minus how far we've scrolled, wrapped into [0, slotCount).
    // The double modulo handles negative offsets (scrolling backwards).
    let slot = this.index - scrollOffset;
    slot = ((slot % this.slotCount) + this.slotCount) % this.slotCount;
    // Relative to the middle slot. NOTE: k = 0 sits side-on at the right; the
    // camera-facing "centred" card is found in World.updateCentered().
    const k = slot - this.centerIndex;

    // While hiding, cards slide 1.5 units up (or down when revealing) and the
    // radius halves. That's what makes "spiral -> list" look like the helix
    // collapsing into itself.
    const slide = this.isHidden ? 1.5 : -1.5;
    const y = k * ProjectPlane.VERTICAL_GAP - 0.8 - this.hiddenProgress * slide;
    const radius = ProjectPlane.RADIUS * (1 - this.hiddenProgress / 2);
    const angle = k * ProjectPlane.ANGLE_GAP;

    this.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);

    // Shrink with distance from the screen's vertical centre (smoothstep falloff).
    // Same factor on both axes, so the 1.7:1 aspect (and uPlaneSizes) stays valid.
    const t = Math.min(Math.abs(y) / ProjectPlane.EDGE_RANGE, 1);
    const depth = 1 - (1 - ProjectPlane.EDGE_SCALE) * t * t * (3 - 2 * t);
    this.scale.set(ProjectPlane.SCALE_X * depth, ProjectPlane.SCALE_Y * depth, 1);
    // Face outward from the helix axis: tangent rotation + 90°.
    this.rotation.y = -angle + Math.PI / 2;

    // ---- Push state into the shader ----
    const u = this.material.uniforms;
    u.uColorStrength.value = 0.55 * this.hoverProgress;
    u.uZoom.value = 1 + 0.05 * this.hoverProgress;
    // Hover shrinks the mask 5% (a subtle "press"), hide collapses it to 0.
    u.uRevealProgress.value = (1 - this.hoverProgress * 0.05) * (1 - this.hiddenProgress);
    u.uScrollSpeed.value = velocity;
  }

  /** Visible enough to be clickable? */
  get interactive() {
    return this.hiddenProgress < 0.01;
  }

  override dispose() {
    // Geometry is shared. World disposes it once.
    this.material.dispose();
    this.experience.scene.remove(this);
  }
}
