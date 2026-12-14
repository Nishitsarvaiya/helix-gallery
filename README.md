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
  CursorPlane.ts       list-view cursor image (bends, wipes between projects)
  shaders/             plane, cursor, edgeFade, fullscreen
  utils/               EventEmitter, Sizes, Time, math
stores/                experience (progress + gate), ui (mode, content, audio, menu)
plugins/               lenis.client (Lenis × GSAP ticker), audio.client (Howler)
components/            ExperienceCanvas, SiteChrome, ViewSwitch, SiteMenu, SoundButton
  home/                Loader (disabled), ProjectList, ProjectHover
  project/             Card, Infos, Styleframes, Next, NextProgress
  about/               ScrollText, Marquee, Links
pages/                 index, about, projects/[slug]
utils/transitions.ts   page transitions + Lenis hooks
data/projects.ts       placeholder content
```

Placeholder images and sounds are generated (gradients and synth blips). Swap in
your own under `public/`.
