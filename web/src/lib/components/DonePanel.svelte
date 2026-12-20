<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { serverInfo } from '../config';
	import { handOff } from '../handoff';
	import { formatSize, t } from '../i18n';
	import type { FileData, Lang, Tool } from '../registry/types';
	import { canShare, saveAll, saveOne, share } from '../save';
	import { homeTools } from '../site-config';
	import { suggest } from '../suggest';
	import CopyButton from '../widgets/CopyButton.svelte';
	import { sizeAfter, sizeBefore, textOf, type Item } from './ResultList.svelte';
	import ToolCell from './ToolCell.svelte';
	import Ui from './Ui.svelte';

	/** The end of a job: what came out, how much smaller it is, and what to do with it next. */
	let { lang, item, tool }: { lang: Lang; item: Item; tool: Tool } = $props();

	const one = $derived(item.outputs.length === 1 ? item.outputs[0] : null);
	const text = $derived(textOf(item));
	const before = $derived(sizeBefore(item));
	const after = $derived(sizeAfter(item));
	const pct = $derived(before ? Math.round((1 - after / before) * 100) : 0);
	/** The bars are about size, so they show only where a smaller file is the point or the result. */
	const bars = $derived(!!one && pct > 0);
	const notes = $derived([...new Set(item.outputs.flatMap((o) => (o.note ? [o.note] : [])))]);

	let caps = $state<Set<string>>(new Set());
	onMount(() => serverInfo().then((s) => (caps = s.tools)));
	const asFile = (o: FileData) => new File([o.bytes as Uint8Array<ArrayBuffer>], o.name, { type: o.type });
	const files = $derived(item.outputs.map(asFile));
	const next = $derived(suggest(files, homeTools(), { serverTools: caps }).filter((e) => e.id !== tool.id).slice(0, 8));

	function go(id: string, e: MouseEvent) {
		e.preventDefault();
		handOff(files);
		goto(resolve('/[lang]/[tool]', { lang, tool: id }) + '/');
	}
</script>

<div class="done" data-status="done">
	<div class="okhead">
		<span class="okmark"><Ui name="check" w="bold" /></span>
		<div class="grow">
			<h2 class="h1">{t(lang, one ? 'done.one' : 'done.many', { n: item.outputs.length })}</h2>
			<span class="muted">{#if one}<bdi class="fname">{one.name}</bdi>{lang === 'ar' ? '، ' : ', '}{/if}{formatSize(lang, after)}</span>
		</div>
	</div>

	{#if bars}
		<div class="bars" role="img" aria-label="{t(lang, 'result.before')} {formatSize(lang, before)}، {t(lang, 'result.after')} {formatSize(lang, after)}">
			<span class="bl">{t(lang, 'result.before')}</span><span class="bt" style="--w:100%"><i></i></span><span class="bv">{formatSize(lang, before)}</span>
			<span class="bl">{t(lang, 'result.after')}</span><span class="bt after" style="--w:{Math.max(2, 100 - pct)}%"><i></i></span><span class="bv">{formatSize(lang, after)}</span>
			<span class="saved"><Ui name="arrow-down" w="bold" /><span>{t(lang, 'done.smaller', { pct, size: formatSize(lang, before - after) })}</span></span>
		</div>
	{/if}
	{#each notes as n (n)}
		<div class="note"><Ui name="info" w="fill" /><p class="ntx">{t(lang, `note.${n}`)}</p></div>
	{/each}

	{#if text !== null}
		<div class="text-out">
			<textarea readonly dir="auto" rows={Math.min(14, Math.max(4, text.split('\n').length + 1))} aria-label={t(lang, 'result.text')} data-testid="result-text">{text}</textarea>
		</div>
	{/if}

	<div class="acts">
		{#if one}
			<button class="btn act big" type="button" onclick={() => saveOne(lang, one)} aria-label="{t(lang, 'result.download')} {one.name}"><Ui name="floppy-disk" w="fill" />{t(lang, 'result.download')}</button>
		{:else}
			<button class="btn act big" type="button" onclick={() => saveAll(lang, item.outputs)}><Ui name="floppy-disk" w="fill" />{t(lang, 'result.downloadAll')}</button>
		{/if}
		{#if canShare(item.outputs)}
			<button class="btn line big" type="button" onclick={() => share(item.outputs)}><Ui name="share-network" />{t(lang, 'result.share')}</button>
		{/if}
		{#if text !== null}<CopyButton {lang} {text} />{/if}
	</div>

	{#if !one}
		<div class="chips">
			{#each item.outputs as out (out.name)}
				<button class="chip" type="button" onclick={() => saveOne(lang, out)} aria-label="{t(lang, 'result.download')} {out.name}">
					<Ui name="download-simple" /><span class="fname">{out.name}</span><span class="muted">{formatSize(lang, out.bytes.byteLength)}</span>
				</button>
			{/each}
		</div>
	{/if}

	{#if next.length}
		<div>
			<h3 class="sh">{t(lang, one ? 'done.next' : 'done.nextMany')}</h3>
			<!-- A plain link would open the tool empty: the click hands the result over. -->
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div class="nexttools" onclick={(e) => { const a = (e.target as HTMLElement).closest<HTMLElement>('[data-tool]'); if (a) go(a.dataset.tool!, e); }}>
				{#each next as e (e.id)}<ToolCell id={e.id} {lang} />{/each}
			</div>
		</div>
	{/if}
</div>

<style>
	.done {
		justify-content: safe center;
	}
	textarea {
		width: 100%;
		resize: vertical;
		padding: 14px;
		font: inherit;
		line-height: 1.8;
		color: var(--ink);
		background: var(--h-tint, var(--sunk));
		border: 0;
		border-radius: var(--r-md);
	}
	.acts :global(.btn:not(.act):not(.line)) {
		min-height: 54px;
	}
	.chip {
		max-width: 100%;
		font-size: var(--fs-sm);
	}
</style>
