import EventEmitter from './EventEmitter'

/**
 * Viewport size + pixel ratio.
 *
 * PERF: pixel ratio is capped at 2. A 3x phone would otherwise render 2.25x the
 * fragments of a 2x one for a difference nobody can see on blurred, moving cards.
 *
 * Fix vs original: the original removed its resize listener with a *new* empty
 * arrow function, which never matches, so the listener leaked. Keeping a bound
 * reference makes `destroy()` actually work.
 */
export default class Sizes extends EventEmitter {
  width = window.innerWidth
  height = window.innerHeight
  pixelRatio = Math.min(window.devicePixelRatio, 2)

  constructor() {
    super()
    window.addEventListener('resize', this.onResize)
  }

  private onResize = () => {
    this.width = window.innerWidth
    this.height = window.innerHeight
    this.pixelRatio = Math.min(window.devicePixelRatio, 2)
    this.trigger('resize')
  }

  destroy() {
    window.removeEventListener('resize', this.onResize)
    this.clear()
  }
}
