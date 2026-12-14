<script setup lang="ts">
import { useContentStore } from '~/stores/ui';

/**
 * Infinite thumbnail strip. PURE CSS: no JS, no rAF.
 *
 * Two identical tracks sit side by side, and each animates `translate: 0 -> -100%`
 * linearly. When a track has moved exactly its own width, the second one is
 * where the first started, so the loop is seamless. CSS animations on
 * `translate` run on the compositor thread and keep going even when the main
 * thread is busy.
 *
 * Varying heights + bottom margins per `i % 4` gives the uneven skyline.
 */
const { projects } = useContentStore();
const audio = useAudio();
const router = useRouter();
function open(slug: string) {
	audio.play('longclick');
	router.push(`/projects/${slug}`);
}
</script>

<template>
	<section class="marquee">
		<div v-for="copy in 2" :key="copy" class="track" :aria-hidden="copy === 2">
			<button v-for="(p, i) in projects" :key="p.slug" class="thumb" :class="`v${i % 4}`" @click="open(p.slug)">
				<img :src="p.medium" :alt="p.title" loading="lazy" decoding="async" />
				<span class="overlay"><span>view project</span></span>
			</button>
		</div>
	</section>
</template>

<style scoped>
.marquee {
	display: flex;
	overflow: hidden;
	width: 100vw;
	padding-block: var(--grid-margin);
}
.track {
	display: flex;
	align-items: flex-end;
	gap: var(--grid-gutter);
	padding-right: var(--grid-gutter);
	animation: scroll 40s linear infinite;
}
.marquee:hover .track {
	animation-play-state: paused;
}
@keyframes scroll {
	to {
		translate: -100% 0;
	}
}
.thumb {
	position: relative;
	flex: none;
	aspect-ratio: var(--card-aspect);
	border-radius: 12rem;
	overflow: hidden;
}
.thumb img {
	width: 100%;
	height: 100%;
	object-fit: cover;
	transition: transform 0.3s ease;
}
.v0 {
	height: 300rem;
	margin-bottom: 20rem;
}
.v1 {
	height: 220rem;
	margin-bottom: 40rem;
}
.v2 {
	height: 360rem;
}
.v3 {
	height: 240rem;
	margin-bottom: 60rem;
}
.overlay {
	position: absolute;
	inset: 0;
	display: grid;
	place-items: center;
	background: #0007; /* darkens the PHOTO, not the page: black in both themes on purpose */
	opacity: 0;
	transition: opacity 0.3s ease;
}
.overlay span {
	background: var(--accent);
	color: var(--on-surface);
	padding: 8rem 16rem;
	border-radius: 40rem;
	font-weight: 600;
	transform: scale(0.5);
	transition: transform 0.4s var(--ease-spring);
}
@media (hover: hover) and (pointer: fine) {
	.thumb:hover img {
		transform: scale(1.05);
	}
	.thumb:hover .overlay {
		opacity: 1;
	}
	.thumb:hover .overlay span {
		transform: scale(1);
	}
}
</style>
