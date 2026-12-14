<script setup lang="ts">
import { gsap } from 'gsap';

/**
 * Frames zigzag left/right and scale up from 0.5 as they enter. The inner <img>
 * starts at 1.5 and settles to 1 slightly slower than its frame (1.1s vs 0.9s),
 * which gives a parallax "settling into the window" feel with no scroll scrub.
 * Initial state lives in CSS (no flash of unanimated frames before JS runs).
 */
defineProps<{ frames: string[] }>();
const items = ref<HTMLElement[]>([]);
let ctx: gsap.Context | null = null;

onMounted(() => {
	ctx = gsap.context(() => {
		items.value.forEach((frame) => {
			gsap.timeline({ scrollTrigger: { trigger: frame, start: 'top 85%', once: true } })
				.to(frame, { scale: 1, opacity: 1, duration: 0.9, ease: 'power3.out' }, 0)
				.to(frame.querySelector('img'), { scale: 1, duration: 1.1, ease: 'power3.out' }, 0);
		});
	});
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
	<div class="frames">
		<div v-for="(src, i) in frames" :key="src" ref="items" class="frame">
			<img :src="src" :alt="`Styleframe ${i + 1}`" loading="lazy" decoding="async" />
		</div>
	</div>
</template>

<style scoped>
.frames {
	display: flex;
	flex-direction: column;
	gap: 32rem;
	padding: 60rem calc(var(--grid-column) + var(--grid-gutter)) calc(var(--grid-column) + var(--grid-gutter));
}
.frame {
	width: calc(var(--grid-column) * 4 + var(--grid-gutter) * 3);
	aspect-ratio: var(--card-aspect);
	border-radius: var(--radius);
	overflow: hidden;
	opacity: 0;
	transform: scale(0.5);
	will-change: transform, opacity;
}
.frame:nth-child(3n + 2) {
	align-self: center;
}
.frame:nth-child(3n) {
	align-self: flex-end;
}
img {
	width: 100%;
	height: 100%;
	object-fit: cover;
	transform: scale(1.5);
	will-change: transform;
}
@media (max-width: 900px) {
	.frames {
		gap: 24rem;
		padding: 24rem var(--grid-margin);
	}
	.frame {
		width: 100%;
	}
}
</style>
