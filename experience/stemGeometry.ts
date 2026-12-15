import { BufferGeometry, Float32BufferAttribute, InstancedBufferGeometry, Vector3 } from 'three'
import ProjectPlane from './ProjectPlane'

/**
 * Geometry for the glass double helix and its particles (Stem.ts).
 *
 * createHelix() returns ONE JOINT: a piece of both strands as tall as the gap between
 * two cards, and its rungs. It's built in the card's own frame:
 * +x points from the axis to the card, +y is up and y = 0 is the card's centre.
 * stem.vert turns and lifts a copy into place for every card. Going up one joint also
 * turns by ANGLE_GAP, and so do the strands, so each joint meets the next exactly.
 */
const GAP = ProjectPlane.VERTICAL_GAP
const TURN = ProjectPlane.ANGLE_GAP
const HELIX_RADIUS = 0.24   // axis to strand (a card is 1 tall)
const STRAND = 0.045        // strand thickness (radius)
const RUNG = 0.013          // rungs, at their thinnest; they flare where they join


/** Seeded random (mulberry32), so the particles are the same on every load. */
function createRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function createHelix() {
  const position: number[] = []
  const normal: number[] = []
  const index: number[] = []

  const tube = (rings: { p: Vector3; radius: number }[], sides: number) => {
    const last = rings.length - 1
    const first = position.length / 3
    rings.forEach(({ p, radius }, i) => {
      const t = rings[Math.min(i + 1, last)]!.p.clone().sub(rings[Math.max(i - 1, 0)]!.p).normalize()
      // Reference = sideways (z): no strand or rung runs mainly that way, so
      // the frame never flips and the tube can't pinch.
      const u = new Vector3(0, 0, 1).addScaledVector(t, -t.z).normalize()
      const w = new Vector3().crossVectors(u, t)
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2
        const n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a))
        const q = p.clone().addScaledVector(n, radius)
        position.push(q.x, q.y, q.z)
        normal.push(n.x, n.y, n.z)
      }
    })
    for (let i = 0; i < last; i++) {
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides
        const a = first + i * sides
        index.push(a + j, a + k, a + sides + j, a + k, a + sides + k, a + sides + j)
      }
    }
  }

  /** Point on a strand: h = height in joints, half = 0 or 1 (opposite sides). */
  const on = (h: number, half: number) => {
    const a = h * TURN + half * Math.PI
    return new Vector3(Math.cos(a) * HELIX_RADIUS, h * GAP, Math.sin(a) * HELIX_RADIUS)
  }

  // The two strands.
  for (const half of [0, 1]) {
    tube(Array.from({ length: 9 }, (_, i) => ({ p: on(i / 8, half), radius: STRAND })), 14)
  }

  // Rungs, flaring into the strands at both ends.
  for (const h of [0, 0.5]) {
    const [a, b] = [on(h, 0), on(h, 1)]
    const rings = Array.from({ length: 11 }, (_, i) => {
      const t = i / 10
      return { p: a.clone().lerp(b, t), radius: RUNG + 0.02 * Math.abs(t * 2 - 1) ** 6 }
    })
    tube(rings, 8)
  }

  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  g.setIndex(index)
  return g
}

/**
 * Motes orbiting the helix. `position` isn't a position, it's an orbit:
 * (start angle, start height 0..1, radius). stemParticles.vert moves them.
 */
export function createParticles(count: number) {
  const random = createRandom(7)
  const orbit: number[] = []
  const motion: number[] = []
  for (let i = 0; i < count; i++) {
    orbit.push(
      random() * Math.PI * 2,
      random(),
      HELIX_RADIUS + 0.08 + 0.75 * random() * random(), // most stay close in
    )
    motion.push(
      (0.15 + 0.4 * random()) * (random() > 0.2 ? 1 : -1), // turn speed, rad/s; a few go against the flow
      0.05 + 0.14 * random(),                             // climb, world units/s
      0.006 + 0.014 * random() ** 3,                      // size (radius); mostly small, a few bigger
      random(),                                           // colour + twinkle offset
    )
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(orbit, 3))
  g.setAttribute('aMotion', new Float32BufferAttribute(motion, 4))
  return g
}
