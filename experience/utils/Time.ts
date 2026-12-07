import EventEmitter from './EventEmitter'

/**
 * The one and only render loop.
 *
 * PERF decisions worth copying:
 * - A single requestAnimationFrame drives everything in the scene. Every object
 *   reads `delta` from here instead of running its own loop.
 * - `delta` is clamped to 50ms. When a tab comes back from the background, rAF
 *   reports a huge delta; without the clamp every lerp would jump to its target
 *   in one frame and the spiral would "teleport".
 * - `pause()` really cancels the rAF. When you leave the home page the canvas is
 *   hidden *and* stops costing anything: no GPU work, no JS per frame.
 */
export default class Time extends EventEmitter {
  start = performance.now()
  current = this.start
  elapsed = 0
  delta = 16

  private lastTime = this.start
  private rafId: number | null = null
  private running = false

  constructor() {
    super()
    this.resume()
  }

  private loop = () => {
    if (!this.running) return
    const now = performance.now()
    this.delta = Math.min(now - this.lastTime, 50)
    this.lastTime = now
    this.current = now
    this.elapsed += this.delta
    this.trigger('tick')
    this.rafId = requestAnimationFrame(this.loop)
  }

  pause() {
    if (!this.running) return
    this.running = false
    if (this.rafId !== null) cancelAnimationFrame(this.rafId)
    this.rafId = null
  }

  resume() {
    if (this.running) return
    this.running = true
    // Reset lastTime so the first frame after a pause doesn't see a giant delta.
    this.lastTime = performance.now()
    this.loop()
  }

  destroy() {
    this.pause()
    this.clear()
  }
}
