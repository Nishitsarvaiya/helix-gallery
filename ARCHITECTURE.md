# Architecture & performance notes

A clean-room study of a Nuxt + Three.js portfolio (an Awwwards SOTD). Every file
here was written from scratch after reading the original's production bundle.
Mechanics and constants match; content, type, colour and layout are placeholders.

## 1. The shape of the app

```
app.vue
├── <ExperienceCanvas>   ← ONE WebGL canvas, outside <NuxtPage>, never unmounted
├── <SiteChrome>         ← fixed UI: wordmark; sound, theme + info (About) buttons top right; spiral/list switch bottom right
├── <CartoonCursor>      ← cartoon hand in place of the native cursor (mouse only)
└── <NuxtPage>           ← DOM pages, cross-fade with page transitions
     ├── /               Loader (sound gate) + ProjectList + bottom-left SpiralTitle
     ├── /projects/:slug Card (hero, infos, styleframes) + Next (sticky, wheel gesture)
     └── /about          scroll-scrubbed text, CSS marquee, links
```

Two worlds, one bridge:

| Layer | Runs | Talks through |
|---|---|---|
| `experience/` (plain TS + Three) | every frame | `Logics` emitter: `hoverProject`, `centerProject`, `openProject` |
| Vue components + Pinia | on events | `useExperienceStore().experience.world.reveal()/hide()`, `.cursor.show()/hide()` |

The scene never imports Vue, the router or a store. Components never touch a mesh;
they only call the few methods above.
(The original calls `useNuxtApp()` from inside `World`. This study moved that to
`ExperienceCanvas.vue` so the scene stays portable.)

## 2. `experience/`: the Three.js Journey pattern

```
Experience (singleton)
├── Sizes          viewport, DPR capped at 2
├── Time           the only requestAnimationFrame; delta clamped to 50ms
├── Controls       wheel/touch → velocity → scrollOffset (custom physics, NOT Lenis)
├── Logics         event bridge to Vue
├── Camera         static at z=8; FOV 35° → 45° under 900px
├── Renderer       transparent (premultiplied), no stencil, no shadows, no tone mapping
├── GridBackdrop   cylinder grid behind the helix, turns and bends with it
├── PostProcessing EffectComposer: RenderPass + one edge-fade ShaderPass
├── Resources      loads 512px textures off-thread, pre-uploads, emits progress
├── World          built on 'ready'
│   ├── ProjectPlane × (projects repeated to ≥ 18 slots)
│   └── ParticleColumn  20,000 beads swirling on the helix axis, driven by the scroll; 1 draw call
└── CursorPlane    built on 'ready'; lives in a second `overlay` scene
```

Each frame: `controls.update()` → `world.update()` → `cursor.update()` →
`postprocessing.render()` (main scene + edge fade) → `renderer.renderOverlay()`
(the overlay scene drawn straight onto the canvas, on top, with `autoClear` off).

### The helix (ProjectPlane.update)

```ts
slot  = ((index - scrollOffset) % count + count) % count   // infinite wrap
k     = slot - floor(count / 2)                            // middle slot (side-on at the right, see below)
angle = k * 0.85
y     = k * 0.46 - 0.8 - hiddenProgress * (isHidden ? 1.5 : -1.5)
r     = 2 * (1 - hiddenProgress / 2)
position = (cos(angle) * r, y, sin(angle) * r);  rotation.y = -angle + π/2
scale    = (1.7, 1) * depth,  depth = 1 → 0.7 (smoothstep) as |y| goes 0 → 2.5
```

`depth` shrinks cards toward the top and bottom of the screen (`EDGE_SCALE`,
`EDGE_RANGE`), so the card at the vertical centre reads as closest.

The card the UI calls "centred" (bottom-left title) is NOT the `k = 0` slot, which
sits side-on at the right. `World.updateCentered()` picks the camera-facing card
whose centre projects closest to the middle of the screen.

Why the project list is **repeated**: 0.85 rad per card means ~7.4 cards per turn.
With only 7 projects the wrap point (a card jumping from bottom to top) would be on
screen. `World` repeats the list until there are at least 18 slots
(`MIN_SLOTS`; 7 projects → 3 copies = 21 cards), so the wrap happens beyond the
faded edges.

### Scroll physics (Controls)

```
wheel:       target += deltaY * 0.00015   (clamped ±2)
each frame:  velocity += (target - velocity) * 0.1
             scrollOffset += velocity
             if |target| < MIN_SPEED: target = direction * MIN_SPEED   ← idle drift (OFF: MIN_SPEED = 0; original 0.002)
             target *= 0.9                                       ← friction
```

`velocity` also feeds `uScrollSpeed` in the vertex shader, so cards bend in
proportion to how fast you scroll.

