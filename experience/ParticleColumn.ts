import { BufferGeometry, Color, Float32BufferAttribute, NoBlending, Points, ShaderMaterial, Uniform } from 'three';
import vertexShader from './shaders/particles.vert?raw';
import fragmentShader from './shaders/particles.frag?raw';
import sky from './shaders/sky.glsl?raw';
import FluidField from './FluidField';
import ProjectPlane from './ProjectPlane';
import { damp, lerp } from './utils/math';
import type Experience from './Experience';

/**
 * The centre of the spiral: a tornado of thousands of small polished beads, in greys,
 * that reflect a photo of the sky.
 *
 * Scrolling drives it. The beads climb and turn with the cards, and the swirls they
 * form travel along too, so the column reads as moving UP / DOWN. The faster you
 * scroll, the more it's stirred up and the more the beads streak; then it settles.
 *
 * Every bead has a home: most on the wall of the funnel, gathered into bands that
 * wind up it, and some in thin streams just outside, parallel to the path of the cards. The cursor
 * stirs an invisible fluid (FluidField.ts); its currents carry beads off, and they ease
 * back home as the water settles.
 *
 * PERF: one draw call, plus the tiny fluid. Each bead is a point; its roundness is worked
 * out in the fragment shader, so there's no sphere geometry, and its reflection is one texture read. Its home is a formula in the
 * vertex shader (start position + time + scroll), so no bead is simulated and nothing is
 * uploaded per frame but a few uniforms. Streaks are drawn by the bead itself, not by a motion-blur pass.
 */
export default class ParticleColumn extends Points<BufferGeometry, ShaderMaterial> {
  static readonly COUNT = 16000;
  static readonly COUNT_SMALL = 8000;   // screens under 900px
  static readonly RADIUS = 0.4;        // of the tornado about halfway up, before swirling (a card is 1 tall)
  static readonly FOOT = 1;         // width at the bottom, x RADIUS
  static readonly TOP = 3.5;           // width at the top, x RADIUS (keep TOP x RADIUS under ~1.5: the clouds start there)
  static readonly SPIN = 1.8;          // how fast it turns with the scroll. 1 = like the cards
  static readonly SWAY = 0.22;         // how far it bends and its foot wanders
  static readonly SIZE = 0.9;             // bead size multiplier
  /** Clumps, gaps, stray flakes and rattle. 0 = smooth column, 1 = as designed, 2 = falling apart. */
  static readonly ROUGH = 0.5;
  static readonly SWIRL = 0.2;            // how far the flow pulls the column out of shape
  static readonly IDLE_SPEED = 0.08;    // drift when nobody scrolls. 0 = still
  static readonly STIR = 4;             // scroll speed -> how stirred up (a fling is ~0.25)
  static readonly STREAK = 1;         // length of the streaks, in frames of movement
  static readonly SPIRAL = 0.16;        // how far the column winds off its axis while scrolling
  static readonly ORBITERS = 0.1;       // share of beads in the outer streams
  static readonly FLUID: number = 1;    // how far the cursor's currents carry beads. 0 = off
  static readonly SHINE = 1;            // how strongly the beads reflect the sky. 0 = dull
  static readonly SKY_COLOR = 0.8;      // how much of the sky's colour that keeps. 0 = pure grey reflections
  /**
   * Greys, from the sparse outside to the heart of a cluster; 5 each. Mid greys by day, so
   * they sit in the bright sky; darker at night, but not so dark that they vanish into it.
   */
  static readonly COLORS_LIGHT = ['#dedede', '#c8c8c8', '#b0b0b0', '#8a8a8a', '#9c9c9c'];
  static readonly COLORS_DARK = ['#8c8c8c', '#6e6e6e', '#525252', '#1a1a1a', '#363636'];

  // prefers-reduced-motion: no drifting on its own; it still follows the scroll.
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  private fluid = new FluidField();

