import { Uniform, Vector2 } from 'three';
import type { WebGLRenderer } from 'three';
import FluidSolver from './FluidSolver';
import ProjectPlane from './ProjectPlane';
import simShader from './shaders/fogSim.frag?raw';

/**
 * The fog's physics: a fluid wrapped around the spiral, like a label on a tin.
 *
 * Across = angle around the axis (its ends are joined), up = world height. The cards live
 * on that same cylinder, so here each one is just a rectangle sliding over the label. It
 * drags the fluid along and clears the smoke in its way; the solver makes the rest flow
 * around it, curl off its edges and drift on afterwards. Front and back of the spiral are
 * different places on the label, so a card only ever stirs the fog next to it.
 *
 * PERF: 15 passes on a 176 x 96 grid plus one at twice that for the smoke: about 4% of
 * the pixels of one pass over a Retina screen.
 */
export default class FogField extends FluidSolver {
  static readonly HEIGHT = 9;          // world units, taller than the view at the back
  static readonly ROWS = 96;
  static readonly COLUMNS = 176;       // keeps cells square: 2π * RADIUS / HEIGHT * ROWS
  static readonly PRESSURE_STEPS = 10;
  static readonly FADE = 0.7;          // how fast currents die, per second
  static readonly CURL = 12;           // how strongly eddies are kept alive
  static readonly MAX_SPEED = 6;       // world units per second the cards can drag it at
  static readonly REFILL = 0.35;       // how fast fog closes a gap, per second
  static readonly CLEAR = 2.5;         // how fast a card clears the fog it's in, per second
  static readonly DRIFT = 0.06;        // how fast new fog changes shape on its own

  private smoke = this.pair();
  private lastOffset: number | null = null;
  private uniforms = {
    uScroll: new Uniform(0),            // in cards; only the fraction matters, all cards are alike
    uCardFlow: new Uniform(new Vector2()),
    uCardSize: new Uniform(0),          // 1 = full cards, 0 = collapsed
    uTime: new Uniform(0),
  };
  private defines = {
    FIELD_HEIGHT: FogField.HEIGHT.toFixed(5),
    RADIUS: ProjectPlane.RADIUS.toFixed(5),
    ANGLE_GAP: ProjectPlane.ANGLE_GAP.toFixed(5),
    VERTICAL_GAP: ProjectPlane.VERTICAL_GAP.toFixed(5),
    REFILL: FogField.REFILL.toFixed(5),
    CLEAR: FogField.CLEAR.toFixed(5),
  };
  private cardsPass = this.material('CARDS', simShader, this.defines, this.uniforms);
  private smokePass = this.material('SMOKE', simShader, this.defines, this.uniforms);

  constructor() {
    super({ pressureSteps: FogField.PRESSURE_STEPS, fade: FogField.FADE, curl: FogField.CURL, wraps: true });
    this.setGrid(FogField.COLUMNS, FogField.ROWS, (2 * Math.PI * ProjectPlane.RADIUS) / FogField.HEIGHT);
    // The flow is smooth, but the smoke needs finer detail.
    for (const t of this.smoke) t.setSize(FogField.COLUMNS * 2, FogField.ROWS * 2);
  }

  /** Over (angle / 2π, height): x = smoke density 0..1, yz = how far it's been pushed, world units, w = card here. */
  get texture() { return this.smoke[0].texture; }

  /** Same layout: the flow itself, in field heights per second, and the cards' own velocity in it. */
  get flowTexture() { return this.flow[0].texture; }
  get cardFlow() { return this.uniforms.uCardFlow.value; }

  /** Forget where the cards were, so their next position doesn't count as movement. */
  release() {
    this.lastOffset = null;
    this.uniforms.uCardFlow.value.set(0, 0);
  }

  /** `seconds`: frame time. `drift`: seconds on the fog's own clock. */
  step(renderer: WebGLRenderer, scrollOffset: number, shown: number, seconds: number, drift: number) {
    if (seconds <= 0) return;
    const u = this.uniforms;
    const cardsPerSecond = (scrollOffset - (this.lastOffset ?? scrollOffset)) / seconds;
    this.lastOffset = scrollOffset;

    // The cards' screw motion: turn + climb. Levels off, so a fling doesn't smear the
    // fog into a blank ring.
    u.uCardFlow.value.set(-ProjectPlane.ANGLE_GAP * ProjectPlane.RADIUS, -ProjectPlane.VERTICAL_GAP).multiplyScalar(cardsPerSecond);
    const speed = u.uCardFlow.value.length();
    if (speed > 0) {
      const max = FogField.MAX_SPEED;
      u.uCardFlow.value.multiplyScalar((max * Math.tanh(speed / max)) / speed / FogField.HEIGHT);
    }
    u.uScroll.value = scrollOffset - Math.floor(scrollOffset);
    u.uCardSize.value = shown;
    u.uTime.value = drift * FogField.DRIFT;

    this.carry(renderer, Math.min(seconds, 0.033));
    this.draw(renderer, this.cardsPass, this.flow[1], this.flow[0]);
    this.flow.reverse();
    this.settle(renderer);
    this.draw(renderer, this.smokePass, this.smoke[1], this.flow[0], this.smoke[0]);
    this.smoke.reverse();
    renderer.setRenderTarget(null);
  }
}
