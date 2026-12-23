<script lang="ts">
	import { onMount } from 'svelte';
	import { assets, deleteAssets, loadAssets, saveAsset, type AssetKind } from '../assets.svelte';
	import { t } from '../i18n';
	import type { Lang } from '../registry/types';

	/**
	 * The visitor's saved logo / stamp / signature (roadmap Stage 2.6): use one, save one, or
	 * delete them all. Kept in this browser only (lib/assets.svelte.ts).
	 */
	let {
		lang,
		kinds,
		onuse,
		saving = true
	}: {
		lang: Lang;
		/** Which assets make sense in this tool, in the order shown. */
		kinds: AssetKind[];
		onuse: (kind: AssetKind, file: File) => void;
		/**
		 * Offer "save your…" for what is not saved yet. Off in the page editor, where the person
		 * saves the thing they have just placed (nothing to read before the first signature).
		 */
		saving?: boolean;
	} = $props();

	let error = $state<string | null>(null);
	let status = $state('');
	const any = $derived(kinds.some((k) => assets.saved[k]));

	onMount(loadAssets);

	async function save(kind: AssetKind, el: HTMLInputElement) {
		const f = el.files?.[0];
		el.value = '';
		if (!f) return;
		error = null;
		try {
			await saveAsset(kind, f);
			status = t(lang, 'assets.done');
		} catch (e) {
			error = t(lang, (e as Error).message === 'too-big' ? 'assets.tooBig' : 'assets.notImage');
		}
	}

	async function remove() {
		await deleteAssets();
		status = t(lang, 'assets.deleted');
	}
</script>

{#if assets.ready && assets.ok && (saving || any)}
	<div class="saved" role="group" aria-label={t(lang, 'assets.title')}>
		<span class="label">{t(lang, 'assets.title')}</span>
		{#each kinds as kind (kind)}
			{@const s = assets.saved[kind]}
			{#if s}
				<button class="btn small" type="button" onclick={() => onuse(kind, s.file)}>
					<img src={s.url} alt="" />{t(lang, `assets.use.${kind}`)}
				</button>
			{:else if saving}
				<label class="btn small">
					{t(lang, `assets.save.${kind}`)}
					<input
						class="visually-hidden"
						type="file"
						accept="image/*"
						onchange={(e) => save(kind, e.currentTarget)}
						data-testid="save-{kind}"
					/>
				</label>
			{/if}
		{/each}
		{#if any}
			<button class="btn small" type="button" onclick={remove}>{t(lang, 'assets.delete')}</button>
		{/if}
		<span class="hint">{t(lang, 'assets.hint')}</span>
		{#if error}<span class="err" role="alert">{error}</span>{/if}
		<span class="visually-hidden" aria-live="polite">{status}</span>
	</div>
{/if}

<style>
	.saved {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		padding: 12px 14px;
		border-radius: var(--r-md);
		background: var(--sunk);
		color: var(--ink2);
	}
	.label {
		font-weight: 700;
		font-size: 0.9rem;
	}
	.btn.small {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 40px;
		padding: 0 var(--space-3);
		font-size: 0.88rem;
	}
	label.btn.small:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	img {
		width: 28px;
		height: 28px;
		object-fit: contain;
		background: #fff;
		border-radius: 4px;
	}
	.hint {
		color: var(--muted);
		font-size: 0.8rem;
	}
	.err {
		color: var(--danger, #b42318);
		font-size: 0.85rem;
	}
</style>
