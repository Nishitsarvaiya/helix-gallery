<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useAudioStore } from '~/stores/ui'

const store = useAudioStore()
const { enabled } = storeToRefs(store)
const audio = useAudio()

function toggle() {
  store.setEnabled(!enabled.value)
  audio.mute(!enabled.value)
  if (enabled.value) audio.play('click')
}
</script>

<template>
  <button class="sound" :aria-label="enabled ? 'Mute' : 'Unmute'" @click="toggle">
    <span class="bars" :class="{ off: !enabled }"><i /><i /><i /></span>
  </button>
</template>

<style scoped>
.sound {
  position: fixed;
  right: var(--grid-margin);
  bottom: var(--grid-margin);
  z-index: 10;
  width: 44rem;
  height: 44rem;
  border-radius: 50%;
  background: var(--surface);
  display: grid;
  place-items: center;
  transition: transform 0.15s ease-out;
}
.sound:hover { transform: scale(0.92); }
.bars { display: flex; gap: 3rem; align-items: flex-end; height: 14rem; }
.bars i { width: 3rem; background: var(--on-surface); border-radius: 2rem; animation: eq 0.9s ease-in-out infinite; }
.bars i:nth-child(2) { animation-delay: -0.3s; }
.bars i:nth-child(3) { animation-delay: -0.6s; }
.bars.off i { animation: none; height: 3rem; }
@keyframes eq { 0%, 100% { height: 4rem; } 50% { height: 14rem; } }
</style>
