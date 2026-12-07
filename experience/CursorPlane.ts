import { MathUtils, Mesh, PlaneGeometry, ShaderMaterial, Texture, Uniform, Vector2 } from 'three'
import vertexShader from './shaders/cursor.vert?raw'
import fragmentShader from './shaders/cursor.frag?raw'
import { clamp, damp, lerp } from './utils/math'
import type Experience from './Experience'
import type { Project } from '~/data/projects'

/**
 * The image that follows the cursor in list view, drawn in WebGL so it can bend.
 *
 * Motion: pos lerps toward the cursor; lag = target - pos; bend = -lag (middle trails).
 * Images: the CARD blooms in once and then stays. Moving to another title wipes
 * the new photo in (cursor.frag), from the direction you moved in the list.
 * Lives in `experience.overlay`, drawn after post-processing, so the edge fade never dims it.
 */
export default class CursorPlane extends Mesh<PlaneGeometry, ShaderMaterial> {
    static readonly WIDTH_PX = 220        // on-screen width, in CSS px
    static readonly ASPECT = 8 / 5        // height / width, matches --card-aspect
    static readonly FOLLOW = 0.1          // how fast it chases the cursor
    static readonly BEND_STRENGTH = 0.25   // lag (in card widths) -> bend
    static readonly MAX_BEND = 0.15       // never bend more than 35% of the card
    static readonly WIPE_SPEED = 0.09     // per-frame (at 60fps) share of the wipe left to do

    private target = new Vector2()
    private pos = new Vector2()
    private bend = new Vector2()
    private reveal = 0
    private revealTarget = 0

    // Which project is on screen, and which is being wiped in (if any).
    private current: { slug: string; index: number } | null = null
    private incoming: { slug: string; index: number } | null = null
    private wipe = 0

    constructor(private experience: Experience) {
        super(
            new PlaneGeometry(1, 1, 16, 16),
            new ShaderMaterial({
                uniforms: {
                    uTexture: new Uniform(null),
                    uImageSizes: new Uniform(new Vector2(1, 1)),
                    uTextureNext: new Uniform(null),
                    uImageSizesNext: new Uniform(new Vector2(1, 1)),
                    uMix: new Uniform(0),
                    uDir: new Uniform(1),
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

    private texture(slug: string): Texture | undefined {
        return this.experience.resources.items[slug]
    }

    private setImage(which: 'current' | 'next', slug: string) {
        const tex = this.texture(slug)
        if (!tex) return
        const u = this.material.uniforms
        const [t, s] = which === 'current' ? [u.uTexture, u.uImageSizes] : [u.uTextureNext, u.uImageSizesNext]
        t.value = tex
        s.value.set(tex.image.width, tex.image.height)
    }

    /** `index` = position in the list. Used to pick the wipe direction. */
    show(project: Project, index: number) {
        if (!this.texture(project.slug)) return
        const next = { slug: project.slug, index }

        if (!this.visible || !this.current) {
            // Card is hidden: no wipe, just set the image and bloom the card in at the cursor.
            this.current = next
            this.incoming = null
            this.wipe = 0
            this.setImage('current', next.slug)
            this.material.uniforms.uMix.value = 0
            this.pos.copy(this.target)
            this.bend.set(0, 0)
        } else if (next.slug !== (this.incoming ?? this.current).slug) {
            // Card is visible: wipe the new image in.
            if (this.incoming && this.wipe > 0.5) {
                // Interrupted mid-wipe: whichever image covers more becomes the base.
                this.current = this.incoming
                this.setImage('current', this.current.slug)
            }
            this.incoming = next
            this.wipe = 0
            this.setImage('next', next.slug)
            // Moving DOWN the list -> new image rises from the bottom; UP -> drops from the top.
            this.material.uniforms.uDir.value = next.index > this.current.index ? 1 : -1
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

        this.target.set(
            controls.normalizedMouse.x * halfW + w * 0.25,
            controls.normalizedMouse.y * halfH + h * 0.25,
        )
        this.pos.lerp(this.target, damp(CursorPlane.FOLLOW, time.delta, 0.06))
        this.position.set(this.pos.x, this.pos.y, 0)

        // ---- bend from lag ----
        const max = CursorPlane.MAX_BEND
        const bx = clamp((-(this.target.x - this.pos.x) / w) * CursorPlane.BEND_STRENGTH, -max, max)
        const by = clamp((-(this.target.y - this.pos.y) / h) * CursorPlane.BEND_STRENGTH, -max, max)
        const k = damp(0.2, time.delta, 0.06)
        this.bend.set(lerp(this.bend.x, bx, k), lerp(this.bend.y, by, k))

        // ---- image wipe ----
        if (this.incoming) {
            this.wipe = lerp(this.wipe, 1, damp(CursorPlane.WIPE_SPEED, time.delta, 0.06))
            if (this.wipe > 0.98) {
                // Wipe done: the incoming image becomes the base.
                this.current = this.incoming
                this.incoming = null
                this.setImage('current', this.current.slug)
                this.wipe = 0
            }
        }

        // ---- card appear / disappear ----
        this.reveal = lerp(this.reveal, this.revealTarget, damp(0.12, time.delta, 0.06))
        this.visible = this.reveal > 0.002
        if (!this.visible) {
            // Fully hidden: drop any half-done wipe so the next show starts clean.
            this.incoming = null
            this.wipe = 0
        }

        const u = this.material.uniforms
        u.uBend.value.copy(this.bend)
        u.uRevealProgress.value = this.reveal
        u.uMix.value = this.incoming ? this.wipe : 0
    }

    dispose() {
        this.geometry.dispose()
        this.material.dispose()
        this.experience.overlay.remove(this)
    }
}