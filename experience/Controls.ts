import { Vector2 } from 'three'
import EventEmitter from './utils/EventEmitter'
import { clamp } from './utils/math'
import type Experience from './Experience'

/**
 * Turns wheel / touch input into ONE number the scene reads every frame: `scrollOffset`.
 *
 * This is the heart of the "feel". It deliberately does NOT use Lenis or the
 * page scroll. The home page doesn't scroll at all; the wheel drives a
 * velocity model:
 *
 *   wheel event  -> adds to targetVelocity (clamped ±2)
 *   every frame  -> velocity eases toward targetVelocity (easing 0.1)
 *                -> scrollOffset += velocity
 *                -> targetVelocity *= 0.9         (friction)
 *                -> but never below MIN_SPEED     (the idle drift, if enabled)
 *
 * Idle drift ("autoplay") is OFF: MIN_SPEED = 0, so the spiral coasts to a stop
 * after you scroll. The original uses 0.002: the target then can't decay below
 * that and keeps the sign of your last scroll, so the spiral keeps turning slowly
 * in the direction you were going. Set it back to 0.002 to re-enable.
 *
 * `velocity` is also handed to the vertex shader to bend the cards while you scroll.
 */
export default class Controls extends EventEmitter {
  // Tunables copied from the original. Change one at a time and feel the difference.
  readonly EASING = 0.1
  readonly WHEEL_FACTOR = 0.00015
  readonly MAX_SPEED = 2
  readonly FRICTION = 0.9
  readonly MIN_SPEED = 0 // idle drift off (original: 0.002)
  readonly DRAG_THRESHOLD = 8

  velocity = 0 // "wheelDeltaY" in the original
  targetVelocity = 0
  scrollOffset = 0
  direction = 1
  // Raycasting runs every frame, not only on mousemove: the helix keeps coasting
  // after a scroll, so cards move under a still cursor. With ~21 quads a raycast costs almost nothing.
  normalizedMouse = new Vector2(0, 0)

  readonly isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0

  private paused = false
  private canvas: HTMLCanvasElement
  private touchStartX = 0
  private lastTouchX = 0
  private touchVelocityX = 0
  private dragging = false

  constructor(private experience: Experience) {
    super()
    this.canvas = experience.canvas
    // PERF: passive listeners wherever we never call preventDefault, so the
    // browser can scroll/compose without waiting on JS.
    this.canvas.addEventListener('wheel', this.onWheel, { passive: true })
    if (this.isTouch) {
      this.canvas.addEventListener('touchstart', this.onTouchStart, { passive: true })
      // Not passive: we preventDefault once a horizontal drag is detected.
      this.canvas.addEventListener('touchmove', this.onTouchMove, { passive: false })
      this.canvas.addEventListener('touchend', this.onTouchEnd)
    } else {
      this.canvas.addEventListener('click', this.onClick)
      window.addEventListener('mousemove', this.onMouseMove, { passive: true })
    }
  }

  private onWheel = (e: WheelEvent) => {
    if (this.paused) return
    this.targetVelocity = clamp(this.targetVelocity + e.deltaY * this.WHEEL_FACTOR, -this.MAX_SPEED, this.MAX_SPEED)
    this.direction = e.deltaY > 0 ? 1 : -1
  }

  private onMouseMove = (e: MouseEvent) => {
    if (this.paused) return
    // Normalized device coordinates (-1..1), which is what Raycaster.setFromCamera expects.
    this.normalizedMouse.set(
      (e.clientX / this.experience.sizes.width) * 2 - 1,
      -(e.clientY / this.experience.sizes.height) * 2 + 1,
    )
  }

  private onClick = (e: MouseEvent) => {
    if (!this.paused) this.trigger('click', [e])
  }

  // Touch: a horizontal swipe spins the helix, a tap (no drag) opens a project.
  private onTouchStart = (e: TouchEvent) => {
    if (this.paused) return
    const t = e.touches[0]
    if (!t) return
    this.touchStartX = this.lastTouchX = t.clientX
    this.touchVelocityX = 0
    this.dragging = false
  }

  private onTouchMove = (e: TouchEvent) => {
    if (this.paused) return
    const t = e.touches[0]
    if (!t) return
    if (!this.dragging && Math.abs(t.clientX - this.touchStartX) > this.DRAG_THRESHOLD) this.dragging = true
    if (this.dragging) {
      e.preventDefault()
      const dx = -(t.clientX - this.lastTouchX) * 0.5
      this.targetVelocity = clamp(this.targetVelocity - dx * 0.003, -this.MAX_SPEED, this.MAX_SPEED)
      this.direction = dx < 0 ? 1 : -1
      this.touchVelocityX = dx
    }
    this.lastTouchX = t.clientX
  }

  private onTouchEnd = (e: TouchEvent) => {
    if (this.paused) return
    if (this.dragging) {
      // Fling: carry the finger's last velocity into the model.
      this.targetVelocity = clamp(this.targetVelocity - this.touchVelocityX * 0.002, -this.MAX_SPEED, this.MAX_SPEED)
    } else {
      this.trigger('tap', [e])
    }
    this.dragging = false
    this.touchVelocityX = 0
  }

  pause() { this.paused = true }
  resume() { this.paused = false }

  update() {
    this.velocity += (this.targetVelocity - this.velocity) * this.EASING
    this.scrollOffset += this.velocity
    if (this.MIN_SPEED > 0 && Math.abs(this.targetVelocity) < this.MIN_SPEED) this.targetVelocity = this.direction * this.MIN_SPEED
    this.targetVelocity *= this.FRICTION
  }

  destroy() {
    this.canvas.removeEventListener('wheel', this.onWheel)
    this.canvas.removeEventListener('click', this.onClick)
    this.canvas.removeEventListener('touchstart', this.onTouchStart)
    this.canvas.removeEventListener('touchmove', this.onTouchMove)
    this.canvas.removeEventListener('touchend', this.onTouchEnd)
    window.removeEventListener('mousemove', this.onMouseMove)
    this.clear()
  }
}
