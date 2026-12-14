import { defineStore } from 'pinia';
import { ref } from 'vue';
import { projects as data, socialLinks as links, email as mail, type Project } from '~/data/projects';

/** "spiral" | "list". Lives in a store so it survives navigating away and back. */
export const useHomeViewStore = defineStore('homeview', () => {
  const mode = ref<'spiral' | 'list'>('spiral');
  const setMode = (m: 'spiral' | 'list') => { mode.value = m; };
  return { mode, setMode };
});

export const useContentStore = defineStore('content', () => {
  const projects = ref<Project[]>(data);
  const socialLinks = ref(links);
  const email = ref(mail);

  const getProjectBySlug = (slug: string) => projects.value.find((p) => p.slug === slug);
  const getNextProject = (slug: string) => {
    const i = projects.value.findIndex((p) => p.slug === slug);
    return i === -1 ? null : projects.value[(i + 1) % projects.value.length];
  };
  return { projects, socialLinks, email, getProjectBySlug, getNextProject };
});

/** Whether the user chose "enter with sound". Drives the sound toggle and video ducking. */
export const useAudioStore = defineStore('audio', () => {
  const enabled = ref(true);
  const setEnabled = (v: boolean) => { enabled.value = v; };
  return { enabled, setEnabled };
});

/**
 * Light / dark theme. The source of truth is `data-theme` on <html>, which the
 * inline head script (nuxt.config.ts) sets before first paint; `init()` reads it
 * back on the client. Starts 'light' so SSR and first render match.
 */
export const THEME_STORAGE_KEY = 'helix-theme'; // keep in sync with the head script
export type Theme = 'light' | 'dark';

export const useThemeStore = defineStore('theme', () => {
  const theme = ref<Theme>('light');
  const init = () => {
    theme.value = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  };
  const setTheme = (t: Theme) => {
    // ORDER MATTERS: update <html> BEFORE the ref. ExperienceCanvas watches `theme`
    // with flush: 'sync' and reads the CSS tokens inside that callback, so the
    // attribute must already be switched when the ref changes. (Reversed, the
    // canvas got the previous theme's colours, one toggle behind.)
    document.documentElement.dataset.theme = t;
    theme.value = t;
    try { localStorage.setItem(THEME_STORAGE_KEY, t); } catch { /* private mode: just don't persist */ }
  };
  const toggle = () => setTheme(theme.value === 'dark' ? 'light' : 'dark');
  return { theme, init, setTheme, toggle };
});

export const useMenuStore = defineStore('menu', () => {
  const isOpened = ref(false);
  const toggle = (v?: boolean) => { isOpened.value = v ?? !isOpened.value; };
  return { isOpened, toggle };
});
