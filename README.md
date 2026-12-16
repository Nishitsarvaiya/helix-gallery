# Helix Study

A Nuxt 3 + plain Three.js study rebuild of a WebGL "helix" portfolio:
a persistent canvas, custom scroll physics, shader-driven cards, a spiral/list
switch, and Lenis + GSAP page choreography. Placeholder content.

Read **ARCHITECTURE.md** first.

```bash
npm install --legacy-peer-deps   # see note below
npm run dev                      # http://localhost:3000
npm run typecheck                # vue-tsc over .ts and .vue files
npm run generate                 # static build in .output/public
npx serve .output/public
```

`--legacy-peer-deps`: npm 10.9 currently crashes resolving Nuxt's optional
peer set (`Cannot read properties of null (reading 'edgesOut')`). pnpm or bun
install without it.

## Map

```
experience/            plain TS + Three, no Vue
  Experience.ts        root + lifecycle
  Controls.ts          wheel/touch physics
  World.ts             planes, raycast hover, show/hide stagger
  ProjectPlane.ts      helix placement + uniforms
  ParticleColumn.ts    swirling column of beads in the centre, driven by the scroll
  FluidSolver.ts       the 2D fluid both simulations below are built on
  FluidField.ts        invisible fluid the cursor stirs; carries the beads
  FogField.ts          the fog's physics, stirred by the cards
  CardGrains.ts        the cards' pixels, swept off by the clouds' currents
  Fog.ts               draws the clouds (or fog) around the spiral
  LightRays.ts         sun- or moonlit haze, shaded by the cards and clouds
  noiseVolume.ts       3D noise for the clouds
  CursorPlane.ts       list-view cursor image (bends, wipes between projects)
  shaders/             plane, grains, grainsSim, cursor, particles, fluid, fogSim, fog, clouds, noise3d, lightRays, sunlight, sky, edgeFade, fullscreen
  utils/               EventEmitter, Sizes, Time, math
stores/                experience (progress + gate), ui (mode, content, audio, theme)
plugins/               lenis.client (Lenis × GSAP ticker), audio.client (Howler)
components/            ExperienceCanvas, CartoonCursor, SiteChrome, ViewSwitch, ThemeButton, SoundButton, InfoButton
  home/                Loader, ProjectList, SpiralTitle
  project/             Card, Infos, Styleframes, Next, NextProgress
  about/               ScrollText, Marquee, Links
pages/                 index, about, projects/[slug]
utils/transitions.ts   page transitions + Lenis hooks
data/projects.ts       placeholder content
scripts/               optimise-images.sh: photos -> public/projects; optimise-skies.py, optimise-backdrop.sh: skies -> public/sky
```

Project images are under `public/projects`: three AVIFs per photo, cropped to the cards'
1.7:1 (up to 1600px for the project page, 800px for the cards and mid-size images, 176px
for the tiny ones). To change them, edit the list in `scripts/optimise-images.sh`, run it on
a folder of photos (needs ffmpeg), and update `data/projects.ts`. UI sounds come from [button-sounds](https://buttons.joshwcomeau.com)
by Josh W. Comeau (MIT): recorded switches, knobs and toggles, several takes per
sound. They're grouped into four kits (keyboard, controller, desk, synth) in
`KITS` in `plugins/audio.client.ts`; each fresh load picks one at random, never
the previous one (kept in localStorage `helix-sound-kit`), and only that kit's
files download. The scroll gear is `hi75-knob` in every kit. Files are
self-hosted in `public/sounds/button-sounds/` (with the license). To use another
sound, copy its MP3 from `node_modules/button-sounds/assets/` into that folder,
add it to a kit, and add its peak level to `PEAK_DB`
(`ffmpeg -i file.mp3 -af volumedetect -f null -`, the `max_volume` line) so it
plays as loud as the rest. All sounds: the playground link above.

Swap in your own files under `public/`.
