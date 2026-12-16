import { Camera, NoToneMapping, Scene, WebGLRenderer } from 'three'
import type Experience from './Experience'

/**
 * PERF: everything off that the scene doesn't use.
 * - stencil: false            -> no stencil buffer allocated
 * - shadowMap off, no lights  -> the planes use a custom ShaderMaterial, so no
 *                                lighting code is compiled at all
 * - NoToneMapping             -> flat images, no per-pixel tone curve
 * - powerPreference high      -> ask laptops for the discrete GPU
 *
 * Note: the actual draw happens in PostProcessing (EffectComposer), not here.
 */
export default class Renderer {
  instance: WebGLRenderer

  constructor(private experience: Experience) {
    this.instance = new WebGLRenderer({
      canvas: experience.canvas,
      // No MSAA. The scene is drawn into the composer's targets, where the canvas's MSAA
      // never applied; the canvas only gets a fullscreen quad and the cursor card, whose
      // edges its shader smooths. Keeping 4 samples per pixel for that was pure cost.
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
      // TRANSPARENT canvas: the page itself is the background, so the theme's
      // --bg needs no copy in the scene and the faded edges blend into the page. (It used to be opaque, cleared to the page
      // colour, with the edges faded to that colour in post: cheaper to composite,
      // but it hid anything behind it.) The browser now blends the canvas with the
      // page each frame; for one fullscreen layer that's a small, fixed cost.
      // premultipliedAlpha stays at its default (true): every colour this canvas
      // ends up holding is premultiplied, see edgeFade.frag and renderOverlay().
      alpha: true,
    })
    this.instance.toneMapping = NoToneMapping
    this.instance.shadowMap.enabled = false
    // Clear to TRANSPARENT BLACK, not "the bg colour at alpha 0". With a
    // premultiplied canvas, (r,g,b,0) with rgb > 0 isn't a valid pixel: the
    // browser computes page * (1 - a) + rgb = page + rgb, i.e. it would ADD the
    // bg colour onto the page and lighten it. (0,0,0,0) adds nothing.
    this.instance.setClearColor(0x000000, 0)
    this.resize()
  }

  resize() {
    const { width, height, pixelRatio } = this.experience.sizes
    this.instance.setSize(width, height)
    this.instance.setPixelRatio(pixelRatio)
  }

  /**
 * Draw a scene straight onto the canvas, ON TOP of what's already there
 * (autoClear off). Used for the cursor card after post-processing, so the
 * edge fade doesn't touch it.
 *
 * Transparent canvas: cursor.frag outputs STRAIGHT alpha, and three's
 * NormalBlending for a non-premultiplied material is
 * blendFuncSeparate(SRC_ALPHA, ONE_MINUS_SRC_ALPHA, ONE, ONE_MINUS_SRC_ALPHA):
 *   rgb = src.rgb * a + dst.rgb * (1 - a),  alpha = a + dst.a * (1 - a)
 * which is exactly premultiplied "over" onto the (premultiplied) canvas. So
 * its anti-aliased squircle edges come out correct, with no dark fringe.
 */
  renderOverlay(scene: Scene, camera: Camera) {
    const autoClear = this.instance.autoClear
    this.instance.autoClear = false
    this.instance.render(scene, camera)
    this.instance.autoClear = autoClear
  }

  dispose() {
    this.instance.dispose()
    this.instance.forceContextLoss()
  }
}
