import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import vertexShader from './shaders/fullscreen.vert?raw'
import fragmentShader from './shaders/edgeFade.frag?raw'
import type Experience from './Experience'

/**
 * One pass only: fade the top and bottom of the frame to TRANSPARENT, so the
 * cards dissolve into whatever is behind the canvas (the page colour).
 *
 * The original calls this "noisePass", but there's no noise in it; it's this
 * gradient. It's the cheapest possible way to make cards "dissolve" at the
 * screen edges instead of being cut off: one texture read and a mix per pixel.
 *
 * Why not a CSS gradient overlay on top of the canvas? That works too and costs
 * no shader. Doing it in the composer keeps the canvas self-contained (no extra
 * DOM layer to keep in sync with the canvas's hide/show transitions). A trade-off,
 * not a rule.
 */
export default class PostProcessing {
  composer: EffectComposer
  private renderPass: RenderPass
  private fadePass: ShaderPass

  constructor(private experience: Experience) {
    const { scene, camera, renderer } = experience
    this.composer = new EffectComposer(renderer.instance)
    this.renderPass = new RenderPass(scene, camera.instance)
    this.fadePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
      },
      vertexShader,
      fragmentShader,
    })
    this.composer.addPass(this.renderPass)
    this.composer.addPass(this.fadePass)
    // The transparent clear survives the chain: RenderPass clears its target with
    // the renderer's clear colour/alpha (0,0,0,0, see Renderer.ts), and the
    // composer's targets are RGBA (half-float), so alpha reaches edgeFade.frag.
    this.resize()
  }

  resize() {
    const { width, height, pixelRatio } = this.experience.sizes
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)
  }

  render() {
    this.composer.render()
  }

  dispose() {
    this.fadePass.dispose()
    this.renderPass.dispose()
    this.composer.dispose()
  }
}
