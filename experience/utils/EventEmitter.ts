/**
 * Minimal pub/sub, same idea as the one in the original (which is the Three.js Journey emitter).
 *
 * Why a hand-rolled emitter instead of Vue reactivity?
 * The Three layer runs ~60–120 times a second. Keeping it framework-free means
 * nothing inside the render loop touches Vue's reactivity system (no proxies, no
 * dependency tracking, no re-renders). Vue only hears about the few events it
 * cares about (`hoverProject`, `ready`, `fileLoaded`) through this bridge.
 *
 * Simplified from the original: no namespaces (`foo.bar`), which the app never used.
 */
type Callback = (...args: any[]) => void

export default class EventEmitter {
  private callbacks = new Map<string, Set<Callback>>()

  on(name: string, cb: Callback) {
    if (!this.callbacks.has(name)) this.callbacks.set(name, new Set())
    this.callbacks.get(name)!.add(cb)
    return this
  }

  /** Remove one callback, or every callback for `name` if none is given. */
  off(name: string, cb?: Callback) {
    if (!cb) this.callbacks.delete(name)
    else this.callbacks.get(name)?.delete(cb)
    return this
  }

  trigger(name: string, args: unknown[] = []) {
    this.callbacks.get(name)?.forEach((cb) => cb(...args))
  }

  clear() {
    this.callbacks.clear()
  }
}
