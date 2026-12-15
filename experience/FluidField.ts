import { HalfFloatType, NoBlending, ShaderMaterial, Uniform, Vector2, WebGLRenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import fragmentShader from './shaders/fluid.frag?raw';
import { damp } from './utils/math';

/**
 * A small invisible fluid covering the screen, stirred by the cursor.
 *
 * It's the classic "stable fluids" method: each step carries the flow along itself,
 * strengthens its eddies, then removes any piling-up so it swirls instead of bunching
 * together. That's what gives curling currents that keep moving after the mouse stops.
 *
 * `texture` isn't the flow itself but a displacement that EASES toward it (EASE per
 * frame). Anything that reads it is carried off gently and drifts home as the flow dies.
 * Units: screen heights (displacement) and screen heights per second (flow).
 *
 * PERF: about 14 passes, but over a grid only ROWS cells tall (~170 x 96), in total
 * about 4% of the pixels of a single pass over a Retina screen. It sleeps once the water is still.
 */
export default class FluidField {
  static readonly ROWS = 96;
  static readonly PRESSURE_STEPS = 8;
  static readonly RADIUS = 0.07;     // of the stirring cursor, in screen heights
  static readonly FADE = 1.2;        // how fast currents die, per second
  static readonly CURL = 10;         // how strongly eddies are kept alive
  static readonly CARRY = 0.2;       // how far a current carries things, in seconds of flow
  static readonly EASE = 0.07;       // per 60fps frame, toward the current and back home
  static readonly MAX_SPEED = 2.5;
  static readonly SLEEP_MS = 6000;

  private quad = new FullScreenQuad();
  private flow = FluidField.pair();
  private pressure = FluidField.pair();
  private offset = FluidField.pair();
  private scratch = FluidField.target();
  private aspect = 1;
  private cursor: Vector2 | null = null;
  private idle = Infinity; // ms since the cursor last moved

  private uniforms = {
    uFlow: new Uniform<unknown>(null),
    uOther: new Uniform<unknown>(null), // whatever second texture a pass needs
    uTexel: new Uniform(new Vector2()),
    uAspect: new Uniform(1),
    uDelta: new Uniform(0), // seconds
    uFrom: new Uniform(new Vector2()),
    uTo: new Uniform(new Vector2()),
    uStir: new Uniform(new Vector2()),
    uEase: new Uniform(0),
  };
  private passes = {
    advect: this.material('ADVECT'),
    stir: this.material('STIR'),
    curl: this.material('CURL'),
    swirl: this.material('SWIRL'),
    divergence: this.material('DIVERGENCE'),
    pressure: this.material('PRESSURE'),
    project: this.material('PROJECT'),
    ease: this.material('EASE'),
  };

  private static target() {
    return new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  }
  /** [read, write]: a pass can't read the texture it's drawing into, so they take turns. */
  private static pair(): [WebGLRenderTarget, WebGLRenderTarget] {
    return [FluidField.target(), FluidField.target()];
  }

  get texture() { return this.offset[0].texture; }

  private material(pass: string) {
    return new ShaderMaterial({
      uniforms: this.uniforms,
      defines: {
        [pass]: '',
        RADIUS: FluidField.RADIUS.toFixed(5),
        FADE: FluidField.FADE.toFixed(5),
        CURL_STRENGTH: FluidField.CURL.toFixed(5),
        CARRY: FluidField.CARRY.toFixed(5),
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
  }

  resize(width: number, height: number) {
    this.aspect = width / height;
    const columns = Math.min(Math.round(FluidField.ROWS * this.aspect), 256);
    for (const t of [...this.flow, ...this.pressure, ...this.offset, this.scratch]) t.setSize(columns, FluidField.ROWS);
    this.uniforms.uTexel.value.set(1 / columns, 1 / FluidField.ROWS);
    this.uniforms.uAspect.value = this.aspect;
  }

  private draw(renderer: WebGLRenderer, material: ShaderMaterial, to: WebGLRenderTarget, flow: WebGLRenderTarget, other?: WebGLRenderTarget) {
    this.uniforms.uFlow.value = flow.texture;
    this.uniforms.uOther.value = other?.texture ?? null;
    this.quad.material = material;
    renderer.setRenderTarget(to);
    this.quad.render(renderer);
  }

  /** Forget where the cursor was, so its next position doesn't count as a swipe. */
  release() { this.cursor = null; }

  /** `x`, `y`: cursor on screen, 0..1 from the bottom left. `deltaMs`: frame time. */
  step(renderer: WebGLRenderer, x: number, y: number, deltaMs: number) {
    if (deltaMs <= 0) return;
    const u = this.uniforms;
    const dt = Math.min(deltaMs, 33) / 1000;
    this.cursor ??= new Vector2(x, y);
    const moved = Math.hypot((x - this.cursor.x) * this.aspect, y - this.cursor.y);
    this.idle = moved > 1e-5 ? 0 : this.idle + deltaMs;
    if (this.idle > FluidField.SLEEP_MS) return; // still water

    u.uDelta.value = dt;
    const { passes, flow, pressure, offset, scratch } = this;
    const swap = (pair: WebGLRenderTarget[]) => pair.reverse();

    this.draw(renderer, passes.advect, flow[1], flow[0]); swap(flow);

    if (moved > 1e-5) {
      // Along the whole stretch since last frame, so a fast swipe leaves no gaps.
      u.uFrom.value.copy(this.cursor);
      u.uTo.value.set(x, y);
      const speed = Math.min(moved / (deltaMs / 1000), FluidField.MAX_SPEED);
      u.uStir.value.set((x - this.cursor.x) * this.aspect, y - this.cursor.y).multiplyScalar(speed / moved);
      this.draw(renderer, passes.stir, flow[1], flow[0]); swap(flow);
    }
    this.cursor.set(x, y);

    this.draw(renderer, passes.curl, scratch, flow[0]);
    this.draw(renderer, passes.swirl, flow[1], flow[0], scratch); swap(flow);

    this.draw(renderer, passes.divergence, scratch, flow[0]);
    for (let i = 0; i < FluidField.PRESSURE_STEPS; i++) {
      // Starts from last frame's pressure, so a few steps are enough.
      this.draw(renderer, passes.pressure, pressure[1], pressure[0], scratch); swap(pressure);
    }
    this.draw(renderer, passes.project, flow[1], flow[0], pressure[0]); swap(flow);

    u.uEase.value = damp(FluidField.EASE, deltaMs, 0.06);
    this.draw(renderer, passes.ease, offset[1], flow[0], offset[0]); swap(offset);

    renderer.setRenderTarget(null);
  }

  dispose() {
    for (const t of [...this.flow, ...this.pressure, ...this.offset, this.scratch]) t.dispose();
    for (const m of Object.values(this.passes)) m.dispose();
    this.quad.dispose();
  }
}
