<script setup lang="ts">
import { storeToRefs } from 'pinia';
import { gsap } from 'gsap';
import { useContentStore, useHomeViewStore } from '~/stores/ui';
import { useExperienceStore } from '~/stores/experience';
import type { Project } from '~/data/projects';

const { projects } = storeToRefs(useContentStore());
const { mode } = storeToRefs(useHomeViewStore());
const audio = useAudio();
const lenis = useLenis();
const exp = useExperienceStore();

// The cursor image lives in the WebGL scene (experience/CursorPlane.ts) so it can bend.
const cursor = () => exp.experience?.cursor;
function onEnter(p: Project, i: number) {
	audio.play('hover');
	cursor()?.show(p, i);
}
function onLeave() {
	cursor()?.hide();
}
onBeforeUnmount(onLeave);

/**
 * <Transition :css="false"> hands the enter/leave over entirely to GSAP. Vue waits
 * for `done()` before removing the element, so the leave stagger plays fully.
 * The from-state (y -30, scaleY .5) gives the rows a "dropping into place" feel.
 */
function enter(el: Element, done: () => void) {
	gsap.fromTo(
		el.querySelectorAll('.row'),
		{ y: -30, opacity: 0, scaleY: 0.5 },
		{
			y: 0,
			opacity: 1,
			scaleY: 1,
			duration: 0.5,
			ease: 'power3.out',
			stagger: 0.05,
			delay: 0.2,
			onComplete: () => {
				lenis?.value?.resize();
				done();
			},
		},
	);
}
function leave(el: Element, done: () => void) {
	onLeave();
	gsap.to(el.querySelectorAll('.row'), {
		y: 50,
		opacity: 0,
		scaleY: 0.5,
		duration: 0.3,
		ease: 'power3.out',
		stagger: 0.05,
		onComplete: done,
	});
}
</script>

<template>
	<Transition :css="false" @enter="enter" @leave="leave">
		<div v-if="mode === 'list'" class="list">
			<div
				v-for="(p, i) in projects"
				:key="p.slug"
				class="row"
				@mouseenter="onEnter(p, i)"
				@mouseleave="onLeave()"
			>
				<NuxtLink :to="`/projects/${p.slug}`" @click="audio.play('longclick')">{{ p.title }}</NuxtLink>
			</div>
		</div>
	</Transition>
</template>

<style scoped>
.list {
	position: relative;
	min-height: 100vh;
	margin: var(--grid-margin);
	padding-block: calc(20vh - 60rem);
	display: flex;
	flex-direction: column;
	align-items: center;
	text-align: center;
	overflow-x: hidden;
}
.row {
	transform-origin: top center;
}
.row a {
	display: block;
	position: relative;
	z-index: 10;
	font-size: calc((72 / 1920) * 100vw);
	font-weight: 600;
	padding: calc(var(--grid-gutter) / 2) 0;
	transition: opacity 0.3s ease;
}
/* Dim every row except the hovered one, pure CSS with :has(). */
@media (hover: hover) and (pointer: fine) {
	.list:has(a:hover) a:not(:hover) {
		opacity: 0.35;
	}
	.row a:hover {
		transition: none;
	}
}
@media (max-width: 900px) {
	.row a {
		font-size: 40rem;
	}
}
</style>
