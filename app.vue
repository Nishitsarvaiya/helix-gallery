<script setup lang="ts">
const route = useRoute()
// Only the current theme's sky photo is loaded at first. Get the other once things are quiet,
// so it's there when someone switches.
onMounted(() => { setTimeout(() => { for (const t of ['light', 'dark']) new Image().src = `/sky/backdrop-${t}.avif` }, 3000) })
</script>

<template>
  <div class="app">
    <!-- Not part of the canvas, so it's there from the first paint and costs the GPU nothing. -->
    <div class="sky" :class="{ hide: route.path !== '/' }" aria-hidden="true" />

    <!--
      The canvas lives OUTSIDE <NuxtPage>. This is the single most important
      architectural decision for performance: the WebGL context, compiled shaders
      and uploaded textures are created ONCE and survive every route change.
      Pages only toggle its visibility and pause/resume its loop.
      ClientOnly because WebGL has no server render.
    -->
    <ClientOnly>
      <ExperienceCanvas />
    </ClientOnly>

    <SiteChrome />

    <NuxtPage />

    <CartoonCursor />
  </div>
</template>

<style scoped>
.sky {
  position: fixed;
  inset: 0;
  z-index: -1; /* behind all page content, which isn't all positioned */
  background: var(--sky);
  pointer-events: none;
  transition: opacity 0.5s ease-out; /* along with the canvas */
}
.sky.hide { opacity: 0; }
</style>
