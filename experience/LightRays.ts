import { GLSL3, HalfFloatType, NoBlending, ShaderMaterial, Uniform, Vector2, WebGLRenderTarget } from 'three';
import type { Texture } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import FogField from './FogField';
import vertexShader from './shaders/fullscreen.vert?raw';
import sunlight from './shaders/sunlight.glsl?raw';
import fragmentShader from './shaders/lightRays.frag?raw';
import type Experience from './Experience';

/**
 * Sunlight (light page) or moonlight (dark page) hanging in hazy air around the spiral.
 *
 * Real shafts are air you can see because it's lit, next to air you can't because something
 * shades it. So that's what this works out, in 3D: each pixel walks through the haze and
 * asks at every step whether the light gets there (sunlight.glsl). The gaps between the
 * clouds and the cards do the rest, and the shafts move because those do.
 *
 * Like the clouds, the result is four depth layers, so shafts pass behind one card and in
 * front of another. edgeFade.frag blends them in and shades the cards with the same light.
 *
 * PERF: an image of ROWS rows, STEPS steps of at most two texture reads, then one small
 * blur. It's redrawn only when the clouds are, and shrinks along with them.
 */
export default class LightRays {
  static readonly NIGHT: number = 1.2;   // how bright moonlit haze is. 0 = off
  static readonly DAY: number = 0.9;     // how bright sunlit haze is
  static readonly DAY_SHADE = 0.06;      // how dark haze in the shade is, by day
  static readonly SHADOWS = { day: 0.3, night: 0.45 }; // how dark a card gets in the shade. 0 = no shadows
  static readonly ON_CARDS = 0.4;        // how much of the haze shows in front of the cards: lower = clearer photos
  static readonly RIM = 0.5;             // night: silver edges on the clouds
  static readonly HAZE = 4.2;            // how far the haze spreads from the axis, world units
  static readonly CLOUD_BLOCK = 0.92;    // how much light a thick cloud stops
  static readonly CLOUD_GAPS = 0.3;      // how thin a cloud must be to let light through: lower = fewer, clearer shafts
  static readonly OPEN_SKY = 0.04;       // how visible light is that hasn't come through the clouds. Higher = more even glow
  static readonly FORWARD = 0.45;        // how much brighter it is toward the light. 0 = even
  /** Toward the light: left, up, and behind the spiral, so the light comes through it at you. */
  static readonly SUN: [number, number, number] = [-0.6, 0.6, -0.1];
  static readonly COLOR_DAY = '#ffe3b3';       // the sunbeams
  static readonly COLOR_DAY_SHADE = '#6f86b5'; // hazy air in the shade: bluish, like distance
  /** What the light multiplies a card's red, green and blue by. 1, 1, 1 = untouched. */
  static readonly TINT: Record<'day' | 'night', [number, number, number]> = {
    day: [1.12, 1.03, 0.89],
    night: [0.96, 0.99, 1.08],
  };
  static readonly COLOR_NIGHT = '#c8dbe8';
  static readonly ROWS = 270;
  static readonly STEPS = 30;

  /** What sunlight.glsl needs; edgeFade.frag uses it too. */
  static readonly defines = {
    SUN_DIRECTION: LightRays.SUN.map((n) => n.toFixed(5)).join(', '),
    SHELL: '2.75', // the cylinder the cards and clouds are on, see clouds.frag
    FIELD_HEIGHT: FogField.HEIGHT.toFixed(5),
    CLOUD_GAPS: LightRays.CLOUD_GAPS.toFixed(5),
    CLOUD_BLOCK: LightRays.CLOUD_BLOCK.toFixed(5),
  };

  private uniforms = {
    uSmoke: new Uniform<Texture | null>(null),
    uView: new Uniform(new Vector2()),
    uDrag: new Uniform(0),
    uLit: new Uniform<Texture | null>(null),
    uDark: new Uniform<Texture | null>(null),
    uTexel: new Uniform(new Vector2()),
  };
  private march = this.material('MARCH');
  private smooth = this.material('SMOOTH');
  private quad = new FullScreenQuad();
  private raw = LightRays.target();
  private result = LightRays.target();
  private seen = -1; // the cloud image these rays belong to

  constructor(private experience: Experience) {}

  private static target() {
    return new WebGLRenderTarget(1, 1, { count: 2, type: HalfFloatType, depthBuffer: false });
  }

  private material(pass: string) {
    return new ShaderMaterial({
      glslVersion: GLSL3, // two outputs
      uniforms: this.uniforms,
      defines: {
        ...LightRays.defines,
        [pass]: '',
        STEPS: LightRays.STEPS,
        HAZE: LightRays.HAZE.toFixed(5),
        OPEN_SKY: LightRays.OPEN_SKY.toFixed(5),
        FORWARD: LightRays.FORWARD.toFixed(5),
      },
      vertexShader,
      fragmentShader: sunlight + fragmentShader,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
  }

  /** [lit haze, shaded haze], one depth layer per channel, nearest first. */
  get layers() { return this.result.textures; }

  /** 0 in list view, when switched off for this theme, or without clouds to shine through. */
  get amount() {
    const fog = this.experience.world?.fog;
    if (!fog || fog.amount === 0 || (fog.dark ? LightRays.NIGHT : LightRays.DAY) === 0) return 0;
    return fog.shown;
  }

  /** Call before the post-processing. */
  render() {
    const fog = this.experience.world?.fog;
    if (!fog || this.amount === 0) {
      this.seen = -1;
      return;
    }
    const { width, height } = this.experience.sizes;
    const rows = Math.round(LightRays.ROWS * fog.scale);
    const columns = Math.min(Math.round((rows * width) / height), rows * 3);
    if (this.raw.width !== columns || this.raw.height !== rows) {
      this.raw.setSize(columns, rows);
      this.result.setSize(columns, rows);
      this.seen = -1;
    }
    if (fog.version === this.seen) return; // same clouds as last time: keep the light too
    this.seen = fog.version;

    const u = this.uniforms;
    u.uSmoke.value = fog.field.texture;
    u.uView.value.copy(fog.view);
    u.uDrag.value = fog.drag;
    u.uTexel.value.set(1 / columns, 1 / rows);
    u.uLit.value = u.uDark.value = null; // never read what's being drawn
    this.draw(this.march, this.raw);
    u.uLit.value = this.raw.textures[0]!;
    u.uDark.value = this.raw.textures[1]!;
    this.draw(this.smooth, this.result);
    this.experience.renderer.instance.setRenderTarget(null);
  }

  private draw(material: ShaderMaterial, target: WebGLRenderTarget) {
    const renderer = this.experience.renderer.instance;
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }

  dispose() {
    this.raw.dispose();
    this.result.dispose();
    this.march.dispose();
    this.smooth.dispose();
    this.quad.dispose();
  }
}
