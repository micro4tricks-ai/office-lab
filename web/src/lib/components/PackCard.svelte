<script lang="ts">
	import { formatSize, t } from '../i18n';
	import { dropPack, getPack, packs, type PackId } from '../packs.svelte';
	import type { Lang } from '../registry/types';
	import Ui from './Ui.svelte';

	/** In place of a tool whose free program is not on the computer yet: what it is, its size, one button. */
	/** `slim`: one row above a tool that can already take its file. */
	let { lang, id, slim = false }: { lang: Lang; id: PackId; slim?: boolean } = $props();
	const pack = $derived(packs.list.find((p) => p.id === id));
	const ratio = $derived(pack?.size ? Math.min(1, pack.done / pack.size) : 0);
	const working = $derived(pack?.state === 'downloading' || pack?.state === 'unpacking');
</script>

{#if pack && slim}
	<section class="card packrow" data-testid="pack" data-state={pack.state} aria-live="polite">
		<span class="badge"><Ui name={working ? 'cloud-arrow-down' : 'package'} w="fill" /></span>
		<div class="grow">
			<strong>{t(lang, working ? (pack.state === 'unpacking' ? 'pack.unpacking' : 'pack.downloading') : 'pack.needs')}</strong>
			{#if pack.state === 'unsupported'}
				<small>{t(lang, 'pack.unsupported')}</small>
			{:else if working}
				<div class="bar" class:busy={pack.state === 'unpacking'} style="--p:{pack.state === 'unpacking' ? 100 : Math.max(2, ratio * 100)}%"><i></i></div>
				<small>{pack.state === 'unpacking' ? t(lang, 'pack.unpackingHint') : t(lang, 'pack.progress', { done: formatSize(lang, pack.done), size: formatSize(lang, pack.size) })}</small>
			{:else}
				<small>{t(lang, 'pack.slim', { unpacked: formatSize(lang, pack.unpacked) })}</small>
				{#if pack.state === 'failed'}<small class="errtx" role="alert">{t(lang, `pack.error.${pack.error ?? 'unpack'}`)}</small>{/if}
			{/if}
		</div>
		{#if working}
			<button class="btn line" type="button" onclick={() => dropPack(id)}>{t(lang, 'tool.cancel')}</button>
		{:else if pack.state !== 'unsupported'}
			<button class="btn" type="button" onclick={() => getPack(id)}><Ui name="download-simple" />{t(lang, pack.state === 'failed' ? 'pack.again' : 'pack.get', { size: formatSize(lang, pack.size) })}</button>
		{/if}
	</section>
{:else if pack}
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
	.packrow {
		display: flex;
		align-items: center;
		gap: 14px;
		flex-wrap: wrap;
		padding: 12px 16px;
	}
	.packrow .badge {
		color: var(--brand-ink);
		background: var(--brand-tint);
		flex: none;
	}
	.packrow .grow {
		display: grid;
		gap: 4px;
		min-width: min(260px, 100%);
	}
	.packrow small {
		color: var(--muted);
		font-size: var(--fs-sm);
	}
	.packrow .bar {
		width: min(420px, 100%);
	}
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
