import { Color, GLSL3, NoBlending, ShaderMaterial, Uniform, Vector2, WebGLRenderTarget } from 'three';
import type { WebGL3DRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import FogField from './FogField';
import { createNoiseVolume } from './noiseVolume';
import fogShader from './shaders/fog.frag?raw';
import cloudShader from './shaders/clouds.frag?raw';
import type Experience from './Experience';

/**
 * A shell of clouds (or plain fog, see STYLE) around the spiral that the cards plough through.
 *
 * FogField simulates it. This class draws it: for each pixel of a SMALL image, clouds.frag
 * (or fog.frag) walks a ray through the shell and adds up what it crosses. The result is kept as four layers,
 * split where solid things can be:
 *
 *   camera -> [0 outside] near cards [1 inside] beads [2 inside] far cards [3 outside]
 *
 * edgeFade.frag then puts each layer in front of or behind the full-size picture using
 * the scene's depth. So it's soft and cheap, but card edges against it stay sharp.
 *
 * Nothing here is in the scene graph; PostProcessing reads `layers` and the uniforms.
 */
export default class Fog {
  /** 'clouds': puffy, sunlit volumes. 'fog': a soft haze, several times cheaper. */
  static readonly STYLE: 'clouds' | 'fog' = 'clouds';
  static readonly OPACITY: number = 1;  // 0 = off
  /** Image height in pixels, and steps along each ray. `small`: screens under 900px. */
  static readonly QUALITY = {
    clouds: { rows: 540, steps: 64, small: { rows: 300, steps: 40 } },
    fog: { rows: 360, steps: 36, small: { rows: 260, steps: 36 } },
  };

  /**
   * PERF: the clouds are the heaviest thing on the page, so they're drawn no more often
   * than the eye can tell: at most ~60 times a second (a 120 Hz screen reuses each image
   * once), and ~30 when the spiral has been still for CALM_MS and they only drift.
   */
  static readonly MOVING_MS = 16;
  static readonly DRIFTING_MS = 33;
  static readonly CALM_MS = 3000;
  /** If scrolling averages slower than this per frame, the image shrinks a level. */
  static readonly SLOW_MS = 21;
  static readonly LEVELS = [1, 0.75, 0.55];

  // Clouds
  static readonly COVER = 0.8;         // how much sky they fill; 0.7 = a few puffs, 1.2 = overcast
  static readonly FRONT_CUT = 0.24;     // how much smaller they are in front of the spiral
  static readonly THICKNESS = 5;        // lower = wispier, higher = more solid
  static readonly SPREAD = 1;           // how far they reach out to the sides and back. 0 = close around the spiral
  static readonly FUNNEL = 1;           // how much they taper like the tornado, foot to top. 0 = not at all
  static readonly HISTORY = 0.7;        // blending with earlier frames: smoother, but smears
  // Fog
  static readonly FRONT = 0.45;         // share of it allowed in front of the cards

  /** [in shadow, lit]. By day: white clouds, with shadows that pick up the blue of the sky. */
  static readonly COLORS_LIGHT = ['#8f9cc0', '#fffaf3'] as const;
  static readonly COLORS_DARK = ['#131c24', '#a9b7c2'] as const;
  /** The horizon still glows a little: what the shadows turn into toward the bottom of the screen. */
  static readonly SHADOW_LOW_DARK = '#34393b';

  readonly shadow = new Color();
  readonly lit = new Color();
  readonly shadowLow = new Color();
  /** 0 = nothing to draw (list view, or switched off). */
  amount = 0;
  /** 1 = spiral open, 0 = collapsed. */
  shown = 0;
  /** Dark page? */
  dark = false;
  /** Goes up with every new image. */
  version = 0;

  // prefers-reduced-motion: no drifting on its own; it still follows the scroll.
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** The physics. The cards' grains are swept along by it too (CardGrains.ts). */
  readonly field = new FogField();
  private noise: WebGL3DRenderTarget | null = null;
  private small: boolean;
  /** [this frame, last frame] */
  private targets = [Fog.target(), Fog.target()];
  private hasHistory = false;
  private waited = 0;    // ms since the clouds were last drawn
  private calm = 0;      // ms since anything moved them
  private lastShown = 0;
  private level = 0;     // index in LEVELS
  private watch = { frames: -60, spent: 0, before: 0, done: false }; // the first second is warm-up
  private fullRows = 1; // before LEVELS, so the cards' grain keeps its size
  private material: ShaderMaterial;
  private quad: FullScreenQuad;

  private static target() {
    return new WebGLRenderTarget(1, 1, { count: 2, depthBuffer: false });
  }

  constructor(private experience: Experience) {
    const clouds = Fog.STYLE === 'clouds';
    this.small = experience.sizes.width < 900;
    if (clouds) this.noise = createNoiseVolume(experience.renderer.instance);
    const quality = Fog.QUALITY[Fog.STYLE];
    this.material = new ShaderMaterial({
      glslVersion: GLSL3, // two outputs
      uniforms: {
        uSmoke: new Uniform<unknown>(null),
        uNoise: new Uniform<unknown>(this.noise?.texture ?? null),
        uLastLight: new Uniform<unknown>(null),
        uLastAlpha: new Uniform<unknown>(null),
        uHistory: new Uniform(0),
        uFrame: new Uniform(0),
        uTime: new Uniform(0),
        uView: new Uniform(new Vector2()), // half the view's size at distance 1
        uDrag: new Uniform(0),
        uOpacity: new Uniform(0),
      },
      defines: {
        STEPS: this.small ? quality.small.steps : quality.steps,
        FIELD_HEIGHT: FogField.HEIGHT.toFixed(5),
        FRONT: Fog.FRONT.toFixed(5),
        COVER: Fog.COVER.toFixed(5),
        FUNNEL: Fog.FUNNEL.toFixed(5),
        SPREAD: Fog.SPREAD.toFixed(5),
        FRONT_CUT: Fog.FRONT_CUT.toFixed(5),
        THICKNESS: Fog.THICKNESS.toFixed(5),
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: clouds ? cloudShader : fogShader,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    this.quad = new FullScreenQuad(this.material);
    this.setColor(experience.fgColor);
    this.resize();
  }

  /** [light, alpha], each with one layer per channel, nearest first. */
  get layers() { return this.targets[0]!.textures; }
  get view() { return this.material.uniforms.uView!.value as Vector2; }
  /** Height of the image, and the frame its grain is on: the cards break into the same grain (World.updateGrain). */
  get rows() { return this.fullRows; }
  get frame() { return this.material.uniforms.uFrame!.value as number; }
  /** Share of the full image size, see LEVELS. */
  get scale() { return Fog.LEVELS[this.level]!; }
  get drag() { return this.material.uniforms.uDrag!.value as number; }

  resize() {
    const { width, height } = this.experience.sizes;
    const quality = Fog.QUALITY[Fog.STYLE];
    this.fullRows = this.small ? quality.small.rows : quality.rows;
    const rows = Math.round(this.fullRows * Fog.LEVELS[this.level]!);
    const columns = Math.min(Math.round((rows * width) / height), rows * 3);
    for (const t of this.targets) t.setSize(columns, rows);
    this.hasHistory = false;
    const { fov, aspect } = this.experience.camera.instance;
    const half = Math.tan((fov * Math.PI) / 360);
    this.view.set(half * aspect, half);
  }

  update(scrollOffset: number, velocity: number, shown: number) {
    const u = this.material.uniforms;
    this.shown = shown;
    this.amount = shown > 0.01 ? Fog.OPACITY * shown : 0;
    if (this.amount === 0) {
      this.field.release();
      this.hasHistory = false;
      return;
    }
    const renderer = this.experience.renderer.instance;
    const { delta } = this.experience.time;
    u.uDrag!.value = velocity * 1.27; // a card's average sideways drag, as in plane.vert: the mean of 2.0 * sin over a card

    // Is it time for a new image? Otherwise the last one is shown again.
    const moving = Math.abs(velocity) > 0.0005 || Math.abs(shown - this.lastShown) > 0.0005;
    this.lastShown = shown;
    this.calm = moving ? 0 : this.calm + delta;
    this.waited += delta;
    if (Math.abs(velocity) > 0.002) this.adapt(delta);
    const interval = this.calm > Fog.CALM_MS ? Fog.DRIFTING_MS : Fog.MOVING_MS;
    if (this.hasHistory && this.waited < interval - 3) return; // 3: frames are never exactly on time
    const seconds = this.waited / 1000;
    this.waited = 0;
    u.uFrame!.value = (u.uFrame!.value + 1) % 64;

    const drift = this.still ? 0 : this.experience.time.elapsed / 1000;
    this.field.step(renderer, scrollOffset, shown, seconds, drift);

    u.uTime!.value = drift;
    const last = this.targets[0]!;
    u.uLastLight!.value = last.textures[0];
    u.uLastAlpha!.value = last.textures[1];
    // Keep less of the old picture while scrolling, when it would show as a ghost.
    u.uHistory!.value = this.hasHistory ? Fog.HISTORY * Math.max(0, 1 - Math.abs(velocity) * 20) : 0;
    this.hasHistory = true;
    this.version++;
    this.targets.reverse();
    u.uSmoke!.value = this.field.texture;
    u.uOpacity!.value = this.amount;
    renderer.setRenderTarget(this.targets[0]!);
    this.quad.render(renderer);
    renderer.setRenderTarget(null);
  }

  /**
   * Too slow while scrolling? Draw a smaller image. If that doesn't help, the clouds
   * weren't the problem (or the screen itself runs at 30 Hz): go back and leave it.
   */
  private adapt(delta: number) {
    const w = this.watch;
    if (w.done) return;
    if (w.frames++ < 0) return;
    w.spent += delta;
    if (w.frames < 90) return;
    const average = w.spent / w.frames;
    w.frames = 0;
    w.spent = 0;
    if (w.before > 0 && average > w.before * 0.92) {
      this.level--;
      w.done = true;
      this.resize();
    } else if (average > Fog.SLOW_MS && this.level < Fog.LEVELS.length - 1) {
      w.before = average;
      this.level++;
      this.resize();
    } else {
      w.before = 0;
    }
  }

  /** Theme switch. Light text = dark page. */
  setColor(fg: string) {
    this.dark = new Color(fg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
    const [shadow, lit] = this.dark ? Fog.COLORS_DARK : Fog.COLORS_LIGHT;
    // sRGB numbers: the scene target is linear and the post pass outputs raw values.
    this.shadow.set(shadow).convertLinearToSRGB();
    this.lit.set(lit).convertLinearToSRGB();
    this.shadowLow.set(this.dark ? Fog.SHADOW_LOW_DARK : shadow).convertLinearToSRGB();
  }

  dispose() {
    this.field.dispose();
    for (const t of this.targets) t.dispose();
    this.noise?.dispose();
    this.material.dispose();
    this.quad.dispose();
  }
}
