<script setup lang="ts">
import { gsap } from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { useContentStore } from '~/stores/ui'

/**
 * Scroll-scrubbed paragraph.
 *
 * Layout: a 500vh-tall wrapper with a 100vh `position: sticky` inner. The text
 * stays put while you scroll through 4 extra screens of "distance". That
 * distance is the timeline's scrub range.
 *
 * Timeline: word i goes from 0.3 to 1 opacity at time i (duration 1), so
 * words light up one after another. Inline images are tagged with the index of
 * the word before them and pop in (back.out) 0.2 after that word.
 */
const { projects } = useContentStore()
const wrapper = ref<HTMLElement | null>(null)
const text = ref<HTMLElement | null>(null)
let ctx: gsap.Context | null = null

onMounted(() => {
  if (!wrapper.value || !text.value) return
  ctx = gsap.context(() => {
    const split = new SplitText(text.value!, { type: 'words', wordsClass: 'word' })

    // Walk the paragraph's children in order to record which word each image follows.
    const imagesAfter = new Map<number, Element[]>()
    let wordIndex = -1
    Array.from(text.value!.children).forEach((child) => {
      if (child.classList.contains('word')) wordIndex++
      else if (child.classList.contains('inline-img')) {
        imagesAfter.set(wordIndex, [...(imagesAfter.get(wordIndex) ?? []), child])
      }
    })

    gsap.set(split.words, { opacity: 0.3 })
    gsap.set('.inline-img', { scale: 0, opacity: 0 })

    const tl = gsap.timeline({
      scrollTrigger: { trigger: wrapper.value, start: 'top top', end: 'bottom bottom', scrub: true },
    })
    split.words.forEach((word, i) => {
      tl.to(word, { opacity: 1, duration: 1 }, i)
      imagesAfter.get(i)?.forEach((img) => tl.to(img, { scale: 1.4, opacity: 1, duration: 1.5, ease: 'back.out(1.7)' }, i + 0.2))
    })
  }, wrapper.value)
})
onBeforeUnmount(() => ctx?.revert())

const img = (i: number) => projects[i % projects.length]?.texture
</script>

<template>
  <section ref="wrapper" class="wrapper">
    <div class="inner">
      <p ref="text" class="text">
        This is a study build. <img class="inline-img" :src="img(0)" alt=""> It recreates the architecture,
        <img class="inline-img" :src="img(2)" alt=""> the scroll physics and the shader tricks of a WebGL portfolio,
        <img class="inline-img" :src="img(4)" alt=""> written from scratch to learn from. Content, type and colour
        <img class="inline-img" :src="img(6)" alt=""> are placeholders.
      </p>
    </div>
  </section>
</template>

<style scoped>
.wrapper { height: 500vh; }
.inner { position: sticky; top: 0; height: 100vh; display: flex; align-items: center; justify-content: center; padding: var(--grid-margin); }
.text { max-width: 820px; font-size: 40rem; font-weight: 600; line-height: 1.05; text-align: center; text-wrap: balance; }
.text :deep(.word) { display: inline-block; will-change: opacity; }
.inline-img { display: inline-block; width: 36rem; aspect-ratio: 1; object-fit: cover; border-radius: 50%; vertical-align: middle; margin-inline: 6rem; }
@media (max-width: 900px) {
  .text { font-size: 28rem; }
  .inline-img { display: none; }
}
</style>
