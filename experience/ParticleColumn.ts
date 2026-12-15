import { BufferGeometry, Color, Float32BufferAttribute, NoBlending, Points, ShaderMaterial, Uniform, Vector2 } from 'three';
import vertexShader from './shaders/particles.vert?raw';
import fragmentShader from './shaders/particles.frag?raw';
import ProjectPlane from './ProjectPlane';
import { damp, lerp } from './utils/math';
import type Experience from './Experience';

/**
 * The centre of the spiral: a swirling column of thousands of grains of
 * crushed stone: matte, chipped, mostly dust.
 *
 * Scrolling drives it. The grains climb and turn with the cards, and the swirls they
 * form travel along too, so the column reads as moving UP / DOWN. The faster you
 * scroll, the more it's stirred up and the more the grains streak; then it settles.
 *
 * PERF: one draw call. Each grain is a point; its chipped shape and flat faces are worked
 * out in the fragment shader, so there's no stone geometry. Its whole path is a formula in the vertex shader (start position +
 * time + scroll): no simulation, no render targets, nothing uploaded per frame but a
 * few uniforms. Streaks are drawn by the grain itself, not by a motion-blur pass.
 */
export default class ParticleColumn extends Points<BufferGeometry, ShaderMaterial> {
  static readonly COUNT = 20000;
  static readonly COUNT_SMALL = 8000;   // screens under 900px
  static readonly RADIUS = 0.5;        // of the column, before swirling (a card is 1 tall)
  static readonly SIZE = 1;             // grain size multiplier
  /** Clumps, gaps, stray flakes and rattle. 0 = smooth column, 1 = as designed, 2 = falling apart. */
  static readonly ROUGH = 0;
  static readonly SWIRL = 0.2;            // how far the flow pulls the column out of shape
  static readonly IDLE_SPEED = 0.22;    // drift when nobody scrolls. 0 = still
  static readonly STIR = 4;             // scroll speed -> how stirred up (a fling is ~0.25)
  static readonly STREAK = 1;         // length of the streaks, in frames of movement
  /** Monochrome: greys from the darkest to the lightest grain, 0 = black, 1 = white. */
  static readonly TONES_LIGHT = [0.06, 0.7] as const;  // on a light page
  static readonly TONES_DARK = [0.28, 1] as const;     // on a dark page

  // prefers-reduced-motion: no drifting on its own; it still follows the scroll.
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private experience: Experience) {
    const count = experience.sizes.width < 900 ? ParticleColumn.COUNT_SMALL : ParticleColumn.COUNT;
    super(ParticleColumn.createGeometry(count), new ShaderMaterial({
      uniforms: {
        uTime: new Uniform(0),
        uScrollOffset: new Uniform(0), // in cards
        uScrollSpeed: new Uniform(0),
        uStir: new Uniform(0),         // 0 calm .. 1 stirred up
        uShown: new Uniform(0),        // 1 = spiral open, 0 = collapsed
        uDark: new Uniform(0),         // 1 = dark page, 0 = light page
        uViewHeight: new Uniform(1),   // drawing buffer height: world size -> pixels
        uTones: new Uniform(new Vector2()), // darkest and lightest grey
      },
      defines: {
        VERTICAL_GAP: ProjectPlane.VERTICAL_GAP.toFixed(5),
        ANGLE_GAP: ProjectPlane.ANGLE_GAP.toFixed(5),
        SWIRL: ParticleColumn.SWIRL.toFixed(5),
        SIZE: ParticleColumn.SIZE.toFixed(5),
        ROUGH: ParticleColumn.ROUGH.toFixed(5),
        STREAK: ParticleColumn.STREAK.toFixed(5),
      },
      vertexShader,
      fragmentShader,
      // Solid grains: drawn before the cards and into the depth buffer, so they hide each
      // other and the far cards, and the near cards hide them. No sorting needed.
      blending: NoBlending,
    }));
    this.frustumCulled = false; // the shader places everything, three's bounds mean nothing
    this.visible = false; // update() decides
    this.setColor(experience.fgColor);
    this.resize();
    experience.scene.add(this);
  }

  /** `position` = where a grain starts: (angle, height 0..1, radius). The shader does the rest. */
  private static createGeometry(count: number) {
    const start = new Float32Array(count * 3);
    const random = new Float32Array(count * 3); // size, how closely it follows the scroll, shade of grey
    for (let i = 0; i < count; i++) {
      const stray = Math.random() < 0.06; // a few loose ones around the column
      start[i * 3] = Math.random() * Math.PI * 2;
      start[i * 3 + 1] = Math.random();
      // sqrt: even density across the disc
      start[i * 3 + 2] = ParticleColumn.RADIUS * (stray ? 1 + Math.random() * 1.1 : Math.sqrt(Math.random()));
      random[i * 3] = Math.random();
      random[i * 3 + 1] = Math.random();
      random[i * 3 + 2] = Math.random();
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(start, 3));
    g.setAttribute('aRandom', new Float32BufferAttribute(random, 3));
    return g;
  }

  update(scrollOffset: number, velocity: number, shown: number) {
    this.visible = shown > 0.01; // list view: no draw call
    const u = this.material.uniforms;
    const { delta, elapsed } = this.experience.time;
    // Stirs up quickly, settles slowly.
    const stir = Math.min(Math.abs(velocity) * ParticleColumn.STIR, 1);
    u.uStir!.value = lerp(u.uStir!.value, stir, damp(stir > u.uStir!.value ? 0.12 : 0.03, delta, 0.06));
    if (!this.visible) return;
    if (!this.still) u.uTime!.value = (elapsed / 1000) * ParticleColumn.IDLE_SPEED;
    u.uScrollOffset!.value = scrollOffset;
    u.uScrollSpeed!.value = velocity;
    u.uShown!.value = shown;
  }

  resize() {
    const { height, pixelRatio } = this.experience.sizes;
    this.material.uniforms.uViewHeight!.value = height * pixelRatio;
  }

  /** Theme switch. Only dark vs. light matters here: light text = dark page. */
  setColor(fg: string) {
    const dark = new Color(fg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
    const u = this.material.uniforms;
    u.uDark!.value = dark ? 1 : 0
      ; (u.uTones!.value as Vector2).fromArray(dark ? ParticleColumn.TONES_DARK : ParticleColumn.TONES_LIGHT);
  }

  override dispose() {
    this.experience.scene.remove(this);
    this.geometry.dispose();
    this.material.dispose();
  }
}
