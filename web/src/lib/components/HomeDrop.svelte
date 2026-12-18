<script lang="ts">
	import { onMount } from 'svelte';
	import { formatSize, t } from '../i18n';
	import type { Lang } from '../registry/types';
	import Icon from './Icon.svelte';

	/**
	 * The homepage's one-line drop area (roadmap Stage 2.1): drop, choose or paste (Ctrl+V) one or
	 * more files. Files stay in memory; nothing is uploaded here.
	 */
	let {
		lang,
		files,
		onfiles,
		onclear
	}: {
		lang: Lang;
		files: File[];
		/** `camera`: the files are photos just taken with the camera button. */
		onfiles: (files: File[], camera?: boolean) => void;
		onclear: () => void;
	} = $props();

	let input: HTMLInputElement;
	let cameraInput: HTMLInputElement;
	let over = $state(false);
	let depth = 0;

	function drop(e: DragEvent) {
		e.preventDefault();
		over = false;
		depth = 0;
		const list = [...(e.dataTransfer?.files ?? [])];
		if (list.length) onfiles(list);
	}

	function picked(el: HTMLInputElement, camera = false) {
		const list = [...(el.files ?? [])];
		el.value = '';
		if (list.length) onfiles(list, camera);
	}

	/** Ctrl+V with files (a screenshot, files copied in the file manager) anywhere on the page. */
	function paste(e: ClipboardEvent) {
		const list = [...(e.clipboardData?.files ?? [])];
		if (!list.length) return; // plain text: leave it to the field it is pasted into
		e.preventDefault();
		onfiles(
			list.map((f, i) =>
				// Pasted screenshots are all called "image.png": give each its own name.
				f.name === 'image.png' && list.length > 1 ? new File([f], `image-${i + 1}.png`, { type: f.type }) : f
			)
		);
	}

	// Files chosen before hydration finished would otherwise be ignored.
	onMount(() => {
		if (input.files?.length) picked(input);
	});
</script>

<svelte:window onpaste={paste} />

<div
	class="zone"
	class:over
	role="region"
	aria-label={t(lang, 'home.drop')}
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
	{#if files.length}
		<p class="files" aria-live="polite">
			<Icon name="file" size={18} />
			{#if files.length === 1}
				<span class="name" dir="auto">{files[0].name}</span>
				<span class="muted">{formatSize(lang, files[0].size)}</span>
			{:else}
				<span class="name">{t(lang, 'home.nFiles', { n: files.length })}</span>
			{/if}
		</p>
		<div class="actions">
			<button class="btn" type="button" onclick={() => input.click()}>{t(lang, 'home.other')}</button>
			<button class="btn" type="button" onclick={onclear}><Icon name="x" size={16} />{t(lang, 'home.clear')}</button>
		</div>
	{:else}
		<p class="title">
			<span class="icon"><Icon name="upload" size={22} /></span>
			{t(lang, 'home.drop')}
		</p>
		<div class="actions">
			<button class="btn btn-primary" type="button" onclick={() => input.click()}>{t(lang, 'drop.pick')}</button>
			<!-- Phones (roadmap Stage 2.4): the rear camera; the photo goes through the same suggestions. -->
			<button class="btn camera" type="button" onclick={() => cameraInput.click()}>
				<Icon name="camera" size={18} />{t(lang, 'home.camera')}
			</button>
		</div>
		<p class="hint">{t(lang, 'home.dropHint')}</p>
	{/if}
	<input
		bind:this={input}
		class="visually-hidden"
		type="file"
		multiple
		tabindex="-1"
		aria-hidden="true"
		onchange={(e) => picked(e.currentTarget)}
		data-testid="home-file-input"
	/>
	<input
		bind:this={cameraInput}
		class="visually-hidden"
		type="file"
		accept="image/*"
		capture="environment"
		tabindex="-1"
		aria-hidden="true"
		onchange={(e) => picked(e.currentTarget, true)}
		data-testid="home-camera-input"
	/>
</div>

<style>
	.zone {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--space-2) var(--space-4);
		min-height: 84px;
		padding: var(--space-3) var(--space-4);
		border: 2px dashed var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		text-align: center;
		transition: border-color 0.15s, background-color 0.15s;
	}
	.zone.over {
		border-color: var(--accent);
		background: var(--accent-soft);
	}
	.title,
	.files {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: 700;
		min-width: 0;
	}
	.icon {
		color: var(--accent);
		display: flex;
	}
	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		max-width: 40ch;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.actions .btn {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}
	.hint,
	.muted {
		color: var(--muted);
		font-size: 0.85rem;
		font-weight: 400;
	}
	.hint {
		flex-basis: 100%;
	}
	@media (min-width: 900px) {
		.hint {
			flex-basis: auto;
		}
	}
	/* The camera button is for phones and tablets (a touch screen without a mouse). */
	.actions .camera {
		display: none;
	}
	@media (pointer: coarse) and (hover: none) {
		.actions .camera {
			display: inline-flex;
		}
	}
	/* Phones: one compact line (no Ctrl+V or dragging there), so the tools stay on the first screen. */
	@media (max-width: 600px) {
		.title {
			display: none;
		}
		.actions {
			flex: 1;
		}
		.actions .btn {
			flex: 1;
			justify-content: center;
		}
		.zone {
			min-height: 0;
			padding: var(--space-2) var(--space-3);
			justify-content: space-between;
			text-align: start;
		}
		.title {
			font-size: 0.9rem;
		}
		.hint {
			display: none;
		}
	}
</style>