  constructor(private experience: Experience, skyPhoto: Uniform<unknown>) {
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
        uFluid: new Uniform(null),     // displacement on screen, from the cursor's fluid
        uSky: skyPhoto,                // shared, see World.setSky
        uClock: new Uniform(0),        // seconds, for shimmer and sparkle
        uRamp: new Uniform(ParticleColumn.COLORS_LIGHT.map(() => new Color())), // setColor() fills it
      },
      defines: {
        VERTICAL_GAP: ProjectPlane.VERTICAL_GAP.toFixed(5),
        ANGLE_GAP: ProjectPlane.ANGLE_GAP.toFixed(5),
        RADIUS: ParticleColumn.RADIUS.toFixed(5),
        FOOT: ParticleColumn.FOOT.toFixed(5),
        TOP: ParticleColumn.TOP.toFixed(5),
        SPIN: ParticleColumn.SPIN.toFixed(5),
        SWAY: ParticleColumn.SWAY.toFixed(5),
        SWIRL: ParticleColumn.SWIRL.toFixed(5),
        SIZE: ParticleColumn.SIZE.toFixed(5),
        ROUGH: ParticleColumn.ROUGH.toFixed(5),
        SPIRAL: ParticleColumn.SPIRAL.toFixed(5),
        FLUID: ParticleColumn.FLUID.toFixed(5),
        SHINE: ParticleColumn.SHINE.toFixed(5),
        SKY_COLOR: ParticleColumn.SKY_COLOR.toFixed(5),
        STREAK: ParticleColumn.STREAK.toFixed(5),
      },
      vertexShader,
      fragmentShader: sky + fragmentShader,
      // Solid beads: drawn before the cards and into the depth buffer, so they hide each
      // other and the far cards, and the near cards hide them. No sorting needed.
      blending: NoBlending,
    }));
    this.frustumCulled = false; // the shader places everything, three's bounds mean nothing
    this.visible = false; // update() decides
    this.setColor(experience.fgColor);
    this.resize();
    experience.scene.add(this);
  }

  /** `position` = where a bead starts: (angle, height 0..1, radius). The shader does the rest. */
  private static createGeometry(count: number) {
    const start = new Float32Array(count * 3);
    const random = new Float32Array(count * 4); // size, how closely it follows the scroll, colour, stream (0 = column)
    for (let i = 0; i < count; i++) {
      const orbits = Math.random() < ParticleColumn.ORBITERS;
      start[i * 3] = Math.random() * Math.PI * 2;
      start[i * 3 + 1] = Math.random();
      start[i * 3 + 2] = orbits
        ? ParticleColumn.RADIUS * (1.5 + 1.6 * Math.random() ** 2) // mostly close in
        : ParticleColumn.RADIUS * Math.sqrt(Math.random()); // sqrt: even density across the disc
      random[i * 4] = Math.random();
      random[i * 4 + 1] = Math.random();
      random[i * 4 + 2] = Math.random();
      random[i * 4 + 3] = orbits ? 1 + Math.floor(Math.random() * 3) : 0;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(start, 3));
    g.setAttribute('aRandom', new Float32BufferAttribute(random, 4));
    return g;
  }

  update(scrollOffset: number, velocity: number, shown: number) {
    this.visible = shown > 0.01; // list view: no draw call
    const u = this.material.uniforms;
    const { delta, elapsed } = this.experience.time;
    // Stirs up quickly, settles slowly.
    const stir = Math.min(Math.abs(velocity) * ParticleColumn.STIR, 1);
    u.uStir!.value = lerp(u.uStir!.value, stir, damp(stir > u.uStir!.value ? 0.12 : 0.03, delta, 0.06));
    if (!this.visible) {
      this.fluid.release(); // so coming back doesn't read as one huge swipe
      return;
    }
    if (!this.still) {
      u.uTime!.value = (elapsed / 1000) * ParticleColumn.IDLE_SPEED;
      u.uClock!.value = elapsed / 1000;
    }
    u.uScrollOffset!.value = scrollOffset;
    u.uScrollSpeed!.value = velocity;
    u.uShown!.value = shown;
    this.updateCursor(delta);
  }

  private updateCursor(delta: number) {
    const { controls, renderer } = this.experience;
    const { x, y } = controls.normalizedMouse;
    // Touch has no hovering cursor, and (0, 0) means the mouse hasn't moved yet.
    if (controls.isTouch || ParticleColumn.FLUID === 0 || (x === 0 && y === 0)) return;
    this.fluid.step(renderer.instance, x * 0.5 + 0.5, y * 0.5 + 0.5, delta);
    this.material.uniforms.uFluid!.value = this.fluid.texture;
  }

  resize() {
    const { width, height, pixelRatio } = this.experience.sizes;
    this.fluid.resize(width, height);
    this.material.uniforms.uViewHeight!.value = height * pixelRatio;
  }

  /** Theme switch. Light text = dark page. */
  setColor(fg: string) {
    const dark = new Color(fg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
    const u = this.material.uniforms;
    u.uDark!.value = dark ? 1 : 0;
    const colors = dark ? ParticleColumn.COLORS_DARK : ParticleColumn.COLORS_LIGHT;
    // sRGB numbers: the scene target is linear and the post pass outputs raw values.
    (u.uRamp!.value as Color[]).forEach((c, i) => c.set(colors[i]!).convertLinearToSRGB());
  }

  override dispose() {
    this.experience.scene.remove(this);
    this.geometry.dispose();
    this.material.dispose();
    this.fluid.dispose();
  }
}
