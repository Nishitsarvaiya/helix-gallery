<script setup lang="ts">
import type { Project } from '~/data/projects';

/**
 * The dark sheet (--surface) that slides up over the light page. Hero, infos, styleframes.
 * The original shows a muted autoplaying HLS preview here (hls.js + Mux) with a
 * click-to-open full player, and ducks the global volume while it plays.
 * This study uses the still image. The ducking API is in the audio plugin
 * (fadeGlobalVolume) if you add video.
 */
defineProps<{ project: Project }>();
const router = useRouter();
const audio = useAudio();

function close() {
	audio.play('close');
	router.push('/');
}
</script>

<template>
	<article id="project-card" class="card">
		<button class="close" aria-label="Close project" @click="close">✕</button>
		<div class="top">
			<ProjectInfos :project="project" />
			<img
				class="hero"
				:src="project.thumbnail"
				:srcset="project.srcset"
				sizes="(max-width: 900px) 100vw, 170vh"
				:alt="project.title"
				fetchpriority="high"
				decoding="async"
			/>
		</div>
		<ProjectStyleframes :frames="project.styleframes" />
	</article>
</template>

<style scoped>
.card {
	position: relative;
	z-index: 10;
	margin: var(--grid-margin);
	border-radius: 16rem;
	overflow: hidden;
	background: var(--surface);
	color: var(--on-surface);
}
.top {
	display: grid;
	grid-template-columns: 1fr auto;
	align-items: end;
	min-height: calc(100vh - var(--grid-margin) * 2);
}
.hero {
	height: calc(100vh - var(--grid-margin) * 2);
	aspect-ratio: var(--card-aspect);
	object-fit: cover;
}
@media (max-width: 900px) {
	.top {
		grid-template-columns: 1fr;
		min-height: 0;
	}
	.hero {
		order: -1;
		width: 100%;
		height: auto;
	}
}
.close {
	position: absolute;
	/* Below the fixed menu button, which shares this corner. */
	top: 64rem;
	right: 12rem;
	z-index: 50;
	width: 44rem;
	height: 44rem;
	/* squircle (corner-shape) with a full-round fallback, like the chrome buttons */
	border-radius: 9999px;
	corner-shape: squircle;
	background: var(--on-surface);
	color: var(--surface);
	transition: transform 0.2s ease;
}
.close:hover {
	transform: rotate(90deg);
}
</style>
