<script setup lang="ts">
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { Project } from '~/data/projects';

/**
 * "Next project" section. It's `position: sticky; bottom: 0` and sits BEHIND the
 * project card (card is z-index 10), so it's revealed as the card scrolls away.
 * There's no pinning JS; CSS sticky does the layering.
 *
 * Three scroll effects, all keyed to the bottom of #project-card:
 *   - the image scrubs from 0.9/50% to 1/100% as the card leaves
 *   - two tags pop in with elastic easing at fixed points, and pop back out
 *     when you scroll back up (onEnter / onLeaveBack restart prebuilt tweens)
 */
const props = defineProps<{ project: Project }>();
const image = ref<HTMLElement | null>(null);
const tagA = ref<HTMLElement | null>(null);
const tagB = ref<HTMLElement | null>(null);
const router = useRouter();
const audio = useAudio();
const { hover } = useDevice();
let ctx: gsap.Context | null = null;

function popTag(el: HTMLElement | null, trigger: Element, start: string) {
	if (!el) return;
	gsap.set(el, { scale: 0.8, opacity: 0 });
	// Build both tweens once, paused. Restarting is cheaper than creating new ones per pass.
	const show = gsap.to(el, { scale: 1, opacity: 1, duration: 0.7, ease: 'elastic.out(1, 0.4)', paused: true });
	const hide = gsap.to(el, { scale: 0.8, opacity: 0, duration: 0.25, ease: 'power2.inOut', paused: true });
	ScrollTrigger.create({ trigger, start, onEnter: () => show.restart(), onLeaveBack: () => hide.restart() });
}

onMounted(() => {
	const card = document.getElementById('project-card');
	if (!card) return;
	ctx = gsap.context(() => {
		gsap.fromTo(
			image.value,
			{ scale: 0.9, opacity: 0.5 },
			{
				scale: 1,
				opacity: 1,
				ease: 'none',
				scrollTrigger: { trigger: card, start: 'bottom 75%', end: 'bottom top', scrub: true },
			},
		);
		popTag(tagB.value, card, 'bottom 50%');
		popTag(tagA.value, card, 'bottom 20%');
	});
});
onBeforeUnmount(() => ctx?.revert());

const path = computed(() => `/projects/${props.project.slug}`);
function go() {
	audio.play('longclick');
	router.push(path.value);
}
</script>

<template>
	<section class="next">
		<NuxtLink to="/" class="back u-link">back to home</NuxtLink>
		<div class="frame">
			<img
				ref="image"
				:src="project.thumbnail"
				:srcset="project.srcset"
				sizes="(max-width: 900px) 88vh, 105vh"
				:alt="project.title"
				loading="lazy"
				decoding="async"
				data-clickable
				@click="go"
			/>
			<span ref="tagA" class="tag tag-a">keep scrolling</span>
			<span ref="tagB" class="tag tag-b">next</span>
			<h4>{{ project.title }}</h4>
		</div>
		<ProjectNextProgress v-if="hover" :path="path" />
	</section>
</template>

<style scoped>
.next {
	position: sticky;
	bottom: 0;
	height: 100vh;
	padding: var(--grid-margin);
	display: flex;
	align-items: center;
	justify-content: center;
}
.back {
	position: absolute;
	top: var(--grid-margin);
	font-size: 14rem;
	opacity: 0.7;
}
.frame {
	position: relative;
}
img {
	height: 62vh;
	aspect-ratio: var(--card-aspect);
	object-fit: cover;
	border-radius: 12rem;
	cursor: pointer;
}
h4 {
	position: absolute;
	left: 50%;
	bottom: -56rem;
	translate: -50% 0;
	font-size: 24rem;
	font-weight: 600;
	white-space: nowrap;
}
.tag {
	position: absolute;
	padding: 8rem 16rem;
	border-radius: 40rem;
	font-weight: 600;
	font-size: 22rem;
}
.tag-a {
	top: -20rem;
	right: -50rem;
	rotate: -8deg;
	background: var(--accent);
	color: var(--on-surface);
}
.tag-b {
	bottom: -20rem;
	left: -50rem;
	rotate: 9deg;
	background: var(--surface);
	color: var(--on-surface);
}
@media (max-width: 900px) {
	img {
		height: 52vh;
	}
	.tag-a {
		display: none;
	}
	.tag-b {
		left: -6rem;
		bottom: auto;
		top: -12rem;
		rotate: -8deg;
		font-size: 16rem;
	}
}
</style>
