export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * Frame-rate independent lerp factor.
 *
 * A plain `lerp(a, b, 0.1)` per frame converges twice as fast at 120Hz as at 60Hz.
 * The original fixes that with `1 - Math.pow(1 - k, delta * c)`: "how much of the
 * gap to close this frame, given how much time actually passed". At 60fps
 * (delta ≈ 16.7) with c = 0.06 you get exactly k, and other refresh rates scale.
 *
 * Their constants (0.2 for hover, 0.15 for hide) are kept in ProjectPlane so the feel
 * matches. This helper just names the idea.
 */
export const damp = (k: number, deltaMs: number, c: number) => 1 - Math.pow(1 - k, deltaMs * c)
