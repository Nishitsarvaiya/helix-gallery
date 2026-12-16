/**
 * Placeholder content. In the original this comes from Sanity at build time and
 * is serialized into the prerendered page's payload (`window.__NUXT__` /
 * `_payload.json`), so the client never fetches the CMS.
 * Here it's a local module, which ends up in the same place: the content store.
 */
export type Project = {
  slug: string
  title: string
  year: number
  shortDescription: string
  /** Hero image, 1120-1600px wide AVIF. All images are 1.7:1 (scripts/optimise-images.sh). */
  thumbnail: string
  /** 800x470 AVIF for mid-size DOM images (styleframes, about marquee) */
  medium: string
  /** 176x104 AVIF for tiny DOM images (inline about-text bubbles) */
  small: string
  /** WebGL texture, decoded off the main thread. Same file as `medium`: one download for both. */
  texture: string
  /** For the hero: lets small screens take `medium`, which is usually already in the cache. */
  srcset: string
  styleframes: string[]
  externalUrl?: string
}

type Entry = [slug: string, title: string, year: number, heroWidth: number, shortDescription: string]

// heroWidth: how wide <slug>.avif is. Order = order on the spiral: neighbours differ in colour.
const entries: Entry[] = [
  ['lean', 'Lean', 2026, 1600, 'Red on grey, knee out. One corner, taken properly.'],
  ['bend', 'Bend', 2026, 1530, 'A mountain road, pine forest on both sides, and one headlight.'],
  ['dust', 'Dust', 2025, 1120, 'Last light, loose ground. Most of the picture is in the air.'],
  ['cockpit', 'Cockpit', 2025, 1600, 'What the rider sees: two mirrors, a tank and the road coming up fast.'],
  ['apex', 'Apex', 2025, 1600, 'Number 313, as close to the kerb as it gets.'],
  ['ash', 'Ash', 2025, 1124, 'Two up across black sand, hills lost in the fog.'],
  ['roadside', 'Roadside', 2024, 1600, 'Parked in the dirt after the climb, still ticking as it cools.'],
  ['convoy', 'Convoy', 2024, 1332, 'Three bikes, one canyon, nobody in a hurry.'],
  ['idle', 'Idle', 2024, 1600, 'A long fork, a low sun and a red light in the city.'],
  ['blur', 'Blur', 2023, 1600, 'The bike holds still. Everything else moves.'],
  ['queue', 'Queue', 2023, 1332, 'Saturday morning in town, helmets on, waiting to go.'],
]

const hero = (slug: string) => `/projects/${slug}.avif`
const medium = (slug: string) => `/projects/${slug}-800.avif`

export const projects: Project[] = entries.map(([slug, title, year, heroWidth, shortDescription], i) => ({
  slug,
  title,
  year,
  shortDescription,
  thumbnail: hero(slug),
  medium: medium(slug),
  small: `/projects/${slug}-176.avif`,
  texture: medium(slug),
  srcset: `${medium(slug)} 800w, ${hero(slug)} ${heroWidth}w`,
  // Placeholder styleframes: the next three photos in the set.
  styleframes: [1, 2, 3].map((o) => medium(entries[(i + o) % entries.length]![0])),
}))

export const socialLinks = [
  { label: 'Instagram', url: 'https://instagram.com' },
  { label: 'Behance', url: 'https://behance.net' },
  { label: 'LinkedIn', url: 'https://linkedin.com' },
]

export const email = 'hello@example.com'