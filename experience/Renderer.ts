import { Camera, Color, NoToneMapping, Scene, WebGLRenderer } from 'three'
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

  constructor(private experience: Experience, clearColor: Color) {
    this.instance = new WebGLRenderer({
      canvas: experience.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
      // Opaque canvas with a clear colour equal to the page background. An alpha
      // canvas has to be blended with the page by the browser every frame. We
      // don't need that, because the edges are faded to the bg colour in post.
      alpha: false,
    })
    this.instance.toneMapping = NoToneMapping
    this.instance.shadowMap.enabled = false
    this.instance.setClearColor(clearColor, 1)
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
 * edge fade doesn't touch it. Drawing to the canvas directly also gets the
 * canvas's MSAA, which the composer's render targets don't have.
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
