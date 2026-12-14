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
  /** Large image (1000x1600 AVIF) shown on the project page */
  thumbnail: string
  /** Mid-size DOM images (styleframes, about marquee). The hero AVIF is already light. */
  medium: string
  /** Tiny DOM images (inline about-text bubbles) */
  small: string
  /** 512px-wide JPG, WebGL texture (decoded off the main thread) */
  texture: string
  styleframes: string[]
  externalUrl?: string
}

const slugs = ['hush', 'linen', 'terrace', 'atrium', 'dusk', 'morning', 'ampersand']

const make = (slug: string, title: string, year: number, shortDescription: string): Project => {
  const i = slugs.indexOf(slug)
  // Placeholder styleframes: the next three photos in the set.
  const frames = [1, 2, 3].map((o) => slugs[(i + o) % slugs.length])
  return {
    slug,
    title,
    year,
    shortDescription,
    thumbnail: `/projects/${slug}.avif`, // 1000px wide, DOM
    medium: `/projects/${slug}.avif`,
    small: `/projects/${slug}-512.jpg`,
    texture: `/projects/${slug}-512.jpg`, // 512px wide, WebGL
    styleframes: frames.map((s) => `/projects/${s}.avif`),
  }
}

export const projects: Project[] = [
  make('hush', 'Hush', 2026, 'Low light, heavy curtains, one warm sofa. A room designed to lower your voice.'),
  make('linen', 'Linen', 2025, 'Pale fabrics and soft edges. A study in how little a space needs.'),
  make('terrace', 'Terrace', 2025, 'Folding wood, stone floor and green outside: an in-between room.'),
  make('atrium', 'Atrium', 2025, 'Two chairs facing the glass. Built around the view, not the furniture.'),
  make('dusk', 'Dusk', 2024, 'Blue hour indoors. One lamp doing all the work.'),
  make('morning', 'Morning', 2024, 'First light through the blinds, drawn across an unmade bed.'),
  make('ampersand', 'Ampersand', 2023, 'One chair, one print, one cat who decided this was their room.'),
]

export const socialLinks = [
  { label: 'Instagram', url: 'https://instagram.com' },
  { label: 'Behance', url: 'https://behance.net' },
  { label: 'LinkedIn', url: 'https://linkedin.com' },
]

export const email = 'hello@example.com'