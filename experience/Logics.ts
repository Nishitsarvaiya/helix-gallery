import EventEmitter from './utils/EventEmitter'
import type { Project } from '~/data/projects'

/**
 * The bridge between the Three world and Vue.
 *
 * Three -> Vue: `hoverProject` (the hovered card; SpiralTitle.vue),
 *               `centerProject` (the card front and centre in the spiral; SpiralTitle.vue),
 *               `gearTick` (the spiral turned past a "tooth", with |velocity|; ExperienceCanvas.vue).
 * The last value of each is also kept here, so a component that mounts later
 * can read the current state instead of waiting for the next change.
 * Vue -> Three: `menuOpened` (World skips hover/tap while the menu covers the canvas).
 *
 * Keeping this tiny and explicit is the point: the scene never imports a store,
 * and components never reach into meshes.
 */
export default class Logics extends EventEmitter {
  menuOpened = false
  hoveredProject: Project | null = null
  centeredProject: Project | null = null

  toggleMenu(value: boolean | null = null) {
    this.menuOpened = value === null ? !this.menuOpened : value
  }

  hoverProject(project: Project | null) {
    this.hoveredProject = project
    this.trigger('hoverProject', [project])
  }

  centerProject(project: Project | null) {
    this.centeredProject = project
    this.trigger('centerProject', [project])
  }
}
