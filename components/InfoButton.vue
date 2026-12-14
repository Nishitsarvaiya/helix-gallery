<script setup lang="ts">
/**
 * Top-right "info" icon: a plain link to the About page (it replaced the
 * expanding menu). Same 44rem squircle button as the theme and sound buttons.
 */
const audio = useAudio()
</script>

<template>
  <NuxtLink to="/about" class="info u-squircle" aria-label="About" @click="audio.play('click')">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5" />
      <circle class="dot" cx="12" cy="7.75" r="0.6" />
    </svg>
  </NuxtLink>
</template>

<style scoped>
.info {
  position: fixed;
  top: var(--grid-margin);
  right: var(--grid-margin);
  z-index: 20;
  width: 44rem;
  height: 44rem;
  background: var(--surface);
  color: var(--on-surface);
  display: grid;
  place-items: center;
  transition: transform 0.15s ease-out;
}
.info:hover { transform: scale(0.92); }
svg {
  width: 20rem;
  height: 20rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}
.dot { fill: currentColor; }
</style>
