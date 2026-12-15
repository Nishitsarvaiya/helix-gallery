import { Color, CylinderGeometry, Mesh, ShaderMaterial, Uniform, Vector2, BackSide } from 'three'
import vertexShader from './shaders/grid.vert?raw'
import fragmentShader from './shaders/grid.frag?raw'
import ProjectPlane from './ProjectPlane'
import type Experience from './Experience'

/**
 * Faint background grid that BENDS WITH THE SPIRAL.
 *
 * A tall open cylinder around the helix's own axis, bigger than the helix, drawn
 * BackSide only: from the camera (outside, at z = 8) that's just its far half, a
 * concave backdrop curving around the spiral. The lines are drawn in the shader
 * in the cylinder's own coordinates:
 *  - vertical lines: angle around the axis. They ROTATE with the spiral.
 *  - "horizontal" lines: HELICAL, at the spiral's exact pitch (VERTICAL_GAP per
 *    ANGLE_GAP), so they run parallel to the path the cards sit on.
 * Scrolling moves the cards in a screw motion (rotate by ANGLE_GAP, drop by
 * VERTICAL_GAP per card). The grid turns the same way, but only at FOLLOW (10%)
 * of the speed: a slow parallax drift, not locked to the cards.
 * The vertex shader adds the same view-space column curve as plane.vert (and a
 * FOLLOW-scaled scroll drag), so the grid bends together with the cards.
 *
 * Cost: one draw call, no textures, line AA from fwidth. Drawn first
 * (renderOrder -1) and without depth writes, so cards always cover it.
 */
export default class GridBackdrop extends Mesh<CylinderGeometry, ShaderMaterial> {
  static readonly RADIUS = 5.5      // well outside the helix (2.6): a backdrop, not a cage
  static readonly HALF_HEIGHT = 9   // taller than the view at the back (z = -5.5)
  static readonly CELL = 0.5        // target cell size in world units (rounded to fit, below)
  static readonly OPACITY = 0.08    // line opacity, of the page's text colour
  /**
   * How much of the spiral's motion the grid follows: 1 = locked to the cards,
   * 0 = still. Low on purpose: it drifts like a distant backdrop (parallax), the
   * same way as the cards but slow enough to barely register. Applies to both
   * the rotation and the scroll drag; the static column curve is unaffected.
   */
  static readonly FOLLOW = 0.1

  constructor(private experience: Experience) {
    // Seamless wrap needs whole numbers of cells: around the circumference, and
    // per helix turn (pitch = 2π · VERTICAL_GAP / ANGLE_GAP) for the helical lines.
    const columns = Math.round((2 * Math.PI * GridBackdrop.RADIUS) / GridBackdrop.CELL)
    const pitch = (2 * Math.PI * ProjectPlane.VERTICAL_GAP) / ProjectPlane.ANGLE_GAP
    const rowsPerTurn = Math.max(1, Math.round(pitch / GridBackdrop.CELL))

    super(
      // 128 around: smooth silhouette. 64 tall: smooth y² bend in the vertex shader.
      new CylinderGeometry(GridBackdrop.RADIUS, GridBackdrop.RADIUS, GridBackdrop.HALF_HEIGHT * 2, 128, 64, true),
      new ShaderMaterial({
        uniforms: {
          uColor: new Uniform(new Color(experience.fgColor).convertLinearToSRGB()),
          uOpacity: new Uniform(GridBackdrop.OPACITY),
          uColumns: new Uniform(columns),
          uRowHeight: new Uniform(pitch / rowsPerTurn),
          uPitchPerRadian: new Uniform(ProjectPlane.VERTICAL_GAP / ProjectPlane.ANGLE_GAP),
          uRotation: new Uniform(0),
          uScrollSpeed: new Uniform(0),
          uResolution: new Uniform(new Vector2(1, 1)),
          uPixelRatio: new Uniform(1),
        },
        vertexShader,
        fragmentShader,
        side: BackSide,
        transparent: true,
        depthWrite: false,
      }),
    )
    this.renderOrder = -1
    this.frustumCulled = false
    this.resize()
    experience.scene.add(this)
  }

  resize() {
    const { width, height, pixelRatio } = this.experience.sizes
    const u = this.material.uniforms
    ;(u.uResolution!.value as Vector2).set(width * pixelRatio, height * pixelRatio)
    u.uPixelRatio!.value = pixelRatio
  }

  /** Follow the spiral, scaled down by FOLLOW (see above). */
  update(scrollOffset: number, velocity: number, shown: number) {
    const u = this.material.uniforms
    u.uRotation!.value = scrollOffset * ProjectPlane.ANGLE_GAP * GridBackdrop.FOLLOW
    u.uScrollSpeed!.value = velocity * GridBackdrop.FOLLOW
    // List view: the spiral collapses, so the grid dims to a hint of itself.
    u.uOpacity!.value = GridBackdrop.OPACITY * (0.4 + 0.6 * shown)
  }

  /** Theme switch. sRGB numbers: the scene target is linear and the post pass outputs raw values. */
  setColor(fg: string) {
    ;(this.material.uniforms.uColor!.value as Color).set(fg).convertLinearToSRGB()
  }

  override dispose() {
    this.experience.scene.remove(this)
    this.geometry.dispose()
    this.material.dispose()
  }
}
