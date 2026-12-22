<script lang="ts">
	import { onMount, tick } from 'svelte';
	import FilePreview from '#lib/components/FilePreview.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import Tile from '#lib/components/Tile.svelte';
	import ToolCell from '#lib/components/ToolCell.svelte';
	import Logo from '#lib/components/Logo.svelte';
	import Ui, { type IconName } from '#lib/components/Ui.svelte';
	import { serverInfo } from '#lib/config.ts';
	import { handOff } from '#lib/handoff.ts';
	import { formatSize, t } from '#lib/i18n/index.ts';
	import { packShelves } from '#lib/pack.ts';
	import { IS_APP, platform } from '#lib/platform/index.ts';
	import { resolve } from '$app/paths';
	import { pageEntry, search as searchIn, toolEntry, type Entry } from '#lib/search-text.ts';
	import { search } from '#lib/search.svelte.ts';
	import { absolute, BASE as base } from '#lib/seo.ts';
	import { BUNDLED, homeTools, siteConfig, type SiteConfig } from '#lib/site-config.ts';
	import { reportNoResult } from '#lib/stats.ts';
	import { ext, kindOf, suggest } from '#lib/suggest.ts';
	import { GROUPS, MOST_USED, TABS } from '#lib/tools-ui.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);

	const ICONS: Record<string, IconName> = {
		all: 'squares-four', pdf: 'file-pdf', image: 'image', data: 'table', document: 'file-text',
		ocr: 'scan', office: 'briefcase', files: 'folder-simple', media: 'film-strip', ebook: 'book-open'
	};

	let active = $state('all');
	let caps = $state(new Set<string>());
	/** Files given here (drop, choose, paste, camera): kept in memory only. */
	let given = $state<File[]>([]);
	let fromCamera = $state(false);
	// Which tools are switched on comes from the site config (the dashboard, server version only).
	let cfg = $state<SiteConfig>(BUNDLED);
	let android = $state(false);
	let mac = $state(false);

	let fileInput: HTMLInputElement;
	let cameraInput: HTMLInputElement;
	let box: HTMLInputElement;
	let tabs: HTMLElement;
	let over = $state(false);
	let depth = 0;

	onMount(async () => {
		android = platform() === 'android';
		mac = navigator.userAgent.includes('Mac');
		if (fileInput.files?.length) picked(fileInput); // chosen before the scripts ran
		// With a keyboard, search is where typing lands: no Tab stops to cross first. Not on a
		// touch screen, where focusing the box would open the on-screen keyboard over the page.
		if (!android && matchMedia('(hover: hover) and (pointer: fine)').matches && document.activeElement === document.body) {
			box.focus({ preventScroll: true });
		}
		const [s, live] = await Promise.all([serverInfo(), siteConfig()]);
		caps = s.tools;
		cfg = live;
	});

	const shown = $derived(homeTools(cfg));
	const on = $derived(new Map(shown.map((e) => [e.id, e])));
	const usable = (id: string) => on.get(id)!.runsOn === 'device' || caps.has(id);

	const q = $derived(search.q.trim());
	/** Search finds the other screens too, and the tools people use most come first. */
	const PAGES: { id: string; path: '/[lang]/scan' | '/[lang]/files' | '/[lang]/pipelines' | '/[lang]/settings'; icon: IconName; key: 'scan' | 'files' | 'chains' | 'settings' }[] = [
		{ id: 'scan', path: '/[lang]/scan', icon: 'scan', key: 'scan' },
		{ id: 'files', path: '/[lang]/files', icon: 'folder-simple', key: 'files' },
		{ id: 'pipelines', path: '/[lang]/pipelines', icon: 'flow-arrow', key: 'chains' },
		{ id: 'settings', path: '/[lang]/settings', icon: 'gear-six', key: 'settings' }
	];
	const LABELS = new Map(GROUPS.flatMap((g) => g.tools.map((x) => [x.id, `${x.ar} ${x.en}`] as const)));
	const COMMON = new Map(MOST_USED.map((m, i) => [m.id, i]));
	type Found = { page: (typeof PAGES)[number]; entry: Entry } | { tool: (typeof shown)[number]; entry: Entry };
	const searchable = $derived<Found[]>([
		...PAGES.map((page) => ({ page, entry: pageEntry(page.id, `${t('ar', `nav.${page.key}`)} ${t('en', `nav.${page.key}`)}`) })),
		...[...shown].sort((a, b) => (COMMON.get(a.id) ?? 99) - (COMMON.get(b.id) ?? 99)).map((tool) => ({ tool, entry: toolEntry(tool, LABELS.get(tool.id)) }))
	]);
	const result = $derived(q ? searchIn(searchable, (x) => x.entry, q) : { named: [], near: [] });
	const pagesFound = $derived([...result.named, ...result.near].flatMap((x) => ('page' in x ? [x.page] : [])));
	const toolsOf = (list: Found[]) => list.flatMap((x) => ('tool' in x ? [x.tool] : []));
	/** Tools whose name says it come first, with their description; the rest follow as icons. */
	const hits = $derived(toolsOf(result.named).slice(0, 8));
	const near = $derived([...toolsOf(result.named).slice(8), ...toolsOf(result.near)]);
	const found = $derived([...pagesFound, ...hits, ...near]);
	// A search that finds nothing is reported (server version only), once it has settled.
	$effect(() => {
		if (found.length || q.length < 2) return;
		const timer = setTimeout(() => reportNoResult(q), 1500);
		return () => clearTimeout(timer);
	});

	const suggestions = $derived(suggest(given, shown, { serverTools: caps, camera: fromCamera }));
	const types = $derived([...new Set(given.map((f) => (ext(f.name) || f.type || '?').toUpperCase()))].join(lang === 'ar' ? '، ' : ', '));
	const unknown = $derived(given.length > 0 && given.every((f) => kindOf(f) === 'other'));

	/** With files given, the best few lead and the shelves keep only the other tools that take them. */
	const LEAD = 12;
	const rest = $derived(new Set(suggestions.slice(LEAD).map((e) => e.id)));
	const groups = $derived(
		GROUPS.filter((g) => active === 'all' || g.category === active)
			.map((g) => ({ ...g, tools: g.tools.filter((x) => on.has(x.id) && usable(x.id) && (!given.length || rest.has(x.id))) }))
			.filter((g) => g.tools.length)
	);
	/** Tools that need an engine this device doesn't have: together at the end, never a broken button. */
	const missing = $derived(
		given.length ? [] : GROUPS.filter((g) => active === 'all' || g.category === active).flatMap((g) => g.tools.filter((x) => on.has(x.id) && !usable(x.id)))
	);
	const count = $derived(groups.reduce((n, g) => n + g.tools.length, 0) + missing.length);

	function give(files: File[], camera = false) {
		if (!files.length) return;
		given = files;
		fromCamera = camera;
		search.q = '';
	}
	function picked(el: HTMLInputElement, camera = false) {
		const list = [...(el.files ?? [])];
		el.value = '';
		give(list, camera);
	}
	/** Ctrl+V with files (a screenshot, files copied in the file manager) anywhere on the page. */
	function paste(e: ClipboardEvent) {
		const list = [...(e.clipboardData?.files ?? [])];
		if (!list.length) return; // plain text: leave it to the field it is pasted into
		e.preventDefault();
		// Pasted screenshots are all called "image.png": give each its own name.
		give(list.map((f, i) => (f.name === 'image.png' && list.length > 1 ? new File([f], `image-${i + 1}.png`, { type: f.type }) : f)));
	}
	/** Ctrl+K or "/" jumps to the search box (unless you are typing somewhere already). */
	function keys(e: KeyboardEvent) {
		const k = (e.ctrlKey || e.metaKey) && e.code === 'KeyK';
		if (!k) {
			if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
			// Already in the empty search box: the shortcut has nothing to do, and must not type a slash.
			if (e.target === box && !box.value) return e.preventDefault();
			if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
		}
		e.preventDefault();
		box.focus();
		box.select();
	}
	async function pickTab(id: string) {
		active = id;
		await tick();
		tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
	}
	const more = () => tabs.scrollBy({ left: (lang === 'ar' ? -1 : 1) * tabs.clientWidth * 0.7, behavior: 'smooth' });
	const at = (id: string) => resolve('/[lang]/[tool]', { lang, tool: id }) + '/';
