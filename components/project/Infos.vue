<script setup lang="ts">
import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import type { Project } from '~/data/projects';

/**
 * Title + description reveal line by line when scrolled into view.
 *
 * `gsap.context()` collects every tween/ScrollTrigger created inside it, so
 * `ctx.revert()` on unmount kills them AND restores the original DOM (SplitText
 * un-splits). Without it, page transitions leak ScrollTriggers attached to
 * elements that no longer exist.
 */
const props = defineProps<{ project: Project }>();
const title = ref<HTMLElement | null>(null);
const desc = ref<HTMLElement | null>(null);
let ctx: gsap.Context | null = null;

onMounted(() => {
	ctx = gsap.context(() => {
		if (!title.value || !desc.value) return;
		const lines = [title.value, desc.value].flatMap(
			(el) => new SplitText(el, { type: 'lines', linesClass: 'line', mask: 'lines' }).lines,
		);
		gsap.from(lines, {
			yPercent: 100,
			opacity: 0,
			duration: 0.8,
			ease: 'power3.out',
			stagger: 0.08,
			scrollTrigger: { trigger: title.value, start: 'top 95%', once: true },
		});
	});
});
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
	<div class="infos">
		<h2 ref="title">{{ props.project.title }}</h2>
		<div class="right">
			<p ref="desc">{{ props.project.shortDescription }}</p>
			<span class="year">{{ props.project.year }}</span>
		</div>
	</div>
</template>

<style scoped>
.infos {
	display: flex;
	flex-direction: column;
	gap: 28rem;
	padding: 60rem calc(var(--grid-column) + var(--grid-gutter)) 60rem 48rem;
}
h2 {
	font-size: 72rem;
	font-weight: 600;
	line-height: 0.95;
}
.right {
	display: flex;
	flex-direction: column;
	gap: 24rem;
}
p {
	font-size: 18rem;
	line-height: 1.3;
	max-width: calc(var(--grid-column) * 4 + var(--grid-gutter) * 3);
}
.year {
	font-size: 14rem;
	opacity: 0.5;
}
@media (max-width: 900px) {
	.infos {
		padding: 32rem var(--grid-margin) 40rem;
	}
	h2 {
		font-size: 44rem;
	}
	p {
		max-width: none;
		font-size: 16rem;
	}
}
</style>
