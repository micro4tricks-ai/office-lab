<script lang="ts">
	import { formatSize, t } from '../i18n';
	import { dropPack, getPack, packs, type PackId } from '../packs.svelte';
	import type { Lang } from '../registry/types';
	import Ui from './Ui.svelte';

	/** In place of a tool whose free program is not on the computer yet: what it is, its size, one button. */
	let { lang, id }: { lang: Lang; id: PackId } = $props();
	const pack = $derived(packs.list.find((p) => p.id === id));
	const ratio = $derived(pack?.size ? Math.min(1, pack.done / pack.size) : 0);
	const working = $derived(pack?.state === 'downloading' || pack?.state === 'unpacking');
</script>

{#if pack}
	<section class="card problem pack" data-testid="pack" data-state={pack.state} aria-live="polite">
		<span class="badge big"><Ui name={working ? 'cloud-arrow-down' : 'package'} w="fill" /></span>
		<h2 class="h1">{t(lang, working ? (pack.state === 'unpacking' ? 'pack.unpacking' : 'pack.downloading') : 'pack.needs')}</h2>
		{#if pack.state === 'unsupported'}
			<p>{t(lang, 'pack.unsupported')}</p>
		{:else if working}
			<div class="bar" class:busy={pack.state === 'unpacking'} style="--p:{pack.state === 'unpacking' ? 100 : Math.max(2, ratio * 100)}%"><i></i></div>
			<p>{pack.state === 'unpacking' ? t(lang, 'pack.unpackingHint') : t(lang, 'pack.progress', { done: formatSize(lang, pack.done), size: formatSize(lang, pack.size) })}</p>
			<button class="btn line" type="button" onclick={() => dropPack(id)}>{t(lang, 'tool.cancel')}</button>
		{:else}
			<p>{t(lang, `pack.${id}.why`)}</p>
			{#if pack.state === 'failed'}<p class="errtx" role="alert"><Ui name="warning-circle" w="fill" />{t(lang, `pack.error.${pack.error ?? 'unpack'}`)}</p>{/if}
			<button class="btn big" type="button" onclick={() => getPack(id)}><Ui name="download-simple" />{t(lang, pack.state === 'failed' ? 'pack.again' : 'pack.get', { size: formatSize(lang, pack.size) })}</button>
			<p class="small">{t(lang, 'pack.note', { name: pack.name, unpacked: formatSize(lang, pack.unpacked) })}</p>
		{/if}
	</section>
{/if}

<style>
	.pack .badge {
		color: var(--brand-ink);
		background: var(--brand-tint);
	}
	.pack .bar {
		width: min(420px, 100%);
	}
	.bar.busy i {
		animation: breathe 1.1s ease-in-out infinite alternate;
	}
	@keyframes breathe {
		to {
			opacity: 0.45;
		}
	}
	.small {
		font-size: var(--fs-sm);
		color: var(--muted);
		max-width: 52ch;
	}
</style>