**Gear sound.** `World.updateGear()` treats `scrollOffset` as a ratchet wheel with 3
teeth per card and emits `gearTick` each time a tooth passes (at most one per 35ms).
`ExperienceCanvas.vue` plays the `gear` sound (a recorded knob detent from
`button-sounds`, fixed pitch), a little louder at speed.
So the click rate follows the scroll speed with no audio maths at all, and slows
down naturally as the spiral coasts to a stop.

### Shaders

`plane.vert`
1. `z = sin(uv.x·π)·0.2`: each card bows like a curved screen (needs the 8×8 segments).
2. `view.x += worldY²·0.1`: bends the whole column, in view space. *Currently commented
   out* in `plane.vert`; uncomment to try it.
3. `view.x += sin(uv.y·π)·speed·2`: cards drag sideways while scrolling.

`plane.frag`
- object-fit: cover in UV space (any image aspect on one geometry)
- `gl_FrontFacing` false → 9-tap blur (cheap frosted backs, no extra render target)
- **squircle SDF mask** for reveal/hide: the card opens from its centre without
  scaling the mesh. Corners are superellipse arcs (`|x|^4 + |y|^4 = r^4`,
  `CORNER_RADIUS` 0.12, `SQUIRCLE_N` 4), smoother than circular corners; n = 2 gives
  ordinary rounded corners back.

**Breaking up** (`World.updateGrain()`, `plane.vert` / `plane.frag`): while scrolling,
cards fall apart into the clouds' grain and settle back in about half a second. Same
pixel grid and dither as `clouds.frag`, so card and cloud flicker as one. Each grain
shows one colour, trails behind the movement by a random amount and may drop out, edges
first. The vertex shader widens the quad to make room for shed grain. Skipped at rest
and under `prefers-reduced-motion`.

**Swept off** (`CardGrains.ts`, `grainsSim.frag`, `grains.vert`): each card is also a grid
of 160 x 94 grains. A texture holds how far each is from its place; every frame the
headwind and the clouds' currents push it and a pull brings it home. Grains that are away
are drawn as points in their spot's colour, and `plane.frag` discards the pixels they
left, so pixels move instead of being copied. `grainsSim.frag` repeats the card layout of
`ProjectPlane.update()`, `grains.vert` the bends of `plane.vert`. Asleep once all are home.

`edgeFade.frag`: top/bottom 30% faded to TRANSPARENT (rgb and alpha both scaled,
since the target is premultiplied), so cards dissolve into the page and grid.

**Background grid** (`GridBackdrop.ts`, `grid.vert` / `grid.frag`): the far half of
an open cylinder (radius 5.5, BackSide) around the helix axis, a concave backdrop.
Vertical lines turn the same way as the spiral but at only `FOLLOW` (10%) of its
speed, a barely-there parallax drift; the other line family is helical at the
spiral's own pitch (`VERTICAL_GAP / ANGLE_GAP`), so it runs parallel to the card path. Cell counts
are rounded to whole numbers per turn, so it wraps seamlessly. The vertex shader repeats
`plane.vert`'s y² column curve (plus a `FOLLOW`-scaled scroll drag), so grid and
cards bend together. 8% of `--fg`, screen-space elliptical vignette, AA from `fwidth`; dims to
40% in list view. One draw call, drawn first, no depth writes.

`cursor.vert` / `cursor.frag` (the list-view cursor card, below)
- `sin(uv·π)` bend from how far the card lags the cursor, so the middle trails the motion.
- A base image plus up to 8 wipe layers, each with its own progress and direction
  (new image rises from below when moving down the list, drops from above when moving
  up), each settling from a 15% zoom. The layers are unrolled with a macro, because
  GLSL ES 3.00 only lets sampler arrays be indexed with constants.
- Same squircle SDF reveal as `plane.frag` (keep the two `#define`s in sync).

### Cursor card (CursorPlane)

In list view, hovering a title shows that project's image following the cursor.
It's a WebGL plane rather than a DOM `<img>` so it can bend. `ProjectList.vue` calls
`experience.cursor.show(project, index)` / `hide()`; everything else is per-frame:
position lerps toward the mouse (`FOLLOW = 0.1`), lag becomes bend (capped at
`MAX_BEND`). Wipes run in parallel: each hover starts a new layer on top straight
away, and every layer plays to the end on its own. When one reaches ~98% it covers
the card, so it becomes the base and the layers under it are dropped. Only a sweep
fast enough to need a 9th layer finishes the oldest early. It lives in the
`overlay` scene, drawn after post-processing, so the edge fade never dims it and it
gets the canvas's MSAA.

### Show / hide

`World.hide()/reveal()` set targets on each plane, staggered by `(i % 4) * 30|50ms`.
All motion in the scene is target + damped lerp, never GSAP. Interrupting is free.

### Bead column (`ParticleColumn.ts`)

