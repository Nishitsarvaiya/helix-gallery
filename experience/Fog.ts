import { Color, GLSL3, HalfFloatType, NoBlending, ShaderMaterial, Uniform, Vector2, WebGLRenderTarget } from 'three';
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

  // Clouds
  static readonly COVER = 0.8;         // how much sky they fill; 0.7 = a few puffs, 1.2 = overcast
  static readonly FRONT_CUT = 0.24;     // how much smaller they are in front of the spiral
  static readonly THICKNESS = 5;        // lower = wispier, higher = more solid
  static readonly SPREAD = 1;           // how far they reach out to the sides and back. 0 = close around the spiral
  static readonly FUNNEL = 1;           // how much they taper like the tornado, foot to top. 0 = not at all
  static readonly HISTORY = 0.7;        // blending with earlier frames: smoother, but smears
  // Fog
  static readonly FRONT = 0.45;         // share of it allowed in front of the cards

  /** [in shadow, lit]. On the white page it's the shadows that draw the shapes. */
  static readonly COLORS_LIGHT = ['#5e5e5e', '#d2d2d2'] as const;
  static readonly COLORS_DARK = ['#1f1f1f', '#cacaca'] as const;

  readonly shadow = new Color();
  readonly lit = new Color();
  /** 0 = nothing to draw (list view, or switched off). */
  amount = 0;

  // prefers-reduced-motion: no drifting on its own; it still follows the scroll.
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** The physics. The cards' grains are swept along by it too (CardGrains.ts). */
  readonly field = new FogField();
  private noise: WebGL3DRenderTarget | null = null;
  private small: boolean;
  /** [this frame, last frame] */
  private targets = [Fog.target(), Fog.target()];
  private hasHistory = false;
  private material: ShaderMaterial;
  private quad: FullScreenQuad;

  private static target() {
    return new WebGLRenderTarget(1, 1, { count: 2, type: HalfFloatType, depthBuffer: false });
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
  get rows() { return this.targets[0]!.height; }
  get frame() { return this.material.uniforms.uFrame!.value as number; }
  get drag() { return this.material.uniforms.uDrag!.value as number; }

  resize() {
    const { width, height } = this.experience.sizes;
    const quality = Fog.QUALITY[Fog.STYLE];
    const rows = this.small ? quality.small.rows : quality.rows;
    const columns = Math.min(Math.round((rows * width) / height), rows * 3);
    for (const t of this.targets) t.setSize(columns, rows);
    this.hasHistory = false;
    const { fov, aspect } = this.experience.camera.instance;
    const half = Math.tan((fov * Math.PI) / 360);
    this.view.set(half * aspect, half);
  }

  update(scrollOffset: number, velocity: number, shown: number) {
    const u = this.material.uniforms;
    u.uFrame!.value = (u.uFrame!.value + 1) % 64;
    this.amount = shown > 0.01 ? Fog.OPACITY * shown : 0;
    if (this.amount === 0) {
      this.field.release();
      this.hasHistory = false;
      return;
    }
    const renderer = this.experience.renderer.instance;
    const { delta, elapsed } = this.experience.time;
    const drift = this.still ? 0 : elapsed / 1000;
    this.field.step(renderer, scrollOffset, shown, delta / 1000, drift);

    u.uTime!.value = drift;
    const last = this.targets[0]!;
    u.uLastLight!.value = last.textures[0];
    u.uLastAlpha!.value = last.textures[1];
    // Keep less of the old picture while scrolling, when it would show as a ghost.
    u.uHistory!.value = this.hasHistory ? Fog.HISTORY * Math.max(0, 1 - Math.abs(velocity) * 20) : 0;
    this.hasHistory = true;
    this.targets.reverse();
    u.uSmoke!.value = this.field.texture;
    u.uDrag!.value = velocity * 1.27; // a card's average sideways drag, as in plane.vert: the mean of 2.0 * sin over a card
    u.uOpacity!.value = this.amount;
    renderer.setRenderTarget(this.targets[0]!);
    this.quad.render(renderer);
    renderer.setRenderTarget(null);
  }

  /** Theme switch. Light text = dark page. */
  setColor(fg: string) {
    const dark = new Color(fg).getHSL({ h: 0, s: 0, l: 0 }).l > 0.5;
    const [shadow, lit] = dark ? Fog.COLORS_DARK : Fog.COLORS_LIGHT;
    // sRGB numbers: the scene target is linear and the post pass outputs raw values.
    this.shadow.set(shadow).convertLinearToSRGB();
    this.lit.set(lit).convertLinearToSRGB();
  }

  dispose() {
    this.field.dispose();
    for (const t of this.targets) t.dispose();
    this.noise?.dispose();
    this.material.dispose();
    this.quad.dispose();
  }
}
