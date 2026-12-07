<script setup lang="ts">
import { useContentStore } from '~/stores/ui'
import { useExperienceStore } from '~/stores/experience'
import { projectTransition } from '~/utils/transitions'

definePageMeta({ pageTransition: projectTransition })

const route = useRoute()
const content = useContentStore()
const exp = useExperienceStore()

const slug = computed(() => String(route.params.slug))
const project = computed(() => content.getProjectBySlug(slug.value))
const next = computed(() => content.getNextProject(slug.value))

if (!project.value) throw createError({ statusCode: 404, statusMessage: 'Project not found' })

useHead(() => ({ title: `${project.value?.title} / Helix Study` }))

// Leaving home for a project via the menu/list: make sure the cards are collapsed.
onMounted(() => exp.experience?.world?.hide())
</script>

<template>
  <main v-if="project">
    <ProjectCard :project="project" />
    <ProjectNext v-if="next" :project="next" />
  </main>
</template>