</script>

<svelte:window
	onpaste={paste}
	onkeydown={keys}
	ondragenter={(e) => {
		if (!e.dataTransfer?.types.includes('Files')) return;
		depth++;
		over = true;
	}}
	ondragover={(e) => e.preventDefault()}
	ondragleave={() => {
		if (--depth <= 0) over = false;
	}}
	ondrop={(e) => {
		e.preventDefault();
		over = false;
		depth = 0;
		give([...(e.dataTransfer?.files ?? [])]);
	}}
/>

<Seo
	{lang}
	title={t(lang, 'app.name')}
	desc={t(lang, 'app.description')}
	path=""
	data={{
		'@context': 'https://schema.org',
		'@type': 'WebSite',
		name: t(lang, 'app.name'),
		alternateName: lang === 'ar' ? 'Rozma' : 'روزمة',
		description: t(lang, 'app.description'),
		inLanguage: lang,
		url: absolute(`${base}/${lang}/`)
	}}
/>

<div class="page home" class:over {@attach packShelves}>
	<h1 class="visually-hidden">{t(lang, 'app.name')}</h1>
	<div class="homehead">
		<header class="top">
			<a class="brand mob" href={resolve('/[lang]', { lang }) + '/'} aria-label={t(lang, 'app.name')}>
				<Logo /><span class="bname">{t(lang, 'app.name')}</span>
			</a>
			<div class="search" role="search">
				<Ui name="magnifying-glass" />
				<label class="visually-hidden" for="q">{t(lang, 'search.label')}</label>
				<input id="q" type="search" bind:this={box} bind:value={search.q} placeholder={t(lang, 'search.placeholder')} autocomplete="off" enterkeyhint="search" aria-keyshortcuts="/ Control+K" />
				{#if search.q}
					<button class="iconbtn sm" type="button" onclick={() => ((search.q = ''), box.focus())} aria-label={t(lang, 'search.clear')}><Ui name="x" /></button>
				{:else}<kbd>{mac ? '⌘' : 'Ctrl'} K</kbd>{/if}
			</div>
			<button class="iconbtn on-card camera" type="button" onclick={() => cameraInput.click()} aria-label={t(lang, 'home.camera')}><Ui name="camera" /></button>
			<button class="btn openbtn" type="button" onclick={() => fileInput.click()} aria-label={t(lang, 'home.open')}><Ui name="folder-open" w="fill" /><span>{t(lang, 'home.open')}</span></button>
		</header>
		<div class="tabswrap">
			<div class="tabs" role="group" aria-label={t(lang, 'cat.filter')} bind:this={tabs}>
				{#each TABS as c (c.id)}
					<button class="tab" class:on={active === c.id} type="button" aria-pressed={active === c.id} onclick={() => pickTab(c.id)}>
						<Ui name={ICONS[c.id]} w={active === c.id ? 'fill' : 'regular'} /><span>{c[lang]}</span>
					</button>
				{/each}
			</div>
			<div class="tabsmore"><button class="iconbtn" type="button" onclick={more} aria-label={t(lang, 'cat.more')}><Ui name={lang === 'ar' ? 'caret-left' : 'caret-right'} w="bold" /></button></div>
		</div>
	</div>

	<input bind:this={fileInput} class="visually-hidden" type="file" multiple tabindex="-1" aria-hidden="true" onchange={(e) => picked(e.currentTarget)} data-testid="home-file-input" />
	<input bind:this={cameraInput} class="visually-hidden" type="file" accept="image/*" capture="environment" tabindex="-1" aria-hidden="true" onchange={(e) => picked(e.currentTarget, true)} data-testid="home-camera-input" />

	{#if q}
		{#if found.length}
			{#if hits.length || pagesFound.length}
				<p class="found" role="status">{t(lang, 'search.hits', { n: hits.length + pagesFound.length, q })}</p>
				<div class="hits">
					{#each pagesFound as pg (pg.id)}
						<a class="hit card" href={resolve(pg.path, { lang }) + '/'} aria-label={t(lang, `nav.${pg.key}`)} data-testid="found-page">
							<span class="pagetile"><Ui name={pg.icon} w="fill" /></span>
							<span class="grow"><strong>{t(lang, `nav.${pg.key}`)}</strong><small>{t(lang, `search.page.${pg.key}`)}</small></span>
							<Ui name={lang === 'ar' ? 'arrow-left' : 'arrow-right'} />
						</a>
					{/each}
					{#each hits as e (e.id)}
						<a class="hit card" href={at(e.id)} aria-label={e[lang].name}>
							<Tile id={e.id} />
							<span class="grow"><strong>{e[lang].name}</strong><small>{e[lang].desc}</small></span>
							<Ui name={lang === 'ar' ? 'arrow-left' : 'arrow-right'} />
						</a>
					{/each}
				</div>
			{/if}
			{#if near.length}
				<p class="found">{t(lang, 'search.near')}</p>
				<div class="results card">{#each near as e (e.id)}<ToolCell id={e.id} {lang} off={!usable(e.id)} />{/each}</div>
			{/if}
		{:else}
			<section class="empty">
				<Ui name="magnifying-glass" w="duotone" />
				<p role="status">{t(lang, 'search.none')}</p>
			</section>
		{/if}
	{:else}
		{#if given.length}
			<section class="suggest card" aria-label={t(lang, 'home.suggested')} aria-live="polite">
				<div class="sfile">
					<FilePreview file={given[0]} width={96} />
					<div class="grow">
						<strong class="fname">{given.length === 1 ? given[0].name : t(lang, 'home.nFiles', { n: given.length })}</strong>
						<div class="muted">{formatSize(lang, given.reduce((n, f) => n + f.size, 0))}</div>
					</div>
					<button class="iconbtn" type="button" onclick={() => (given = [])} aria-label={t(lang, 'home.clear')}><Ui name="x" /></button>
				</div>
				<div>
					<h2 class="sh">{t(lang, given.length === 1 ? 'home.what' : 'home.whatMany')}</h2>
					{#if unknown || !suggestions.length}<p class="none" role="status">{t(lang, 'home.noMatch', { types })}</p>{/if}
					<div class="sugs">
						{#each suggestions.slice(0, LEAD) as e (e.id)}<ToolCell id={e.id} {lang} big onpick={() => handOff(given)} />{/each}
					</div>
				</div>
			</section>
		{:else if active === 'all'}
			<section class="hero">
				<button class="drop" type="button" onclick={() => fileInput.click()}>
					<span class="dropart"><Ui name="files" w="duotone" /></span>
					<span class="droptx"><strong>{t(lang, 'home.drop')}</strong><span>{t(lang, 'home.dropHint')}</span></span>
				</button>
				<div class="feat card" role="region" aria-label={t(lang, 'home.featured')}>
					<h2 class="sh">{t(lang, 'home.featured')}</h2>
					<div class="featgrid">
						{#each MOST_USED.filter((m) => on.has(m.id) && usable(m.id)) as m (m.id)}<ToolCell id={m.id} {lang} label={m[lang]} big />{/each}
					</div>
				</div>
			</section>
		{:else}
			<p class="found">{t(lang, 'home.count', { name: TABS.find((c) => c.id === active)![lang], n: count })}</p>
		{/if}

		{#if given.length && groups.length}<p class="found">{t(lang, 'home.alsoTake')}</p>{/if}
		<div class="shelves">
			{#each groups as g (g.id)}
				<section class="shelf card" data-g={g.id} data-n={g.tools.length} aria-labelledby="g-{g.id}">
					<h2 class="sh" id="g-{g.id}">{g[lang]}</h2>
					<div class="cells">{#each g.tools as x (x.id)}<ToolCell id={x.id} {lang} onpick={given.length ? () => handOff(given) : undefined} />{/each}</div>
				</section>
			{/each}
			{#if missing.length}
				<section class="shelf card pcshelf" data-g="missing" data-n={missing.length} aria-labelledby="g-missing">
					<h2 class="sh" id="g-missing">{t(lang, android ? 'home.pc' : 'home.later')}</h2>
					<p class="pcnote"><Ui name="desktop" /><span>{t(lang, android ? 'home.pcNote' : IS_APP ? 'home.laterNote' : 'tool.serverOnly')}</span></p>
					<div class="cells">{#each missing as x (x.id)}<ToolCell id={x.id} {lang} off />{/each}</div>
				</section>
			{/if}
		</div>
	{/if}
</div>

<style>
	.home.over {
		outline: 3px dashed var(--brand);
		outline-offset: -10px;
		border-radius: 28px;
	}
	.camera {
		display: none;
	}
	/* Touch screens without a mouse have a rear camera worth a button. */
	@media (pointer: coarse) and (hover: none) {
		.camera {
			display: grid;
			margin-inline-start: auto;
		}
		.camera + .btn {
			margin-inline-start: 0;
		}
	}
	.sugs {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(var(--pitch), 1fr));
	}
	.sfile {
		align-self: start;
	}
	.sfile > :global(.fpre) {
		width: 76px;
		flex: none;
	}
	.none {
		margin: 6px;
		color: var(--ink2);
	}
	.empty :global(.ui) {
		width: 64px;
		height: 64px;
		color: var(--brand-line);
	}
	input[type='search']::-webkit-search-cancel-button {
		display: none;
	}
</style>
