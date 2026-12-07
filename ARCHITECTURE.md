# Architecture & performance notes

A clean-room study of a Nuxt + Three.js portfolio (an Awwwards SOTD). Every file
here was written from scratch after reading the original's production bundle.
Mechanics and constants match; content, type, colour and layout are placeholders.

## 1. The shape of the app

```
app.vue
├── <ExperienceCanvas>   ← ONE WebGL canvas, outside <NuxtPage>, never unmounted
├── <SiteChrome>         ← fixed UI: wordmark, spiral/list switch, menu, sound
└── <NuxtPage>           ← DOM pages, cross-fade with page transitions
     ├── /               Loader (sound gate) + ProjectList + hover pill
     ├── /projects/:slug Card (hero, infos, styleframes) + Next (sticky, wheel gesture)
     └── /about          scroll-scrubbed text, CSS marquee, links
```

Two worlds, one bridge:

| Layer | Runs | Talks through |
|---|---|---|
| `experience/` (plain TS + Three) | every frame | `Logics` emitter: `hoverProject`, `openProject` |
| Vue components + Pinia | on events | `useExperienceStore().experience.world.reveal()/hide()` |

The scene never imports Vue, the router or a store. Components never touch a mesh.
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
├── Renderer       opaque, no stencil, no shadows, no tone mapping
├── PostProcessing EffectComposer: RenderPass + one edge-fade ShaderPass
├── Resources      loads 512px textures, emits progress
└── World          built on 'ready'
    └── ProjectPlane ×(2 × projects)
```

### The helix (ProjectPlane.update)

```ts
slot  = ((index - scrollOffset) % count + count) % count   // infinite wrap
k     = slot - floor(count / 2)                            // centre card faces camera
angle = k * 0.85
y     = k * 0.5 - 0.8 - hiddenProgress * (isHidden ? 1.5 : -1.5)
r     = 2 * (1 - hiddenProgress / 2)
position = (cos(angle) * r, y, sin(angle) * r);  rotation.y = -angle + π/2
```

Why the project list is **doubled**: 0.85 rad per card means ~7.4 cards per turn.
With 9 projects the wrap point (a card jumping from bottom to top) would be on
screen. With 18 slots it happens beyond the faded edges.

### Scroll physics (Controls)

```
wheel:       target += deltaY * 0.00015   (clamped ±2)
each frame:  velocity += (target - velocity) * 0.1
             scrollOffset += velocity
             if |target| < 0.002: target = direction * 0.002   ← idle drift
             target *= 0.9                                       ← friction
```

`velocity` also feeds `uScrollSpeed` in the vertex shader, so cards bend in
proportion to how fast you scroll.

### Shaders

`plane.vert`
1. `z = sin(uv.x·π)·0.2`: each card bows like a curved screen (needs the 8×8 segments).
2. `view.x += worldY²·0.1`: bends the whole column, in view space.
3. `view.x += sin(uv.y·π)·speed·2`: cards drag sideways while scrolling.

`plane.frag`
- object-fit: cover in UV space (any image aspect on one geometry)
- `gl_FrontFacing` false → 9-tap blur (cheap frosted backs, no extra render target)
- rounded-rect **SDF mask** for reveal/hide, with radius growing with reveal. The card
  opens from a dot without scaling the mesh.

`edgeFade.frag`: top/bottom 20% mixed into the page colour.

### Show / hide

`World.hide()/reveal()` set targets on each plane, staggered by `(i % 4) * 30|50ms`.
All motion in the scene is target + damped lerp, never GSAP. Interrupting is free.

## 3. Why it's fast (this is the list worth keeping)

**WebGL**
1. **One persistent canvas.** Context, shader programs and textures are created once.
   Navigating never recompiles or re-uploads anything.
2. **Pause, don't hide.** Off the home page the loop is *cancelled* (`Time.pause()`)
   500ms after leaving, which is just enough for the hide animation. Zero GPU/JS cost
   while reading a project.
3. **Tiny scene.** 18 quads, one shared `PlaneGeometry`, one shader program
   (18 materials with identical source share the compiled program), no lights,
   no shadows, no tone mapping, no stencil.
4. **Small textures.** 512px thumbnails for the GPU; full-size images only in the DOM.
5. **DPR ≤ 2**, `delta ≤ 50ms`, opaque canvas (no per-frame page compositing of alpha).
6. **Effects in the shader instead of passes:** blur, rounded corners, reveal, hover
   darken/zoom are all per-fragment maths in the single material. Only one post pass.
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
- Set `MIN_SPEED = 0` in `Controls.ts` to feel what the idle drift adds.
- Remove `markRaw` in `stores/experience.ts` and profile. Watch scripting time climb.
- Replace the 18 meshes with one `InstancedMesh` + texture array/atlas, and pass hover
  and reveal per instance via `InstancedBufferAttribute`. Worth it at ~100+ cards,
  pointless at 18; measure before and after.
- Add a muted HLS preview to `project/Card.vue` and duck the ambient loop with
  `useAudio().fadeGlobalVolume(0, 500)` when the full player opens.
