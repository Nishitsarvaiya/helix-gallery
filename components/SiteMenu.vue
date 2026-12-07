<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useExperienceStore } from '~/stores/experience'
import { useContentStore, useMenuStore } from '~/stores/ui'

const menu = useMenuStore()
const { isOpened } = storeToRefs(menu)
const exp = useExperienceStore()
const content = useContentStore()
const audio = useAudio()

function toggle(value?: boolean) {
  menu.toggle(value)
  // Tell the scene so it stops hover/tap picking under the panel.
  exp.experience?.logics.toggleMenu(isOpened.value)
  audio.play(isOpened.value ? 'click' : 'close')
}

const route = useRoute()
watch(() => route.fullPath, () => { if (isOpened.value) toggle(false) })
</script>

<template>
  <nav>
    <!--
      The expanding-panel technique: TWO layers.
      .panel-bg animates width/height/border-radius with a spring easing.
      .panel-content is a FIXED-size box inside an overflow:hidden wrapper that
      animates the same size. The content is never resized or reflowed during
      the animation, only revealed, so text doesn't rewrap mid-transition.
    -->
    <div class="panel-bg" :class="{ open: isOpened }" />
    <div class="panel" :class="{ open: isOpened }">
      <div class="panel-content">
        <ul class="links">
          <li><NuxtLink to="/">works</NuxtLink></li>
          <li><NuxtLink to="/about">about</NuxtLink></li>
          <li><a :href="`mailto:${content.email}`">contact</a></li>
        </ul>
        <a class="mail u-link" :href="`mailto:${content.email}`">{{ content.email }}</a>
      </div>
    </div>
    <button class="toggle" :aria-expanded="isOpened" @click="toggle()">
      {{ isOpened ? 'close' : 'menu' }}
    </button>
    <Transition name="fade">
      <div v-if="isOpened" class="scrim" @click="toggle(false)" />
    </Transition>
  </nav>
</template>

<style scoped>
.panel-bg, .panel {
  position: fixed;
  top: var(--grid-margin);
  right: var(--grid-margin);
  width: 96rem;
  height: 44rem;
  transition: width 0.9s var(--ease-spring), height 1s var(--ease-spring), border-radius 0.9s ease;
}
.panel-bg { z-index: 15; background: var(--surface); border-radius: 22rem; }
.panel { z-index: 40; overflow: hidden; pointer-events: none; }
.panel-bg.open, .panel.open {
  width: min(calc(var(--grid-column) * 4 + var(--grid-gutter) * 4), calc(100vw - var(--grid-margin) * 2));
  height: calc(100dvh - var(--grid-margin) * 2);
}
.panel-bg.open { border-radius: var(--radius); }
.panel.open { pointer-events: auto; }
.panel-content {
  position: absolute;
  top: 0;
  right: 0;
  width: min(calc(var(--grid-column) * 4 + var(--grid-gutter) * 4), calc(100vw - var(--grid-margin) * 2));
  height: calc(100dvh - var(--grid-margin) * 2);
  padding: 28rem;
  color: var(--on-surface);
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.links { list-style: none; margin: 0; padding: 0; display: grid; gap: 12rem; }
.links a { font-size: 72rem; font-weight: 600; letter-spacing: -0.05em; transition: padding-left 0.5s var(--ease-spring); }
.links a:hover { padding-left: 28rem; }
.mail { position: absolute; left: 28rem; bottom: 24rem; font-size: 15rem; }
.toggle {
  position: fixed;
  top: var(--grid-margin);
  right: var(--grid-margin);
  z-index: 41;
  height: 44rem;
  width: 96rem;
  color: var(--on-surface);
  font-weight: 500;
}
.scrim { position: fixed; inset: 0; z-index: 12; background: #0008; backdrop-filter: blur(2px); }
</style>
