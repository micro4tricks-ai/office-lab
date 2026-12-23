<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { serverInfo } from '#lib/config.ts';
	import FilePreview from '#lib/components/FilePreview.svelte';
	import Tile from '#lib/components/Tile.svelte';
	import ToolCell from '#lib/components/ToolCell.svelte';
	import Ui from '#lib/components/Ui.svelte';
	import { fileIcon } from '#lib/file-icon.ts';
	import { handOff } from '#lib/handoff.ts';
	import { formatSize, pageCount, t } from '#lib/i18n/index.ts';
	import { forget, loadRecent, recent, recentFile, type Recent } from '#lib/recent.svelte.ts';
	import type { FileData } from '#lib/registry/types.ts';
	import { saveOne } from '#lib/save.ts';
	import { unfinished } from '#lib/scan/unfinished.ts';
	import { settings } from '#lib/settings.svelte.ts';
	import { homeTools } from '#lib/site-config.ts';
	import { kindOf, suggest } from '#lib/suggest.ts';
	import { short, toolUi } from '#lib/tools-ui.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);

	const FILTERS = ['all', 'pdf', 'image', 'sheet', 'doc', 'media'] as const;
	type Filter = (typeof FILTERS)[number];
	let filter = $state<Filter>('all');
	let q = $state('');
	/** The file whose "open with" choices are showing. */
	let chosen = $state<{ entry: Recent; file: File } | null>(null);

	/** The scan on the table, if one was left. */
	let scan = $state<{ pages: number; at: number; thumb: string } | null>(null);
	onMount(() => {
		loadRecent();
		unfinished().then((s) => s && (scan = { ...s, thumb: s.thumb ? URL.createObjectURL(s.thumb) : '' }));
		return () => scan?.thumb && URL.revokeObjectURL(scan.thumb);
	});

	const kind = (r: Recent) => kindOf({ name: r.name, type: r.type } as File);
	const inFilter = (r: Recent) => {
		const k = kind(r);
		return filter === 'all' || k === filter || (filter === 'doc' && ['word', 'text', 'slides', 'ebook'].includes(k));
	};
	const shown = $derived(recent.list.filter((r) => inFilter(r) && r.name.toLowerCase().includes(q.trim().toLowerCase())));

	const locale = $derived(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en');
	const dayOf = (at: number) => new Date(at).toDateString();
	function dayName(at: number) {
		const days = Math.round((new Date(new Date().toDateString()).getTime() - new Date(dayOf(at)).getTime()) / 86_400_000);
		if (days < 2) return t(lang, days < 1 ? 'files.today' : 'files.yesterday');
		return new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(at);
	}
	const time = (at: number) => new Intl.DateTimeFormat(locale, { timeStyle: 'short' }).format(at);
	const days = $derived([...new Set(shown.map((r) => dayOf(r.at)))].map((d) => ({ d, list: shown.filter((r) => dayOf(r.at) === d) })));

	let caps = $state<Set<string>>(new Set());
	onMount(() => serverInfo().then((s) => (caps = s.tools)));
	const next = $derived(chosen ? suggest([chosen.file], homeTools(), { serverTools: caps }).slice(0, 12) : []);
	async function openWith(r: Recent) {
		chosen = { entry: r, file: await recentFile(r) };
	}
	async function save(r: Recent) {
		const f = await recentFile(r);
		const file: FileData = { name: f.name, type: f.type, bytes: new Uint8Array(await f.arrayBuffer()) };
		await saveOne(lang, file);
	}
	function go(id: string, e: MouseEvent) {
		e.preventDefault();
		handOff([chosen!.file]);
		goto(resolve('/[lang]/[tool]', { lang, tool: id }) + '/');
	}
	let dialog = $state<HTMLElement>();
	$effect(() => {
		dialog?.focus();
	});
</script>

<svelte:head><title>{t(lang, 'nav.files')} — {t(lang, 'app.name')}</title></svelte:head>
<svelte:window onkeydown={(e) => e.key === 'Escape' && (chosen = null)} />

<div class="page">
	<header class="phead">
		<h1 class="h1">{t(lang, 'nav.files')}</h1>
		{#if recent.list.length}
			<label class="search"><Ui name="magnifying-glass" /><input type="search" bind:value={q} placeholder={t(lang, 'files.search')} aria-label={t(lang, 'files.search')} /></label>
		{/if}
	</header>

	{#if scan}
		<section class="card resume" data-testid="scan-resume">
			{#if scan.thumb}<img class="rthumb" src={scan.thumb} alt="" />{/if}
			<div class="grow"><strong>{t(lang, 'scan.unfinished')}</strong><div class="muted">{pageCount(lang, scan.pages)}{lang === 'ar' ? '، ' : ', '}{dayName(scan.at)} {time(scan.at)}</div></div>
			<a class="btn" href={resolve('/[lang]/scan', { lang }) + '/'}>{t(lang, 'scan.open')}</a>
		</section>
	{/if}
	{#if recent.list.length}
		<div class="chips kinds" role="group" aria-label={t(lang, 'files.kind')}>
			{#each FILTERS as f (f)}
				<button class="chip" class:on={filter === f} type="button" aria-pressed={filter === f} onclick={() => (filter = f)}>{t(lang, `files.k.${f}`)}</button>
			{/each}
		</div>
		{#each days as day (day.d)}
			<h2 class="day">{dayName(day.list[0].at)}</h2>
			<section class="card frows">
				{#each day.list as r (r.id)}
					<div class="frow" data-testid="my-file">
						{#if toolUi(r.tool)}<Tile id={r.tool} size="s" />{:else}<span class="ftype"><Ui name={fileIcon(r)} w="fill" /></span>{/if}
						<div class="fi"><strong class="fname">{r.name}</strong><small>{[toolUi(r.tool) && short(r.tool, lang), formatSize(lang, r.size), time(r.at)].filter(Boolean).join(lang === 'ar' ? '، ' : ', ')}</small></div>
						<div class="fa">
							<button class="btn soft" type="button" onclick={() => openWith(r)} aria-label="{t(lang, 'files.open')} {r.name}">{t(lang, 'files.open')}</button>
							<button class="iconbtn" type="button" onclick={() => save(r)} aria-label="{t(lang, 'result.download')} {r.name}"><Ui name="floppy-disk" /></button>
							<button class="iconbtn" type="button" onclick={() => forget([r.id])} aria-label={t(lang, 'files.delete', { name: r.name })}><Ui name="trash" /></button>
						</div>
					</div>
				{/each}
			</section>
		{:else}
			<p class="found" role="status">{t(lang, 'files.noMatch')}</p>
		{/each}
		<p class="storage"><Ui name="shield-check" /><span>{t(lang, 'files.note')}</span></p>
	{:else if recent.ready}
		<section class="card empty">
			<span class="dropart"><Ui name="folder-open" w="duotone" /></span>
			<h2 class="h1">{t(lang, 'files.empty')}</h2>
			<p>{t(lang, settings.keepFiles ? 'files.emptyHint' : 'files.off')}</p>
			<a class="btn big" href={resolve('/[lang]', { lang }) + '/'}><Ui name="folder-open" w="fill" />{t(lang, 'files.start')}</a>
		</section>
	{/if}
</div>

{#if chosen}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -- Escape and the button close it too -->
	<div class="scrim" onclick={(e) => e.target === e.currentTarget && (chosen = null)}>
		<div class="dialog wide" role="dialog" aria-modal="true" aria-labelledby="fd" tabindex="-1" bind:this={dialog}>
			<span class="grab"></span>
			<div class="dhead">
				<span class="mini"><FilePreview file={chosen.file} width={120} /></span>
				<div class="grow"><h2 class="dtitle fname" id="fd">{chosen.entry.name}</h2><p class="muted">{formatSize(lang, chosen.entry.size)}</p></div>
				<button class="iconbtn" type="button" onclick={() => (chosen = null)} aria-label={t(lang, 'nav.close')}><Ui name="x" /></button>
			</div>
			{#if next.length}
				<h3 class="sh">{t(lang, 'home.what')}</h3>
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
				<div class="nexttools" onclick={(e) => { const a = (e.target as HTMLElement).closest<HTMLElement>('[data-tool]'); if (a) go(a.dataset.tool!, e); }}>
					{#each next as e (e.id)}<ToolCell id={e.id} {lang} />{/each}
				</div>
			{:else}<p>{t(lang, 'files.noTool')}</p>{/if}
			<div class="dacts"><button class="btn" type="button" onclick={() => save(chosen!.entry)}><Ui name="floppy-disk" w="fill" />{t(lang, 'result.download')}</button></div>
		</div>
	</div>
{/if}

<style>
	.kinds {
		margin-bottom: 4px;
	}
	.rthumb {
		width: 44px;
		max-height: 60px;
		object-fit: cover;
		border-radius: 4px;
		box-shadow: 0 0 0 1px var(--paper-line);
	}
	.mini {
		width: 46px;
		flex: none;
	}
	@media (max-width: 599.98px) {
		.frow {
			flex-wrap: wrap;
		}
		.frow .fi {
			flex: 1 1 60%;
		}
		.frow .fa {
			width: 100%;
			justify-content: flex-end;
		}
		.frow .fa .btn {
			flex: 1;
		}
	}
	.dialog:focus {
		outline: none;
	}
</style>
