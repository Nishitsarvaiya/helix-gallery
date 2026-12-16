import { Color, DepthTexture, Vector2, Vector3, WebGLRenderTarget } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import vertexShader from './shaders/fullscreen.vert?raw'
import sunlight from './shaders/sunlight.glsl?raw'
import fragmentShader from './shaders/edgeFade.frag?raw'
import LightRays from './LightRays'
import type Experience from './Experience'

/**
 * The lit haze first (LightRays.ts, a small image). Then one full-size pass: add the fog
 * (Fog.ts) and that light, and fade the top and bottom of the frame to TRANSPARENT, so the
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
  private rays: LightRays
  private day = new Color(LightRays.COLOR_DAY).convertLinearToSRGB() // sRGB numbers, as in Fog.setColor
  private dayShade = new Color(LightRays.COLOR_DAY_SHADE).convertLinearToSRGB()
  private night = new Color(LightRays.COLOR_NIGHT).convertLinearToSRGB()

  constructor(private experience: Experience) {
    const { scene, camera, renderer } = experience
    this.composer = new EffectComposer(renderer.instance, new WebGLRenderTarget(1, 1)) // resize() sizes it
    // PERF: 8 bits per channel instead of the composer's default half-float. Our shaders
    // write finished sRGB colours in 0..1, so there's nothing to gain from more, and these
    // are the biggest buffers on the page: half the memory and bandwidth every frame.
    this.renderPass = new RenderPass(scene, camera.instance)
    this.rays = new LightRays(experience)
    this.fadePass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        tFogLight: { value: null },
        tFogAlpha: { value: null },
        uFog: { value: 0 }, // 0 = skip the fog
        uFogShadow: { value: new Color() },
        uFogShadowLow: { value: new Color() },
        uFogLit: { value: new Color() },
        uView: { value: new Vector2() },
        uDrag: { value: 0 },
        uSmoke: { value: null },
        tAirLit: { value: null },
        tAirDark: { value: null },
        uRays: { value: 0 }, // 0 = skip the light
        uAirLit: { value: new Color() },
        uAirDark: { value: this.dayShade },
        uAir: { value: new Vector2() },
        uShadows: { value: 0 },
        uTint: { value: new Vector3(1, 1, 1) },
        uRim: { value: 0 },
        uOnCards: { value: LightRays.ON_CARDS },
        uNearFar: { value: new Vector2(camera.instance.near, camera.instance.far) },
      },
      defines: LightRays.defines,
      vertexShader,
      fragmentShader: sunlight + fragmentShader,
    })
    // Keep the depth, so the fog knows what's in front of it. On both targets: the
    // composer swaps them every frame. three resizes these along with their target.
    this.composer.renderTarget1.depthTexture = new DepthTexture(1, 1)
    this.composer.renderTarget2.depthTexture = new DepthTexture(1, 1)
    this.composer.addPass(this.renderPass)
    this.composer.addPass(this.fadePass)
    // The transparent clear survives the chain: RenderPass clears its target with
    // the renderer's clear colour/alpha (0,0,0,0, see Renderer.ts), and the
    // composer's targets are RGBA, so alpha reaches edgeFade.frag.
    this.resize()
  }

  resize() {
    const { width, height, pixelRatio } = this.experience.sizes
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(width, height)
  }

  render() {
    const fog = this.experience.world?.fog
    this.rays.render()
    const u = this.fadePass.uniforms
    u.uFog!.value = fog?.amount ?? 0
    if (fog) {
      u.tDepth!.value = this.composer.readBuffer.depthTexture // the one RenderPass draws to
      u.tFogLight!.value = fog.layers[0]
      u.tFogAlpha!.value = fog.layers[1]
      u.uFogShadow!.value.copy(fog.shadow)
      u.uFogShadowLow!.value.copy(fog.shadowLow)
      u.uFogLit!.value.copy(fog.lit)
      u.uView!.value.copy(fog.view)
      u.uDrag!.value = fog.drag
      u.uRays!.value = this.rays.amount
      u.uSmoke!.value = fog.field.texture
      u.tAirLit!.value = this.rays.layers[0]
      u.tAirDark!.value = this.rays.layers[1]
      u.uAirLit!.value.copy(fog.dark ? this.night : this.day)
      u.uTint!.value.set(...(fog.dark ? LightRays.TINT.night : LightRays.TINT.day))
      u.uAir!.value.set(fog.dark ? LightRays.NIGHT : LightRays.DAY, fog.dark ? 0 : LightRays.DAY_SHADE)
      u.uShadows!.value = fog.dark ? LightRays.SHADOWS.night : LightRays.SHADOWS.day
      u.uRim!.value = fog.dark ? LightRays.RIM : 0
    }
    this.composer.render()
  }

  dispose() {
    this.rays.dispose()
    this.fadePass.dispose()
    this.renderPass.dispose()
    this.composer.dispose()
  }
}
