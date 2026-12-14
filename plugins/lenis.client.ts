import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { shallowRef } from 'vue';

/**
 * Smooth scroll for the DOM pages (list view, project pages, about).
 * The spiral doesn't use this at all: it has its own scroll model in Controls.ts.
 *
 * The important bit is WHO drives Lenis: `autoRaf: false` plus `gsap.ticker`.
 * Lenis and every GSAP/ScrollTrigger animation then advance in the SAME frame,
 * in a known order, so scroll-linked tweens never lag one frame behind the scroll
 * position (the classic "jittery ScrollTrigger + smooth scroll" bug).
 *
 * `lagSmoothing(0)`: by default GSAP pretends less time passed after a hitch.
 * Lenis needs real time, otherwise scroll would slow down after a hiccup.
 *
 * Note: the original also sets a ScrollTrigger.scrollerProxy on <body>. Lenis
 * scrolls the window natively, so ScrollTrigger reads it correctly without
 * one. It's left out here.
 */
export default defineNuxtPlugin((nuxtApp) => {
  gsap.registerPlugin(ScrollTrigger, SplitText);

  const lenis = new Lenis({
    wheelMultiplier: 0.8,
    duration: 1,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), // expo out
    gestureOrientation: 'vertical',
    autoRaf: false,
    autoResize: true,
  });

  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  // Page content changes size after a route change; recompute trigger positions.
  nuxtApp.hook('page:finish', () => ScrollTrigger.refresh());

  return { provide: { lenis: shallowRef(lenis) } };
});
