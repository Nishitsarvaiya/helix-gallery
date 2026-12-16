import { Uniform, Vector2 } from 'three';
import type { WebGLRenderer } from 'three';
import FluidSolver from './FluidSolver';
import fluidShader from './shaders/fluid.frag?raw';
import { damp } from './utils/math';

/**
 * A small invisible fluid covering the screen, stirred by the cursor (FluidSolver.ts has
 * the method). It carries the beads.
 *
 * `texture` isn't the flow itself but a displacement that EASES toward it (EASE per
 * frame). Anything that reads it is carried off gently and drifts home as the flow dies.
 * Units: screen heights (displacement) and screen heights per second (flow).
 *
 * PERF: about 14 passes, but over a grid only ROWS cells tall (~170 x 96), in total
 * about 4% of the pixels of a single pass over a Retina screen. It sleeps once the water is still.
 */
export default class FluidField extends FluidSolver {
  static readonly ROWS = 96;
  static readonly PRESSURE_STEPS = 8;
  static readonly RADIUS = 0.07;     // of the stirring cursor, in screen heights
  static readonly FADE = 1.2;        // how fast currents die, per second
  static readonly CURL = 10;         // how strongly eddies are kept alive
  static readonly CARRY = 0.2;       // how far a current carries things, in seconds of flow
  static readonly EASE = 0.07;       // per 60fps frame, toward the current and back home
  static readonly MAX_SPEED = 2.5;
  static readonly SLEEP_MS = 6000;

  private offset = this.pair();
  private aspect = 1;
  private cursor: Vector2 | null = null;
  private idle = Infinity; // ms since the cursor last moved

  private uniforms = {
    uFrom: new Uniform(new Vector2()),
    uTo: new Uniform(new Vector2()),
    uStir: new Uniform(new Vector2()),
    uEase: new Uniform(0),
  };
  private stir = this.material('STIR', fluidShader, { RADIUS: FluidField.RADIUS.toFixed(5) }, this.uniforms);
  private ease = this.material('EASE', fluidShader, { CARRY: FluidField.CARRY.toFixed(5) }, this.uniforms);

  constructor() {
    super({ pressureSteps: FluidField.PRESSURE_STEPS, fade: FluidField.FADE, curl: FluidField.CURL, wraps: false });
  }

  get texture() { return this.offset[0].texture; }

  resize(width: number, height: number) {
    this.aspect = width / height;
    this.setGrid(Math.min(Math.round(FluidField.ROWS * this.aspect), 256), FluidField.ROWS, this.aspect);
  }

  /** Forget where the cursor was, so its next position doesn't count as a swipe. */
  release() { this.cursor = null; }

  /** `x`, `y`: cursor on screen, 0..1 from the bottom left. `deltaMs`: frame time. */
  step(renderer: WebGLRenderer, x: number, y: number, deltaMs: number) {
    if (deltaMs <= 0) return;
    const u = this.uniforms;
    this.cursor ??= new Vector2(x, y);
    const moved = Math.hypot((x - this.cursor.x) * this.aspect, y - this.cursor.y);
    this.idle = moved > 1e-5 ? 0 : this.idle + deltaMs;
    if (this.idle > FluidField.SLEEP_MS) return; // still water

    this.carry(renderer, Math.min(deltaMs, 33) / 1000);

    if (moved > 1e-5) {
      // Along the whole stretch since last frame, so a fast swipe leaves no gaps.
      u.uFrom.value.copy(this.cursor);
      u.uTo.value.set(x, y);
      const speed = Math.min(moved / (deltaMs / 1000), FluidField.MAX_SPEED);
      u.uStir.value.set((x - this.cursor.x) * this.aspect, y - this.cursor.y).multiplyScalar(speed / moved);
      this.draw(renderer, this.stir, this.flow[1], this.flow[0]);
      this.flow.reverse();
    }
    this.cursor.set(x, y);

    this.settle(renderer);

    u.uEase.value = damp(FluidField.EASE, deltaMs, 0.06);
    this.draw(renderer, this.ease, this.offset[1], this.flow[0], this.offset[0]);
    this.offset.reverse();

    renderer.setRenderTarget(null);
  }
}
