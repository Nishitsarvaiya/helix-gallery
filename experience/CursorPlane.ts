import { MathUtils, Mesh, PlaneGeometry, ShaderMaterial, Texture, Uniform, Vector2 } from 'three'
import vertexShader from './shaders/cursor.vert?raw'
import fragmentShader from './shaders/cursor.frag?raw'
import { clamp, damp, lerp } from './utils/math'
import type Experience from './Experience'
import type { ImageTexture } from './Resources'
import type { Project } from '~/data/projects'

/**
 * The image that follows the cursor in list view, drawn in WebGL so it can bend.
 *
 * Motion: pos lerps toward the cursor; lag = target - pos; bend = -lag (middle trails).
 * Images: the CARD blooms in once and then stays. Moving to another title wipes
 * the new photo in (cursor.frag), from the direction you moved in the list.
 * Wipes run in PARALLEL: every hover starts its own wipe at once, stacked on top
 * of any still playing, and each one plays to the end on its own. When a wipe
 * finishes it covers the whole card, so it becomes the base and every layer under
 * it is dropped.
 * Lives in `experience.overlay`, drawn after post-processing, so the edge fade never dims it.
 */
export default class CursorPlane extends Mesh<PlaneGeometry, ShaderMaterial> {
    static readonly WIDTH_PX = 220        // on-screen width, in CSS px
    static readonly ASPECT = 8 / 5        // height / width, matches --card-aspect
    static readonly FOLLOW = 0.1          // how fast it chases the cursor
    static readonly BEND_STRENGTH = 0.25   // lag (in card widths) -> bend
    static readonly MAX_BEND = 0.15       // never bend more than 15% of the card
    static readonly WIPE_SPEED = 0.04     // per-frame (at 60fps) share of the wipe left to do (~1.6s to finish)
    // Most wipes in flight at once. MUST match the LAYER(0..7) calls in cursor.frag.
    // 1 base + 8 layers = 9 samplers, well under WebGL2's guaranteed 16.
    static readonly MAX_WIPES = 8

    private target = new Vector2()
    private pos = new Vector2()
    private bend = new Vector2()
    private reveal = 0
    private revealTarget = 0

    // `current` is the base image under every wipe. `wipes` are the layers in
    // flight, oldest first (= drawn bottom to top).
    private current: { slug: string; index: number } | null = null
    private wipes: { slug: string; index: number; wipe: number; dir: number }[] = []

    constructor(private experience: Experience) {
        super(
            new PlaneGeometry(1, 1, 16, 16),
            new ShaderMaterial({
                uniforms: {
                    uTexture: new Uniform(null),
                    uImageSizes: new Uniform(new Vector2(1, 1)),
                    // One slot per wipe layer. Unused slots keep mix 0, which the shader skips.
                    // Sizes start at 1x1 (not 0x0) so cover maths never divides by zero.
                    uLayerTex: new Uniform(Array.from({ length: CursorPlane.MAX_WIPES }, () => null as Texture | null)),
                    uLayerSizes: new Uniform(Array.from({ length: CursorPlane.MAX_WIPES }, () => new Vector2(1, 1))),
                    uLayerMix: new Uniform(new Array<number>(CursorPlane.MAX_WIPES).fill(0)),
                    uLayerDir: new Uniform(new Array<number>(CursorPlane.MAX_WIPES).fill(1)),
                    uPlaneSizes: new Uniform(new Vector2(1, CursorPlane.ASPECT)),
                    uRevealProgress: new Uniform(0),
                    uBend: new Uniform(new Vector2()),
                },
                vertexShader,
                fragmentShader,
                transparent: true,
                depthTest: false,
                depthWrite: false,
            }),
        )
        this.visible = false
        experience.overlay.add(this)
    }

    private texture(slug: string): ImageTexture | undefined {
        return this.experience.resources.items[slug]
    }

    private setBase(slug: string) {
        const tex = this.texture(slug)
        if (!tex) return
        const u = this.material.uniforms
        u.uTexture.value = tex
        u.uImageSizes.value.set(tex.image.width, tex.image.height)
    }

