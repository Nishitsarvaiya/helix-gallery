<script setup lang="ts">
import { useExperienceStore } from '~/stores/experience'
import type { Project } from '~/data/projects'

/** Pill at the bottom showing the card currently hovered in the spiral. Listens to Logics. */
const exp = useExperienceStore()
const project = ref<Project | null>(null)
const onHover = (p: Project | null) => { project.value = p }

onMounted(() => exp.experience?.logics.on('hoverProject', onHover))
onBeforeUnmount(() => exp.experience?.logics.off('hoverProject', onHover))
</script>

<template>
  <Transition name="pill">
    <div v-if="project" :key="project.slug" class="pill">
      <img :src="project.texture" alt="">
      <span>{{ project.title }}</span>
      <small>{{ project.year }}</small>
    </div>
  </Transition>
</template>

<style scoped>
.pill {
  position: fixed;
  bottom: 56rem;
  left: 50%;
  translate: -50% 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 12rem;
  padding: 6rem 18rem 6rem 6rem;
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--on-surface);
  pointer-events: none;
}
img { width: 44rem; height: 44rem; object-fit: cover; border-radius: 9rem; }
span { font-weight: 600; }
small { opacity: 0.5; font-size: 14rem; }
</style>
