import { Color, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, Mesh, Points, ShaderMaterial, Uniform } from 'three'
import helixVertex from './shaders/stem.vert?raw'
import helixFragment from './shaders/stem.frag?raw'
import particlesVertex from './shaders/stemParticles.vert?raw'
import particlesFragment from './shaders/stemParticles.frag?raw'
import ProjectPlane from './ProjectPlane'
import { createHelix, createParticles } from './stemGeometry'
import type { Texture } from 'three'
import type Experience from './Experience'

/**
 * The centre of the spiral: a double helix of dark polished glass, with small motes
 * drifting around it.
 *
 * It has almost no colour of its own. It mirrors a small studio of coloured lights
 * (worked out in stem.frag) and the photo of the project that's front and centre, so
 * its colours change with the work. The motes take theirs from the same photo.
 *
 * It makes the scroll readable as UP / DOWN: the helix is locked to the cards, so
 * its rungs climb and turn with them in the same screw motion.
 *
 * PERF: three draw calls (helix depth, helix, particles), no extra passes or downloads
 * (it reuses the card photos).
 *  - The helix is one "joint" (stemGeometry.ts) instanced per card. It never
 *    changes; all we send per frame is (angle, y, reveal) per card.
 *  - Particles are moved entirely in the vertex shader: nothing per frame but uniforms.
 *
 * Why two passes for the helix: its edges are soft (see-through), so it has to blend.
 * Depth first, then colour, keeps only the nearest surface, so where a rung meets a
 * strand they read as one piece.
 * Everything sits at the scene's origin, so three's back-to-front sort puts it after
 * the far cards and before the near ones (which cover it).
 */
export default class Stem {
  static readonly PARTICLES = 140
  /** Overall strength, 0..1. */
  static readonly HELIX_OPACITY = 1
  static readonly PARTICLE_OPACITY = 0.85
  /** How much of the centred photo's colour the glass picks up. 0 = only the studio lights. */
  static readonly PHOTO = 0.75
  /** Unevenness of the surface. 0 = perfectly smooth tubes (straight, cartoonish stripes). */
  static readonly RIPPLE = 0.14
  /** Cross-fade when another project becomes the centred one. */
  static readonly PHOTO_FADE_MS = 700
  /** Sideways drag while scrolling. The cards' is 2.0 (plane.vert): heavier, so it lags them. */
  static readonly TRUNK_DRAG = 0.8

  private cards: InstancedBufferAttribute
  private depth: Mesh<ReturnType<typeof createHelix>, ShaderMaterial>
  private helix: Mesh<ReturnType<typeof createHelix>, ShaderMaterial>
  private particles: Points<ReturnType<typeof createParticles>, ShaderMaterial>
  // prefers-reduced-motion: no drifting on their own; they still follow the scroll.
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // Shared by both materials, so each value is set once.
  private uniforms = {
    uTime: new Uniform(0),          // seconds
    uScrollOffset: new Uniform(0),  // in cards
    uScrollSpeed: new Uniform(0),
    uShown: new Uniform(0),         // 1 = spiral open, 0 = collapsed
    uDark: new Uniform(0),          // 1 = dark page, 0 = light page
    uViewHeight: new Uniform(1),    // drawing buffer height, sizes the particles
    uPhotoA: new Uniform<Texture | null>(null), // fading from A...
    uPhotoB: new Uniform<Texture | null>(null), // ...to B
    uPhotoMix: new Uniform(1),
  }
  private photoFade = 1 // 0..1, linear; uPhotoMix is the eased value

