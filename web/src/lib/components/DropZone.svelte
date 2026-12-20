<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '../i18n';
	import type { Lang } from '../registry/types';
	import Tile from './Tile.svelte';
	import Ui from './Ui.svelte';

	/** The empty state of a file tool: one inviting place to drop or choose files. */
	let {
		lang,
		id,
		accept,
		formats,
		maxMB,
		multiple = true,
		onfiles
	}: {
		lang: Lang;
		/** The tool whose icon is shown. */
		id?: string;
		accept: string;
		formats: string;
		maxMB: number;
		multiple?: boolean;
		onfiles: (files: File[]) => void;
	} = $props();

	let input: HTMLInputElement;
	let over = $state(false);
	let depth = 0;

	function drop(e: DragEvent) {
		e.preventDefault();
		over = false;
		depth = 0;
		const files = [...(e.dataTransfer?.files ?? [])];
		if (files.length) onfiles(multiple ? files : files.slice(0, 1));
	}

	// Files chosen before hydration finished would otherwise be ignored.
	onMount(() => {
		if (input.files?.length) picked();
	});

	function picked() {
		const files = [...(input.files ?? [])];
		input.value = '';
		if (files.length) onfiles(files);
	}
</script>

<div
	class="pick"
	class:over
	role="region"
	aria-label={t(lang, 'drop.title')}
	ondragenter={(e) => {
		e.preventDefault();
		depth++;
		over = true;
	}}
	ondragover={(e) => e.preventDefault()}
	ondragleave={() => {
		if (--depth <= 0) over = false;
	}}
	ondrop={drop}
>
	{#if id}<Tile {id} size="xl" />{/if}
	<p class="h1">{t(lang, multiple ? 'drop.titleMany' : 'drop.title')}</p>
	<p class="muted">{t(lang, 'drop.or')}</p>
	<button class="btn act big" type="button" onclick={() => input.click()}><Ui name="folder-open" w="fill" />{t(lang, multiple ? 'drop.pick' : 'drop.pickOne')}</button>
	<p class="help">{t(lang, 'drop.accepts', { formats, mb: maxMB })}</p>
	<input bind:this={input} class="visually-hidden" type="file" tabindex="-1" aria-hidden="true" {accept} {multiple} onchange={picked} data-testid="file-input" />
</div>

<style>
	.over {
		border-style: solid;
		background: var(--h-soft, var(--brand-tint));
	}
	.help {
		max-width: 52ch;
	}
	.btn:not(:global(.hue) .btn) {
		background: var(--brand);
		color: var(--on-brand);
	}
</style>