Thousands of pearly beads swirl in the centre, in place of an axis. Scrolling carries
them in the cards' screw motion, so the whole column reads as climbing or sinking.

- **Stateless beads:** a position is a formula of its start, the time and the scroll
  offset, all in `particles.vert`. Only the cursor's fluid is simulated.
- **Swirl:** three steps through a divergence-free flow (six sines), big bends to small
  curls. The flow pattern climbs with the scroll as well, so whole wisps rise or sink.
- **Scroll response:** some beads follow the cards closely and others lag, scroll speed
  stirs the column up (fast) and it settles (slowly), and beads stretch into streaks.
- **Roughness** (`ROUGH`): beads sit off their ideal spot, a density field tears gaps
  and leaves clumps, and everything rattles while scrolling.
- **Streams:** `ORBITERS` of the beads ride three outer ribbons at the cards' own pitch;
  the column itself winds around its axis while scrolling, and a few stragglers lag.
- **Cursor** (`FluidField.ts`, `fluid.frag`): the mouse stirs a small "stable fluids"
  simulation (~170 x 96 cells, sleeps when still). Its currents feed a displacement field
  that eases toward the flow at 7% per frame; each bead reads it at its home position on
  screen, so beads are carried off, swirl, and drift back. Mouse only.
- **Look:** each point is shaded as a ball (`particles.frag`) with a procedural pearly
  sheen that rocks gently (`pearl()`, blended as soft light), and a few glint white.
  Volume comes from shading the column as one shape, not from shadow maps.
- **Colour:** a ramp per theme (`COLORS_*`): the site's greys, with cluster hearts in
  `--accent`. The
  cluster pattern is fixed to the column, so blooms travel with the scroll.
- `particles.vert` repeats `plane.vert`'s column curve: **change it in both files**.

### Clouds and fog (`Fog.ts`, `FogField.ts`, `FluidSolver.ts`)

A shell of clouds (`Fog.STYLE`; `'fog'` is a cheaper plain haze) around the spiral that the cards plough through.

- **Physics** (`FogField.ts`, `fogSim.frag`): a 2D fluid wrapped around the cards'
  cylinder (across = angle, joined at the ends; up = height). Every card is a rectangle
  sliding over it: it drags the fluid along, blocks currents, and clears the smoke it's
  in. Smoke is carried by the flow and slowly billows back. Front and back of the spiral
  are different places on the sheet, so a card only stirs the fog next to it.
- **Shared solver:** `FluidSolver.ts` + `fluid.frag`, also used by the cursor's
  `FluidField`.
- **Clouds** (`clouds.frag`): the smoke says where there's cloud, a 64³ tiling noise
  (`noiseVolume.ts`, made on the GPU at start) carves billows into it, and 4 steps toward
  the sun light each point. The simulation also stores how far each bit has been pushed,
  so the billows travel with the cloud. Light can't be baked ahead, since the shape
  changes every frame. Jittered rays are smoothed by blending with the last frame.