  constructor(private experience: Experience, count: number) {
    this.cards = new InstancedBufferAttribute(new Float32Array(count * 3), 3)
    this.cards.setUsage(DynamicDrawUsage)
    const geometry = createHelix()
    geometry.setAttribute('aCard', this.cards)
    geometry.instanceCount = count

    // Created in drawing order: at equal distance three keeps it.
    this.depth = new Mesh(geometry, this.createMaterial(helixVertex, helixFragment))
    this.depth.material.colorWrite = false
    this.depth.material.depthWrite = true
    this.helix = new Mesh(geometry, this.createMaterial(helixVertex, helixFragment))
    this.particles = new Points(createParticles(Stem.PARTICLES), this.createMaterial(particlesVertex, particlesFragment))
    for (const object of [this.depth, this.helix, this.particles]) {
      object.frustumCulled = false // the shaders place everything, three's bounds mean nothing
      object.visible = false // update() decides
      experience.scene.add(object)
    }
    this.setColor(experience.fgColor)
    this.resize()
  }

  private createMaterial(vertexShader: string, fragmentShader: string) {
    return new ShaderMaterial({
      uniforms: this.uniforms,
      defines: {
        VERTICAL_GAP: ProjectPlane.VERTICAL_GAP.toFixed(5),
        ANGLE_GAP: ProjectPlane.ANGLE_GAP.toFixed(5),
        TRUNK_DRAG: Stem.TRUNK_DRAG.toFixed(5),
        HELIX_OPACITY: Stem.HELIX_OPACITY.toFixed(5),
        PARTICLE_OPACITY: Stem.PARTICLE_OPACITY.toFixed(5),
        PHOTO: Stem.PHOTO.toFixed(5),
        RIPPLE: Stem.RIPPLE.toFixed(5),
      },
      vertexShader,
      fragmentShader,
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true, // the shaders output premultiplied colour
    })
  }

  /** Call after the planes have updated: the helix copies where they are. */
  update(planes: ProjectPlane[], scrollOffset: number, velocity: number, shown: number, centered: ProjectPlane | null) {
    const visible = shown > 0.01 // list view: no draw calls, no upload
    this.depth.visible = this.helix.visible = this.particles.visible = visible
    if (!visible) return
    const data = this.cards.array as Float32Array
    for (let i = 0; i < planes.length; i++) {
      const p = planes[i]!
      data[i * 3] = Math.PI / 2 - p.rotation.y // back to the helix angle
      data[i * 3 + 1] = p.position.y
      data[i * 3 + 2] = 1 - p.hiddenProgress
    }
    this.cards.needsUpdate = true
    const u = this.uniforms
    if (!this.still) u.uTime.value = this.experience.time.elapsed / 1000
    u.uScrollOffset.value = scrollOffset
    u.uScrollSpeed.value = velocity
    u.uShown.value = shown
    this.updatePhoto((centered ?? planes[0])?.material.uniforms.uTexture?.value ?? null)
  }

  /**
   * Fade to the centred project's photo. A fade always finishes before the next one
   * starts; on a fast scroll that skips the projects in between instead of jumping.
   */
  private updatePhoto(photo: Texture | null) {
    const u = this.uniforms
    if (!u.uPhotoB.value) u.uPhotoA.value = u.uPhotoB.value = photo // first frame: no fade
    if (this.photoFade >= 1 && photo !== u.uPhotoB.value) {
      u.uPhotoA.value = u.uPhotoB.value
      u.uPhotoB.value = photo
      this.photoFade = 0
    }
    this.photoFade = Math.min(this.photoFade + this.experience.time.delta / Stem.PHOTO_FADE_MS, 1)
    const t = this.photoFade
    u.uPhotoMix.value = t * t * (3 - 2 * t)
  }

  resize() {
    const { height, pixelRatio } = this.experience.sizes
    this.uniforms.uViewHeight.value = height * pixelRatio
  }

  /** Theme switch. The colours are reflections; only dark vs. light matters. Light text = dark page. */
  setColor(fg: string) {
    this.uniforms.uDark.value = new Color(fg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5 ? 1 : 0
  }

  dispose() {
    for (const object of [this.depth, this.helix, this.particles]) {
      this.experience.scene.remove(object)
      object.geometry.dispose()
      object.material.dispose()
    }
  }
}
