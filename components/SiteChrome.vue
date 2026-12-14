<script setup lang="ts">
/**
 * Fixed UI that sits above every page.
 * Top: wordmark (left); sound, theme and info/About buttons (right, in that order).
 * Bottom right: the spiral/list view switch (home only).
 */
const route = useRoute()
const onHome = computed(() => route.path === '/')
</script>

<template>
  <div class="chrome">
    <NuxtLink to="/" class="wordmark">helix<span>/</span>study</NuxtLink>
    <Transition name="fade">
      <ViewSwitch v-if="onHome" />
    </Transition>
    <SoundButton />
    <ThemeButton />
    <InfoButton />
  </div>
</template>

<style scoped>
.wordmark {
  position: fixed;
  top: var(--grid-margin);
  left: var(--grid-margin);
  z-index: 20;
  font-size: 20rem;
  font-weight: 600;
  letter-spacing: -0.05em;
  /* Invert against whatever is underneath, so it stays readable over the dark project card. */
  mix-blend-mode: difference;
}
.wordmark span { color: var(--accent); }
</style>