- **Layers:** rays march through the shell into a 540-row image (fog: 360). It's kept
  as four layers (outside/inside the cards' radius, near/far side), because solid things
  only sit between those. `edgeFade.frag` uses the scene's depth to put each layer in
  front of or behind every full-size pixel, so card edges stay sharp.
- `fogSim.frag` repeats the card layout of `ProjectPlane.update()`, and `clouds.frag`,
  `fog.frag` and `edgeFade.frag` undo `plane.vert`'s column curve: **change them together**.

### Theme (light / dark)

Tokens in `main.css` are inverted under `:root[data-theme='dark']`. An inline script
in `nuxt.config.ts` sets `data-theme` before first paint (saved choice in
localStorage, else `prefers-color-scheme`), so there's no flash. `ThemeButton.vue`
toggles it through `useThemeStore`, and `ExperienceCanvas.vue` then calls
`experience.setColors()` with the new `--fg` (the bead column only reads light/dark from it). The canvas is
transparent, so the background is plain CSS and switches with the page; the grid
takes `--fg` as its line colour, and the fog has a pair of greys per theme. The card photos don't change.

The switch itself is a View Transition revealed as a **feathered circle** from the
button (1.4 s, sine-like in-out): `::view-transition-new(root)` gets a radial-gradient
mask, solid to 75% of its radius and fading to the rim, and JS grows its `mask-size`
(and `mask-position`, to keep it centred). A clip-path circle can't do the soft edge.
A quick second click skips the first transition; a switch id stops the first one's
cleanup from removing the mask class the second one needs.

**Buttons** use the `.u-squircle` utility (`main.css`): `border-radius: 9999px` plus
`corner-shape: squircle`. Browsers with `corner-shape` draw superellipse corners; the
rest fall back to a plain fully-rounded button from the same rule.

**Cursor** (`CartoonCursor.vue`): two inline SVG hands, pointing by default and
thumbs-up over anything clickable; the finger/thumb tip is the click point. It follows
`pointermove` with no easing; only the tilt, the swap and the press squash animate, all
pivoting on that tip. `html.has-cursor` hides the native
cursor. Links and buttons are matched with `closest()`; other clickable elements need
`data-clickable`. On the canvas it reads the inline cursor `World.ts` sets for a
hovered card. A `view-transition-name` keeps it moving during the theme reveal.

## 3. Why it's fast (this is the list worth keeping)

**WebGL**
1. **One persistent canvas.** Context, shader programs and textures are created once.
   Navigating never recompiles or re-uploads anything.
2. **Pause, don't hide.** Off the home page the loop is *cancelled* (`Time.pause()`)
   500ms after leaving, which is just enough for the hide animation. Zero GPU/JS cost
   while reading a project.
3. **Tiny scene.** 21 cards + 1 cursor card + 1 bead column + 1 grid, one shared `PlaneGeometry` for the cards,
   one shader program for them (21 materials with identical source share the compiled
   program), no lights, no shadows, no tone mapping, no stencil.
4. **Small textures, decoded off-thread.** 512px JPGs for the GPU, decoded with
   `ImageBitmapLoader` (not on the main thread) and uploaded with `initTexture` as they
   arrive. The DOM gets the 1000px AVIFs (`thumbnail` / `medium`) and the 512px JPG
   for tiny images (`small`).
5. **DPR ≤ 2**, `delta ≤ 50ms`. The canvas is transparent (the page is the background): one
   fullscreen layer the browser blends with the page, a small fixed cost.
6. **Effects in the shader instead of passes:** blur, corner mask, reveal, hover
   darken/zoom are all per-fragment maths in the card material. Only one post pass; the
   fog is simulated and drawn in small textures and added in that same pass.
7. **`markRaw` the Experience in Pinia.** Otherwise Vue proxies every Three object
   and every `position.set()` goes through reactivity. This is the #1 Vue/Three trap.

**DOM / motion**
8. **Transform/opacity only.** Cursor image, progress bar (`scaleY`, not `height`),
   tags, marquee. All compositor-friendly, no layout per frame.
9. **One ticker.** Lenis is driven by `gsap.ticker` (`autoRaf: false`,
   `lagSmoothing(0)`), so smooth scroll and ScrollTrigger update in the same frame.
10. **CSS where possible.** The about marquee and the hover dimming (`:has()`) need no JS.
11. **`gsap.context()` + `revert()`** on unmount. No leaked ScrollTriggers across pages.
12. **Mouse-only features aren't mounted on touch** (`useDevice().hover`): no
    listeners, no rAF loops.
13. **Passive listeners** everywhere except the one touchmove that must preventDefault.

**Loading**
14. **Fully prerendered** (`nuxt generate`): static HTML with store state in the
    payload, critical component CSS inlined, `modulepreload` for entry + home chunk,
    `prefetch` for other routes. The original's HTML shows all of this.
15. **Eased progress.** The counter chases real progress at 2%/frame, and `isReady`
    waits for the *eased* value, so the UI never shows "enter" at 74%.
    The gate's click is also the user gesture that unlocks audio (there's no ambient
    loop, only short UI sounds).

## 4. Things fixed or simplified vs the original

| Original | Here |
|---|---|
| `Sizes.destroy` removes a new empty arrow fn, so the listener leaks | bound handler, removed properly |
| `gl_FragColor` written twice | written once |
| Unused GLTF/CubeTexture loaders bundled | removed |
| `World` calls router/audio via `useNuxtApp()` | emits through `Logics` |
| Stagger `setTimeout`s never cancelled | cancelled on the next hide/reveal |
| `ScrollTrigger.scrollerProxy(document.body)` | not needed with window-scrolling Lenis |
| Lottie loader | eased numeric counter |
| Mux/HLS preview video on project pages | still image (audio ducking API is kept) |
| Sanity CMS | `data/projects.ts` (same store shape) |

## 5. Exercises

- Change `ANGLE_GAP`, `VERTICAL_GAP`, `RADIUS` in `ProjectPlane.ts` and watch the helix.
- Set `MIN_SPEED = 0.002` in `Controls.ts` (it's 0 now) to bring back the original idle drift.
- Remove `markRaw` in `stores/experience.ts` and profile. Watch scripting time climb.
- Replace the 21 meshes with one `InstancedMesh` + texture array/atlas, and pass hover
  and reveal per instance via `InstancedBufferAttribute`. Worth it at ~100+ cards,
  pointless at 21; measure before and after.
- Add a muted HLS preview to `project/Card.vue` and duck the UI sounds with
  `useAudio().fadeGlobalVolume(0, 500)` when the full player opens.
