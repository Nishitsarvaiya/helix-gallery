import { BufferGeometry, Float32BufferAttribute, HalfFloatType, NearestFilter, NoBlending, Points, ShaderMaterial, Uniform, Vector2, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import FogField from './FogField';
import ProjectPlane from './ProjectPlane';
import simShader from './shaders/grainsSim.frag?raw';
import vertexShader from './shaders/grains.vert?raw';
import fragmentShader from './shaders/grains.frag?raw';
import type Experience from './Experience';

/**
 * The cards' pixels, swept off in wisps by the currents the clouds move in.
 *
 * Every card is divided into a grid of grains. A texture holds how far each grain is from
 * its place on the card; every frame the headwind and the fluid (FogField) push it, and a
 * pull brings it home (grainsSim.frag). A grain that's away is drawn as a small soft
 * point in the colour of its spot (grains.vert), and plane.frag leaves a hole where it
 * belongs. So pixels are moved, never copied, and the card always becomes whole again.
 *
 * PERF: one small pass (a texel per grain) plus one draw call per card on screen. All of
 * it sleeps once everything is back in place.
 */
export default class CardGrains {
  static readonly GRID: [number, number] = [160, 94];      // grains per card
  static readonly GRID_SMALL: [number, number] = [96, 56]; // screens under 900px
  static readonly SWEEP: number = 0.8; // how easily they're carried off. 0 = they stay put
  static readonly LOOSE = 1;     // share of the card that can come loose, roughly
  static readonly HOLD = 0.55;      // wind they resist before letting go, world units/s
  static readonly PULL = 2;        // pull home against the wind, per second: higher = shorter trails
  static readonly RETURN = 3;   // pull home once the spiral has stopped, per second: lower = slower
  static readonly LINGER_MS = 200; // after a stop they float this long before that takes hold
  static readonly SLEEP_MS = 7000; // after the last movement; by then all are home

  /** Shared with every card's material (plane.frag makes the holes). */
  readonly uniforms: Record<string, Uniform<unknown>>;

  private points: Points[] = [];
  private geometry: BufferGeometry;
  private rows: number; // grains up a card
  private reach = new Uniform(5); // cards further up or down than this are off screen
  private size = new Uniform(1); // one world unit at distance 1, in device pixels
  private state: [WebGLRenderTarget, WebGLRenderTarget];
  private sim: ShaderMaterial;
  private quad: FullScreenQuad;
  private calm = 0; // 0 = only just stopped, 1 = fully settled down
  private idle = Infinity; // ms since the spiral last moved
  // prefers-reduced-motion: the cards stay whole.
  private still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  private static readonly TILES = 4; // cards per row in the state texture

  constructor(private experience: Experience, private count: number) {
    const grid = experience.sizes.width < 900 ? CardGrains.GRID_SMALL : CardGrains.GRID;
    const rows = Math.ceil(count / CardGrains.TILES);
    const target = () => new WebGLRenderTarget(grid[0] * CardGrains.TILES, grid[1] * rows, {
      type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter,
    });
    this.state = [target(), target()];

    this.uniforms = {
      uGrains: new Uniform<unknown>(this.state[0].texture),
      uTiles: new Uniform(new Vector2(CardGrains.TILES, rows)),
      uSwept: new Uniform(0), // 0 = all home, nothing to look up
    };
    this.sim = new ShaderMaterial({
      uniforms: {
        uState: new Uniform<unknown>(null),
        uFlow: new Uniform<unknown>(null),
        uCardFlow: new Uniform(new Vector2()),
        uTiles: this.uniforms.uTiles!,
        uGrid: new Uniform(new Vector2(...grid)),
        uScroll: new Uniform(0),
        uCount: new Uniform(count),
        uTime: new Uniform(0),
        uDelta: new Uniform(0),
        uCalm: new Uniform(0),
        uReach: this.reach,
      },
      defines: {
        FIELD_HEIGHT: FogField.HEIGHT.toFixed(5),
        RADIUS: ProjectPlane.RADIUS.toFixed(5),
        ANGLE_GAP: ProjectPlane.ANGLE_GAP.toFixed(5),
        VERTICAL_GAP: ProjectPlane.VERTICAL_GAP.toFixed(5),
        SWEEP: CardGrains.SWEEP.toFixed(5),
        LOOSE: CardGrains.LOOSE.toFixed(5),
        HOLD: CardGrains.HOLD.toFixed(5),
        RETURN: CardGrains.RETURN.toFixed(5),
        PULL: CardGrains.PULL.toFixed(5),
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: simShader,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    this.quad = new FullScreenQuad(this.sim);

    // One point per grain, at the middle of its cell. Shared by all cards.
    const cells = new Float32Array(grid[0] * grid[1] * 3);
    for (let y = 0, i = 0; y < grid[1]; y++) {
      for (let x = 0; x < grid[0]; x++, i += 3) {
        cells[i] = (x + 0.5) / grid[0];
        cells[i + 1] = (y + 0.5) / grid[1];
      }
    }
    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new Float32BufferAttribute(cells, 3));
    this.rows = grid[1];
    this.resize();
  }

  /** Where a card's grains are in the state texture. */
  static tile(index: number) {
    return new Vector2(index % CardGrains.TILES, Math.floor(index / CardGrains.TILES));
  }

  /** Give a card its grains. They're its child, so they move and scale with it. */
  attach(plane: ProjectPlane) {
    const u = plane.material.uniforms;
    const material = new ShaderMaterial({
      uniforms: {
        uTexture: u.uTexture!, uPlaneSizes: u.uPlaneSizes!, uImageSizes: u.uImageSizes!,
        uRevealProgress: u.uRevealProgress!, uScrollSpeed: u.uScrollSpeed!, uTile: u.uTile!,
        uGrains: this.uniforms.uGrains!, uTiles: this.uniforms.uTiles!,
        uSize: this.size,
      },
      defines: { RADIUS: ProjectPlane.RADIUS.toFixed(5), ROWS: this.rows.toFixed(1) },
      vertexShader,
      fragmentShader,
      // Soft dots. They still write depth, so the clouds know they're there.
      transparent: true,
    });
    const points = new Points(this.geometry, material);
    points.frustumCulled = false; // they leave the card's bounds
    points.visible = false;
    plane.add(points);
    this.points.push(points);
  }

  resize() {
    const { height, pixelRatio } = this.experience.sizes;
    const half = Math.tan((this.experience.camera.instance.fov * Math.PI) / 360);
    this.size.value = (height * pixelRatio) / (2 * half);
    // Half the view's height at the far side of the spiral, plus a card and its trail.
    this.reach.value = half * (8 + ProjectPlane.RADIUS) + 1.1;
  }

  /** Call after the fog has moved. */
  update(field: FogField, scrollOffset: number, velocity: number, shown: number) {
    if (this.still || CardGrains.SWEEP === 0) return;
    const { time, renderer } = this.experience;
    this.idle = Math.abs(velocity) > 0.0005 ? 0 : this.idle + time.delta;
    const awake = this.idle < CardGrains.SLEEP_MS && shown > 0.01;
    this.uniforms.uSwept!.value = awake ? 1 : 0;
    for (const p of this.points) p.visible = awake && Math.abs(p.parent!.position.y) < this.reach.value;
    if (!awake) return;

    const u = this.sim.uniforms;
    u.uState!.value = this.state[0].texture;
    u.uFlow!.value = field.flowTexture;
    (u.uCardFlow!.value as Vector2).copy(field.cardFlow);
    u.uScroll!.value = ((scrollOffset % this.count) + this.count) % this.count; // small numbers: keeps float precision
    u.uTime!.value = (time.elapsed / 1000) % 1000;
    u.uDelta!.value = Math.min(time.delta, 33) / 1000;
    // Rises slowly after a stop, and drops again as soon as the spiral moves.
    this.calm = Math.abs(velocity) > 0.004 ? 0 : Math.min(this.calm + time.delta / CardGrains.LINGER_MS, 1);
    u.uCalm!.value = this.calm;
    renderer.instance.setRenderTarget(this.state[1]);
    this.quad.render(renderer.instance);
    renderer.instance.setRenderTarget(null);
    this.state.reverse();
    this.uniforms.uGrains!.value = this.state[0].texture;
  }

  dispose() {
    for (const p of this.points) {
      p.removeFromParent();
      (p.material as ShaderMaterial).dispose();
    }
    this.geometry.dispose();
    for (const t of this.state) t.dispose();
    this.sim.dispose();
    this.quad.dispose();
  }
}
