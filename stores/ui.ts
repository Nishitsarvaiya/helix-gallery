import { defineStore } from 'pinia'
import { ref } from 'vue'
import { projects as data, socialLinks as links, email as mail, type Project } from '~/data/projects'

/** "spiral" | "list". Lives in a store so it survives navigating away and back. */
export const useHomeViewStore = defineStore('homeview', () => {
  const mode = ref<'spiral' | 'list'>('spiral')
  const setMode = (m: 'spiral' | 'list') => { mode.value = m }
  return { mode, setMode }
})

export const useContentStore = defineStore('content', () => {
  const projects = ref<Project[]>(data)
  const socialLinks = ref(links)
  const email = ref(mail)

  const getProjectBySlug = (slug: string) => projects.value.find((p) => p.slug === slug)
  const getNextProject = (slug: string) => {
    const i = projects.value.findIndex((p) => p.slug === slug)
    return i === -1 ? null : projects.value[(i + 1) % projects.value.length]
  }
  return { projects, socialLinks, email, getProjectBySlug, getNextProject }
})

/** Whether the user chose "enter with sound". Drives the sound toggle and video ducking. */
export const useAudioStore = defineStore('audio', () => {
  const enabled = ref(true)
  const setEnabled = (v: boolean) => { enabled.value = v }
  return { enabled, setEnabled }
})

export const useMenuStore = defineStore('menu', () => {
  const isOpened = ref(false)
  const toggle = (v?: boolean) => { isOpened.value = v ?? !isOpened.value }
  return { isOpened, toggle }
})
