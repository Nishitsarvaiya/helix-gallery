import { HalfFloatType, NoBlending, RepeatWrapping, ShaderMaterial, Uniform, Vector2, WebGLRenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import fluidShader from './shaders/fluid.frag?raw';

export type Pair = [WebGLRenderTarget, WebGLRenderTarget];

/**
 * A small 2D fluid on the GPU: the classic "stable fluids" method. Each step carries the
 * flow along itself, strengthens its eddies, then removes any piling-up, so it swirls
 * instead of bunching together.
 *
 * Subclasses add what stirs it and what it carries: FluidField (the cursor, on screen)
 * and FogField (the cards, wrapped around the spiral). One step is:
 * carry() -> the subclass stirs -> settle().
 * Flow is in grid heights per second.
 */
export default class FluidSolver {
  protected flow: Pair;
  protected core = {
    uFlow: new Uniform<unknown>(null),
    uOther: new Uniform<unknown>(null), // whatever second texture a pass needs
    uTexel: new Uniform(new Vector2()),
    uAspect: new Uniform(1),
    uDelta: new Uniform(0), // seconds
  };
  private quad = new FullScreenQuad();
  private pressure: Pair;
  private scratch: WebGLRenderTarget;
  private targets: WebGLRenderTarget[] = [];
  private materials: ShaderMaterial[] = [];
  private passes: Record<'advect' | 'curl' | 'swirl' | 'divergence' | 'pressure' | 'project', ShaderMaterial>;

  /** `wraps`: the left and right edges are joined, as on a cylinder. */
  constructor(private options: { pressureSteps: number; fade: number; curl: number; wraps: boolean }) {
    this.flow = this.pair();
    this.pressure = this.pair();
    this.scratch = this.target();
    const defines = { FADE: options.fade.toFixed(5), CURL_STRENGTH: options.curl.toFixed(5) };
    const pass = (name: string) => this.material(name, fluidShader, defines);
    this.passes = {
      advect: pass('ADVECT'),
      curl: pass('CURL'),
      swirl: pass('SWIRL'),
      divergence: pass('DIVERGENCE'),
      pressure: pass('PRESSURE'),
      project: pass('PROJECT'),
    };
  }

  protected target() {
    const t = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
    if (this.options.wraps) t.texture.wrapS = RepeatWrapping;
    this.targets.push(t);
    return t;
  }

  /** [read, write]: a pass can't read the texture it's drawing into, so they take turns. */
  protected pair(): Pair {
    return [this.target(), this.target()];
  }

  /** One program: `pass` picks the #ifdef block of `fragmentShader`. */
  protected material(pass: string, fragmentShader: string, defines: Record<string, string> = {}, uniforms: Record<string, Uniform<unknown>> = {}) {
    const material = new ShaderMaterial({
      uniforms: { ...this.core, ...uniforms }, // the Uniform objects themselves are shared
      defines: { [pass]: '', ...defines },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    this.materials.push(material);
    return material;
  }

  /** `aspect` = width / height of the area the grid covers. */
  protected setGrid(columns: number, rows: number, aspect: number) {
    for (const t of this.targets) t.setSize(columns, rows);
    this.core.uTexel.value.set(1 / columns, 1 / rows);
    this.core.uAspect.value = aspect;
  }

  protected draw(renderer: WebGLRenderer, material: ShaderMaterial, to: WebGLRenderTarget, flow: WebGLRenderTarget, other?: WebGLRenderTarget) {
    this.core.uFlow.value = flow.texture;
    this.core.uOther.value = other?.texture ?? null;
    this.quad.material = material;
    renderer.setRenderTarget(to);
    this.quad.render(renderer);
  }

  /** The flow moves itself along. `seconds` = length of this step. */
  protected carry(renderer: WebGLRenderer, seconds: number) {
    this.core.uDelta.value = seconds;
    this.draw(renderer, this.passes.advect, this.flow[1], this.flow[0]);
    this.flow.reverse();
  }

  /** After stirring: keep the eddies alive and cancel any piling-up. */
  protected settle(renderer: WebGLRenderer) {
    const { passes, flow, pressure, scratch } = this;
    this.draw(renderer, passes.curl, scratch, flow[0]);
    this.draw(renderer, passes.swirl, flow[1], flow[0], scratch);
    flow.reverse();

    this.draw(renderer, passes.divergence, scratch, flow[0]);
    for (let i = 0; i < this.options.pressureSteps; i++) {
      // Starts from last frame's pressure, so a few steps are enough.
      this.draw(renderer, passes.pressure, pressure[1], pressure[0], scratch);
      pressure.reverse();
    }
    this.draw(renderer, passes.project, flow[1], flow[0], pressure[0]);
    flow.reverse();
  }

  dispose() {
    for (const t of this.targets) t.dispose();
    for (const m of this.materials) m.dispose();
    this.quad.dispose();
  }
}