    /** `index` = position in the list. Used to pick the wipe direction. */
    show(project: Project, index: number) {
        if (!this.texture(project.slug)) return
        const next = { slug: project.slug, index }

        if (!this.visible || !this.current) {
            // Card is hidden: no wipe, just set the image and bloom the card in at the cursor.
            this.current = next
            this.wipes = []
            this.setBase(next.slug)
            this.pos.copy(this.target)
            this.bend.set(0, 0)
        } else {
            // Card is visible: start a new wipe NOW, on top of any still playing.
            // Compared with the topmost image (the last one hovered), not the base.
            const top = this.wipes[this.wipes.length - 1] ?? this.current
            if (next.slug !== top.slug) {
                // Moving DOWN the list -> new image rises from the bottom; UP -> drops from the top.
                this.wipes.push({ ...next, wipe: 0, dir: next.index > top.index ? 1 : -1 })
                if (this.wipes.length > CursorPlane.MAX_WIPES) {
                    // Out of slots (very fast sweeps only): the oldest wipe, the one
                    // furthest along, is finished early and becomes the base.
                    const oldest = this.wipes.shift()!
                    this.current = { slug: oldest.slug, index: oldest.index }
                    this.setBase(oldest.slug)
                }
            }
        }
        this.revealTarget = 1
    }

    hide() {
        this.revealTarget = 0
    }

    update() {
        const { sizes, camera, controls, time } = this.experience
        const cam = camera.instance

        // ---- size + position in screen px ----
        const halfH = Math.tan(MathUtils.degToRad(cam.fov / 2)) * cam.position.z
        const halfW = halfH * cam.aspect
        const w = (CursorPlane.WIDTH_PX / sizes.height) * 2 * halfH
        const h = w * CursorPlane.ASPECT
        this.scale.set(w, h, 1)

        // Card centre = cursor (no offset). It still lags while moving (FOLLOW).
        this.target.set(
            controls.normalizedMouse.x * halfW,
            controls.normalizedMouse.y * halfH,
        )
        this.pos.lerp(this.target, damp(CursorPlane.FOLLOW, time.delta, 0.06))
        this.position.set(this.pos.x, this.pos.y, 0)

        // ---- bend from lag ----
        const max = CursorPlane.MAX_BEND
        const bx = clamp((-(this.target.x - this.pos.x) / w) * CursorPlane.BEND_STRENGTH, -max, max)
        const by = clamp((-(this.target.y - this.pos.y) / h) * CursorPlane.BEND_STRENGTH, -max, max)
        const k = damp(0.2, time.delta, 0.06)
        this.bend.set(lerp(this.bend.x, bx, k), lerp(this.bend.y, by, k))

        // ---- image wipes (each advances on its own) ----
        const step = damp(CursorPlane.WIPE_SPEED, time.delta, 0.06)
        let done = -1
        this.wipes.forEach((l, i) => {
            l.wipe = lerp(l.wipe, 1, step)
            if (l.wipe > 0.98) done = i
        })
        if (done >= 0) {
            // A finished wipe covers the whole card: it becomes the base, and every
            // layer under it (older) is hidden anyway, so drop them. Newer ones keep going.
            const top = this.wipes[done]!
            this.current = { slug: top.slug, index: top.index }
            this.setBase(top.slug)
            this.wipes.splice(0, done + 1)
        }

        // ---- card appear / disappear ----
        this.reveal = lerp(this.reveal, this.revealTarget, damp(0.12, time.delta, 0.06))
        this.visible = this.reveal > 0.002
        if (!this.visible) {
            // Fully hidden: drop any half-done wipes so the next show starts clean.
            this.wipes = []
        }

        const u = this.material.uniforms
        u.uBend.value.copy(this.bend)
        u.uRevealProgress.value = this.reveal
        for (let i = 0; i < CursorPlane.MAX_WIPES; i++) {
            const l = this.wipes[i]
            const tex = l && this.texture(l.slug)
            u.uLayerMix.value[i] = tex ? l.wipe : 0
            if (!tex) continue
            u.uLayerTex.value[i] = tex
            u.uLayerSizes.value[i].set(tex.image.width, tex.image.height)
            u.uLayerDir.value[i] = l.dir
        }
    }

    override dispose() {
        this.geometry.dispose()
        this.material.dispose()
        this.experience.overlay.remove(this)
    }
}