import EventEmitter from './utils/EventEmitter'
import type { Project } from '~/data/projects'

/**
 * The bridge between the Three world and Vue.
 *
 * Three -> Vue: `hoverProject` (ProjectHover.vue listens and shows the pill).
 * Vue -> Three: `menuOpened` (World skips hover/tap while the menu covers the canvas).
 *
 * Keeping this tiny and explicit is the point: the scene never imports a store,
 * and components never reach into meshes.
 */
export default class Logics extends EventEmitter {
  menuOpened = false

  toggleMenu(value: boolean | null = null) {
    this.menuOpened = value === null ? !this.menuOpened : value
  }

  hoverProject(project: Project | null) {
    this.trigger('hoverProject', [project])
  }
}
