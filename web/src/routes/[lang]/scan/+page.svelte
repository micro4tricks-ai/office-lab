<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Ui from '#lib/components/Ui.svelte';
	import { handOff } from '#lib/handoff.ts';
	import { t } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	/** Until the full scanner (roadmap Stage 2): photos from the camera or the gallery, into one PDF. */
	let { data }: PageProps = $props();
	const lang = $derived(data.lang);
	let camera: HTMLInputElement;
	let gallery: HTMLInputElement;

	function go(el: HTMLInputElement) {
		const files = [...(el.files ?? [])];
		el.value = '';
		if (!files.length) return;
		handOff(files);
		goto(resolve('/[lang]/[tool]', { lang, tool: 'image-to-pdf' }) + '/');
	}
</script>

<svelte:head><title>{t(lang, 'nav.scan')} — {t(lang, 'app.name')}</title></svelte:head>

<div class="page">
	<header class="phead"><h1 class="h1">{t(lang, 'nav.scan')}</h1></header>
	<section class="card empty">
		<span class="dropart"><Ui name="scan" w="duotone" /></span>
		<h2 class="h1">{t(lang, 'scan.title')}</h2>
		<p>{t(lang, 'scan.text')}</p>
		<div class="both">
			<button class="btn big shoot" type="button" onclick={() => camera.click()}><Ui name="camera" w="fill" />{t(lang, 'scan.camera')}</button>
			<button class="btn big line" type="button" onclick={() => gallery.click()}><Ui name="images" />{t(lang, 'scan.gallery')}</button>
		</div>
		<input bind:this={camera} class="visually-hidden" type="file" accept="image/*" capture="environment" tabindex="-1" aria-hidden="true" onchange={(e) => go(e.currentTarget)} />
		<input bind:this={gallery} class="visually-hidden" type="file" accept="image/*" multiple tabindex="-1" aria-hidden="true" onchange={(e) => go(e.currentTarget)} data-testid="scan-input" />
	</section>
</div>

<style>
	.both {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 12px;
		margin-top: 8px;
	}
	.shoot {
		display: none;
	}
	@media (pointer: coarse) and (hover: none) {
		.shoot {
			display: inline-flex;
		}
	}
</style>
