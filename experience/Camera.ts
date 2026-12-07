import { PerspectiveCamera } from 'three'
import type Experience from './Experience'

/**
 * Static camera at z = 8 looking down -z. The helix moves; the camera never does.
 *
 * Responsive trick: instead of moving the camera or rescaling the scene on
 * small screens, widen the FOV (35° -> 45°) below 900px. One number keeps the
 * whole helix in frame on portrait phones.
 */
export default class Camera {
  instance: PerspectiveCamera

  constructor(private experience: Experience) {
    const { width, height } = experience.sizes
    this.instance = new PerspectiveCamera(this.fov(), width / height, 0.1, 100)
    this.instance.position.set(0, 0, 8)
    experience.scene.add(this.instance)
  }

  private fov() {
    return this.experience.sizes.width < 900 ? 45 : 35
  }

  resize() {
    const { width, height } = this.experience.sizes
    this.instance.aspect = width / height
    this.instance.fov = this.fov()
    this.instance.updateProjectionMatrix()
  }
}
