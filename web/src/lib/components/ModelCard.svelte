<script lang="ts">
	import { dropModel, getModel, models, type ModelId } from '../ai-models.svelte';
	import { formatSize, t } from '../i18n';
	import type { Lang } from '../registry/types';
	import Ui from './Ui.svelte';

	/** In place of a tool whose AI model is not on the computer yet: what it is, its size, one button. */
	let { lang, id }: { lang: Lang; id: ModelId } = $props();
	const model = $derived(models.list.find((m) => m.id === id));
	const working = $derived(model?.state === 'downloading');
</script>

{#if model}
	<section class="card problem model" data-testid="model" data-state={model.state} aria-live="polite">
		<span class="badge big"><Ui name="cloud-arrow-down" w="fill" /></span>
		<h2 class="h1">{t(lang, working ? 'model.downloading' : 'tool.modelTitle')}</h2>
		{#if working}
			<div class="bar" style="--p:{Math.max(2, (100 * model.done) / model.size)}%"><i></i></div>
			<p>{t(lang, 'pack.progress', { done: formatSize(lang, model.done), size: formatSize(lang, model.size) })}</p>
			<button class="btn line" type="button" onclick={() => dropModel(id)}>{t(lang, 'tool.cancel')}</button>
		{:else}
			<p>{t(lang, `model.${id}.why`)}</p>
			{#if model.state === 'failed'}<p class="errtx" role="alert"><Ui name="warning-circle" w="fill" />{t(lang, `pack.error.${model.error ?? 'network'}`)}</p>{/if}
			<button class="btn big" type="button" onclick={() => getModel(id)}><Ui name="download-simple" />{t(lang, model.state === 'failed' ? 'pack.again' : 'pack.get', { size: formatSize(lang, model.size) })}</button>
			<p class="small">{t(lang, 'model.note', { size: formatSize(lang, model.size) })}</p>
		{/if}
	</section>
{/if}

<style>
	.model .badge {
		color: var(--brand-ink);
		background: var(--brand-tint);
	}
	.model .bar {
		width: min(420px, 100%);
	}
	.small {
		font-size: var(--fs-sm);
		color: var(--muted);
		max-width: 52ch;
	}
</style>
