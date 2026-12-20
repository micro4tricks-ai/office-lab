<script lang="ts" module>
	import { createRunner } from '../workers/runner.svelte';
	/** One small worker pool for previews, made when the first PDF needs it. */
	let shared: ReturnType<typeof createRunner> | undefined;
</script>

<script lang="ts">
	import { fileIcon } from '../file-icon';
	import { kindOf, ext } from '../suggest';
	import Ui from './Ui.svelte';

	/**
	 * What a file looks like: the first page of a PDF, the picture itself, or a sheet with the
	 * file's kind. `onpages` tells how many pages a PDF has.
	 */
	let { file, width = 240, onpages }: { file: File; width?: number; onpages?: (n: number) => void } = $props();

	const kind = $derived(kindOf(file));
	let src = $state('');

	$effect(() => {
		const f = file;
		const w = width;
		let url = '';
		let gone = false;
		const show = (b: Blob) => {
			if (gone) return;
			url = URL.createObjectURL(b);
			src = url;
		};
		if (kind === 'pdf' && f.size < 60 * 1024 * 1024) {
			shared ??= createRunner();
			f.arrayBuffer()
				.then((b) => shared!.runData('pdf-thumbs', { name: f.name, type: f.type, bytes: new Uint8Array(b) }, { pages: '1', width: w }))
				.then(([sizes, page]) => {
					onpages?.(JSON.parse(new TextDecoder().decode(sizes.bytes)).length);
					show(new Blob([page.bytes as Uint8Array<ArrayBuffer>], { type: page.type }));
				})
				.catch(() => {}); // locked or damaged: the plain sheet stays, the tool says why
		} else if (kind === 'image' && !/^(heic|heif|tiff?|jxl)$/.test(ext(f.name))) show(f);
		return () => {
			gone = true;
			src = '';
			if (url) URL.revokeObjectURL(url);
		};
	});
</script>

<span class="fpre" class:pic={src}>
	{#if src}<img {src} alt="" draggable="false" onerror={() => (src = '')} />
	{:else}<span class="sheet"><Ui name={fileIcon(file)} w="duotone" /><b dir="ltr">{ext(file.name).toUpperCase().slice(0, 5)}</b></span>{/if}
</span>

<style>
	.fpre {
		display: grid;
		place-items: center;
		min-width: 0;
	}
	img {
		display: block;
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
		border-radius: 4px;
		background: repeating-conic-gradient(var(--sunk) 0% 25%, var(--card) 0% 50%) 50% / 16px 16px;
		box-shadow: 0 0 0 1px var(--paper-line), 0 2px 6px rgb(11 26 42 / 0.14);
	}
	.sheet {
		display: grid;
		place-items: center;
		align-content: center;
		gap: 4%;
		width: 100%;
		aspect-ratio: 210 / 297;
		border-radius: 8px;
		background: var(--paper);
		box-shadow: 0 0 0 1px var(--paper-line), 0 2px 6px rgb(11 26 42 / 0.14);
		color: var(--h2, var(--brand));
		overflow: hidden;
	}
	.sheet :global(.ui) {
		width: 46%;
		height: auto;
	}
	.sheet b {
		font-size: clamp(8px, 0.8em, 16px);
		color: #33424e;
	}
</style>
