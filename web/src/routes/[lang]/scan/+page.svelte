<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import DonePanel from '#lib/components/DonePanel.svelte';
	import FilePreview from '#lib/components/FilePreview.svelte';
	import PhoneSheet from '#lib/components/PhoneSheet.svelte';
	import type { Item } from '#lib/components/ResultList.svelte';
	import Ui from '#lib/components/Ui.svelte';
	import { handOff, takeHandoff } from '#lib/handoff.ts';
	import { pageCount, t } from '#lib/i18n/index.ts';
	import { platform } from '#lib/platform/index.ts';
	import { keepResults } from '#lib/recent.svelte.ts';
	import { toolById } from '#lib/registry/tools.ts';
	import { ConvertError, type FileData } from '#lib/registry/types.ts';
	import Camera from '#lib/scan/Camera.svelte';
	import Corners from '#lib/scan/Corners.svelte';
	import Export, { type Choice } from '#lib/scan/Export.svelte';
	import type { Quad } from '#lib/scan/geometry.ts';
	import { printPages } from '#lib/scan/print.ts';
	import type { Quality } from '#lib/scan/quality.ts';
	import Review from '#lib/scan/Review.svelte';
	import { createScan, units } from '#lib/scan/scan.svelte.ts';
	import type { Mode } from '#lib/scan/store.ts';
	import { say } from '#lib/toast.svelte.ts';
	import { hue } from '#lib/tools-ui.ts';
	import CopyButton from '#lib/widgets/CopyButton.svelte';
	import { createRunner } from '#lib/workers/runner.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);

	const scan = createScan();
	let runner = createRunner();
	const pages = $derived(scan.state.pages);
	const count = $derived(units(pages).length);
	let view = $state<'start' | 'camera' | 'edit' | 'review' | 'done'>('start');
	let mode = $state<Mode>('document');
	let rightFirst = $state(true);
	let current = $state('');
	/** What the page view opens on: the finished page, or its corners. */
	let look = $state<'look' | 'crop'>('look');
	function open(id: string) {
		current = id;
		look = scan.state.pages.find((p) => p.id === id)?.sure === false ? 'crop' : 'look';
		view = 'edit';
	}
	let retake = $state('');
	let said = $state('');
	let android = $state(false);
	let desktop = $state(false);
	let phone = $state(false);
	let importing = $state<{ n: number; total: number } | null>(null);
	let picker = $state<HTMLInputElement>();

	onMount(async () => {
		android = platform() === 'android';
		desktop = platform() === 'desktop';
		rightFirst = lang === 'ar';
		const given = takeHandoff();
		await scan.load();
		if (given.length) return take(given);
		// On a phone the scanner is the camera; on a computer nobody wants it switched on unasked.
		if (android && !scan.state.pages.length) view = 'camera';
	});
	onDestroy(() => {
		runner.dispose();
		scan.close();
		showSheets([]);
	});

	const failed = (e: unknown) => {
		console.error('[office-lab] scan:', e);
		say(t(lang, e instanceof DOMException && e.name === 'QuotaExceededError' ? 'scan.full' : 'scan.failed'));
	};
	function review() {
		retake = '';
		view = 'review';
	}

	/** One picture from the camera. */
	async function shot(photo: Blob | ImageBitmap, hint?: Quad) {
		const replace = retake || undefined;
		try {
			const r = await scan.add(photo, 'photo.jpg', mode, { hint, rightFirst, replace });
			const last = scan.state.pages.at(-1);
			const half = mode === 'card' && last?.card && pages.filter((p) => p.card === last.card).length === 1;
			said = t(lang, !r.sure ? 'scan.tookUnsure' : half ? 'scan.otherSide' : 'scan.took');
			setTimeout(() => (said = ''), 2600);
			if (replace) {
				current = r.ids[0];
				look = 'look';
				view = 'edit';
				retake = '';
			}
			return r.ids[0];
		} catch (e) {
			failed(e);
		}
	}
	async function removeCurrent() {
		const i = pages.findIndex((p) => p.id === current);
		await scan.remove(current);
		if (!pages.length) view = android ? 'camera' : 'start';
		else open(pages[Math.min(i, pages.length - 1)].id);
	}
	/** Pictures from the gallery, or brought over from the phone: one after the other. */
	async function take(files: File[]) {
		const replace = retake || undefined;
		review();
		importing = { n: 0, total: files.length };
		let bad = 0;
		for (const f of files) {
			try {
				await scan.add(f, f.name, mode, { rightFirst, replace });
			} catch (e) {
				bad++;
				console.error('[office-lab] scan: picture not read', e);
			}
			importing.n++;
		}
		importing = null;
		if (bad) say(t(lang, 'scan.badFiles', { n: bad }));
		if (!scan.state.pages.length) view = 'start';
	}

	// ---- what the file will weigh, measured on the first pages
	let pictures = $state<Partial<Record<Quality, number>>>({});
	/** Searchable text brings its two fonts into the file (measured: 230 KB). */
	const FONTS = 230 * 1024;
	const sizes = $derived.by(() => {
		const more = choice.format === 'pdf' && choice.ocr ? FONTS : 0;
		return Object.fromEntries(Object.entries(pictures).map(([q, n]) => [q, n + more])) as typeof pictures;
	});
	$effect(() => {
		if (view !== 'review' || scan.state.busy || importing || !pages.length) return;
		const list = units($state.snapshot(pages) as typeof pages);
		let old = false;
		(async () => {
			const some = await scan.output(list.slice(0, 3));
			const got = await scan.lab().estimate(some);
			if (old) return;
			const k = list.length / some.length;
			pictures = { small: got.small * k, medium: got.medium * k, high: got.high * k };
		})().catch((e) => console.warn('[office-lab] scan: no estimate', e));
		return () => (old = true);
	});

	// ---- export
	const today = () => {
		const d = new Date();
		return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join(lang === 'ar' ? '.' : '-'); // beside Arabic, only dots keep the date's order
	};
	let choice = $state<Choice>({ name: '', format: 'pdf', pageSize: 'a4', quality: 'medium', ocr: true, password: '' });
	let exporting = $state(false);
	let progress = $state<number | null>(null);
	let error = $state('');
	let item = $state<Item | null>(null);
	let sheets: Blob[] = [];
	let sheetUrls = $state<string[]>([]);
	function showSheets(list: Blob[]) {
		for (const u of sheetUrls) URL.revokeObjectURL(u);
		sheetUrls = list.map((b) => URL.createObjectURL(b));
	}

	function openExport() {
		choice.name ||= t(lang, 'scan.fileName', { date: today() });
		error = '';
		exporting = true;
	}
	const inputs = async (): Promise<FileData[]> => {
		sheets = await scan.output();
		return Promise.all(sheets.map(async (b, i) => ({ name: `${i + 1}.jpg`, type: b.type, bytes: new Uint8Array(await b.arrayBuffer()) })));
	};
	async function make() {
		const c = $state.snapshot(choice) as Choice;
		const name = c.name.trim().replace(/\.(pdf|jpe?g|png)$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_') || 'scan';
		const fits = units(pages).map((u) => (u.fit ? 1 : 0)).join(',');
		const tell = (r: number) => progress !== null && (progress = r);
		error = '';
		progress = 0;
		try {
			const files = await inputs();
			let outputs =
				c.format === 'pdf'
					? await runner.runData('scan-pdf', files, { name, title: name, pageSize: c.pageSize, quality: c.quality, ocr: c.ocr, fits }, tell)
					: await runner.runData('scan-pictures', files, { name, format: c.format, quality: c.quality }, tell);
			if (c.format === 'pdf' && c.password) outputs = await runner.runData('pdf-security', outputs[0], { password: c.password });
			keepResults('scan', outputs);
			item = { id: 1, file: new File([], outputs[0].name), status: 'done', progress: 1, outputs, inputSize: 0 };
			choice.password = '';
			exporting = false;
			showSheets(sheets);
			view = 'done';
		} catch (e) {
			if (progress !== null) {
				console.error('[office-lab] scan export:', e);
				error = t(lang, 'scan.exportFailed');
			}
		}
		progress = null;
	}
	function merge() {
		handOff(item!.outputs.map((o) => new File([o.bytes as Uint8Array<ArrayBuffer>], o.name, { type: o.type })));
		goto(resolve('/[lang]/[tool]', { lang, tool: 'merge-pdf' }) + '/');
	}
	/** Stops the work: the runner has no softer way than closing its workers. */
	function cancel() {
		progress = null;
		runner.dispose();
		runner = createRunner();
	}

	// ---- the words on the pages
	let words = $state<{ text: string | null; progress: number } | null>(null);
	async function read() {
		words = { text: null, progress: 0 };
		try {
			const [out] = await runner.runData('scan-text', await inputs(), {}, (r) => words && (words.progress = r));
			if (words) words.text = new TextDecoder().decode(out.bytes);
		} catch (e) {
			if (!words) return;
			words = null;
			say(t(lang, e instanceof ConvertError && e.code === 'nothing' ? 'scan.noText' : 'scan.failed'));
		}
	}
	function closeWords() {
		const reading = words?.text === null;
		words = null;
		if (reading) cancel();
	}

	// ---- starting over
	let clearing = $state(false);
	async function clear() {
		// The question stays until the pages are really gone: closing the app then cannot bring them back.
		await scan.clear().catch(failed);
		clearing = false;
		Object.assign(choice, { name: '', password: '' });
		pictures = {};
		item = null;
		view = android ? 'camera' : 'start';
	}
	const when = $derived(
		pages.length ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en', { dateStyle: 'medium', timeStyle: 'short' }).format(Math.max(...pages.map((p) => p.at))) : ''
	);
	const back = $derived(lang === 'ar' ? 'arrow-right' : 'arrow-left');
	let dialog = $state<HTMLElement>();
	$effect(() => dialog?.focus());
	function escape(e: KeyboardEvent) {
		if (e.key !== 'Escape') return;
		clearing = false;
		if (words) closeWords();
	}
</script>

<svelte:head><title>{t(lang, 'nav.scan')} — {t(lang, 'app.name')}</title></svelte:head>
<svelte:window onkeydown={escape} />

{#if view === 'camera' || view === 'edit'}
	<div class="page bleed">
		<h1 class="visually-hidden">{t(lang, 'nav.scan')}</h1>
		<div class="scan">
			{#if view === 'camera'}
				<Camera
					{lang}
					{scan}
					bind:mode
					bind:rightFirst
					retake={!!retake}
					{count}
					thumb={pages.length ? scan.state.thumbs[pages[pages.length - 1].id] : undefined}
					{said}
					onshot={shot}
					onopen={open}
					onfiles={take}
					onreview={review}
				/>
			{:else}
				<Corners {lang} {scan} id={current} bind:view={look} n={pages.findIndex((p) => p.id === current) + 1} total={pages.length} ongo={(by) => open(pages[pages.findIndex((p) => p.id === current) + by].id)} ondelete={removeCurrent} onretake={() => ((retake = current), (view = 'camera'))} ondone={review} />
			{/if}
			<aside class="side card scanside">
				<h2 class="h2">{t(lang, 'scan.taken')}</h2>
				{#if pages.length}
					<div class="minipages scrolls">
						{#each pages as p, i (p.id)}
							<button class="mp" class:on={view === 'edit' && current === p.id} type="button" onclick={() => open(p.id)} aria-label={t(lang, 'org.page', { n: i + 1 })}>
								{#if scan.state.thumbs[p.id]}<img src={scan.state.thumbs[p.id]} alt="" />{/if}<small class="num">{i + 1}</small>
							</button>
						{/each}
					</div>
				{:else}<p class="muted">{t(lang, 'scan.none')}</p>{/if}
				{#if view === 'edit'}<div class="note"><Ui name="info" w="fill" /><div class="ntx"><strong>{t(lang, 'scan.autoCrop')}</strong><p>{t(lang, 'scan.autoCropHint')}</p></div></div>{/if}
				{#if pages.length}
					<div class="cta">
						<button class="btn big wide" type="button" onclick={review}>{t(lang, 'scan.goReview')}</button>
						<span class="hint">{t(lang, 'scan.soFar', { pages: pageCount(lang, count) })}</span>
					</div>
				{/if}
			</aside>
		</div>
	</div>
{:else if view === 'start'}
	<div class="page">
		<header class="thead">
			<a class="iconbtn on-card" href={resolve('/[lang]', { lang }) + '/'} aria-label={t(lang, 'nav.back')}><Ui name={back} /></a>
			<div class="ttx"><h1 class="h1">{t(lang, 'nav.scan')}</h1></div>
		</header>
		{#if pages.length}
			<section class="card resume" data-testid="scan-resume">
				{#if scan.state.thumbs[pages[0].id]}<img class="rthumb" src={scan.state.thumbs[pages[0].id]} alt="" />{/if}
				<div class="grow"><strong>{t(lang, 'scan.unfinished')}</strong><div class="muted">{pageCount(lang, count)}{lang === 'ar' ? '، ' : ', '}{when}</div></div>
				<button class="btn" type="button" onclick={review}>{t(lang, 'scan.resume')}</button>
				<button class="btn ghost" type="button" onclick={() => (clearing = true)}><Ui name="trash" />{t(lang, 'scan.discard')}</button>
			</section>
		{/if}
		<section class="card empty">
			<span class="dropart"><Ui name="scan" w="duotone" /></span>
			<h2 class="h1">{t(lang, 'scan.title')}</h2>
			<p>{t(lang, 'scan.text')}</p>
			<div class="both">
				<button class="btn big" type="button" onclick={() => (view = 'camera')} disabled={!scan.state.ready}><Ui name="camera" w="fill" />{t(lang, android ? 'scan.camera' : 'scan.webcam')}</button>
				<button class="btn big line" type="button" onclick={() => picker?.click()} disabled={!scan.state.ready}><Ui name="images" />{t(lang, 'scan.gallery')}</button>
				{#if desktop}<button class="btn big line" type="button" onclick={() => (phone = true)} disabled={!scan.state.ready}><Ui name="device-mobile-camera" />{t(lang, 'phone.button')}</button>{/if}
			</div>
			{#if desktop}<p class="muted">{t(lang, 'scan.phoneHint')}</p>{/if}
			{#if scan.state.ready}
				<input
					bind:this={picker}
					class="visually-hidden"
					type="file"
					accept="image/*,.heic,.heif"
					multiple
					tabindex="-1"
					aria-hidden="true"
					onchange={(e) => {
						const files = [...(e.currentTarget.files ?? [])];
						e.currentTarget.value = '';
						if (files.length) take(files);
					}}
					data-testid="scan-input"
				/>
			{/if}
		</section>
	</div>
{:else if view === 'review'}
	<div class="page tpage">
		<header class="thead">
			<button class="iconbtn on-card" type="button" aria-label={t(lang, 'scan.backToCamera')} onclick={() => (view = 'camera')}><Ui name={back} /></button>
			<div class="ttx"><h1 class="h1">{t(lang, 'scan.pages')}</h1><p class="sub" role="status">{importing ? t(lang, 'scan.importing', importing) : pageCount(lang, count)}</p></div>
		</header>
		{#if importing}<div class="bar" aria-hidden="true" style="--p:{Math.max(3, (100 * importing.n) / importing.total)}%"><i></i></div>{/if}
		<Review
			{lang}
			{scan}
			bind:current
			bind:ocr={choice.ocr}
			mb={sizes.medium}
			onopen={open}
			onretake={(id) => ((retake = id), (view = 'camera'))}
			onadd={() => (view = 'camera')}
			onexport={openExport}
			ontext={read}
			onclear={() => (clearing = true)}
		/>
	</div>
{:else if item}
	<div class="page tpage hue {hue('image-to-pdf')}">
		<header class="thead">
			<button class="iconbtn on-card" type="button" aria-label={t(lang, 'scan.backToPages')} onclick={review}><Ui name={back} /></button>
			<div class="ttx"><h1 class="h1">{t(lang, 'nav.scan')}</h1></div>
		</header>
		<div class="work">
			<section class="stage card">
				<!-- Phones have no side panel: the pages that went into the file, to look through. -->
				<div class="sheets">{#each item.outputs[0].type === 'application/pdf' ? sheetUrls : [] as u, i (u)}<img src={u} alt={t(lang, 'org.page', { n: i + 1 })} />{/each}</div>
				<DonePanel {lang} {item} tool={toolById('image-to-pdf')!} />
			</section>
			<aside class="side card">
				<div class="preview small">
					<FilePreview file={new File([item.outputs[0].bytes as Uint8Array<ArrayBuffer>], item.outputs[0].name, { type: item.outputs[0].type })} width={380} />
					<span class="muted">{t(lang, 'done.preview')}</span>
				</div>
				{#if item.outputs[0].type === 'application/pdf'}<button class="btn soft wide" type="button" onclick={merge}><Ui name="stack" />{t(lang, 'scan.merge')}</button>{/if}
				{#if !android}<button class="btn soft wide" type="button" onclick={() => printPages(sheets, item!.outputs[0].name)}><Ui name="printer" />{t(lang, 'scan.print')}</button>{/if}
				<button class="btn ghost wide" type="button" onclick={review}><Ui name="plus" />{t(lang, 'scan.addMore')}</button>
				<button class="btn ghost wide" type="button" onclick={() => (clearing = true)}><Ui name="scan" />{t(lang, 'scan.new')}</button>
			</aside>
		</div>
	</div>
{/if}

{#if phone}
	<PhoneSheet {lang} onclose={() => (phone = false)} onfiles={(files) => ((phone = false), take(files))} />
{/if}

{#if exporting}
	<Export {lang} bind:choice {sizes} {progress} {error} onsave={make} oncancel={cancel} onclose={() => (exporting = false)} />
{/if}

{#if words}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="scrim" onclick={(e) => e.target === e.currentTarget && closeWords()}>
		<div class="dialog wide" role="dialog" aria-modal="true" aria-labelledby="wt" tabindex="-1" bind:this={dialog}>
			<span class="grab"></span>
			<div class="row"><h2 class="dtitle grow" id="wt">{t(lang, 'scan.textTitle')}</h2><button class="iconbtn" type="button" onclick={closeWords} aria-label={t(lang, 'nav.close')}><Ui name="x" /></button></div>
			{#if words.text === null}
				<p role="status">{t(lang, 'scan.reading')} <span class="num">{Math.round(words.progress * 100)}%</span></p>
				<div class="bar" style="--p:{Math.max(3, words.progress * 100)}%"><i></i></div>
			{:else}
				<textarea class="words" dir="auto" rows="12" bind:value={words.text} aria-label={t(lang, 'scan.textTitle')} data-testid="scan-text"></textarea>
				<p>{t(lang, 'scan.textHint')}</p>
				<div class="dacts"><CopyButton {lang} text={words.text} /></div>
			{/if}
		</div>
	</div>
{/if}

{#if clearing}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="scrim" onclick={(e) => e.target === e.currentTarget && (clearing = false)}>
		<div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="clt" tabindex="-1" bind:this={dialog}>
			<span class="grab"></span>
			<h2 class="dtitle" id="clt">{t(lang, 'scan.clearAsk')}</h2>
			<p>{t(lang, item ? 'scan.clearSaved' : 'scan.clearText', { pages: pageCount(lang, count) })}</p>
			<div class="dacts">
				<button class="btn ghost" type="button" onclick={() => (clearing = false)}>{t(lang, 'scan.keepScan')}</button>
				<button class="btn danger" type="button" onclick={clear}><Ui name="trash" />{t(lang, 'scan.clear')}</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.both {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 12px;
		margin-top: 8px;
	}
	.thead {
		margin-bottom: 14px;
	}
	.sub {
		color: var(--muted);
		font-size: var(--fs-sm);
	}
	.rthumb {
		width: 44px;
		max-height: 60px;
		object-fit: cover;
		border-radius: 4px;
		box-shadow: 0 0 0 1px var(--paper-line);
	}
	.preview.small {
		width: min(240px, 100%);
		margin-inline: auto;
	}
	.sheets {
		display: none;
	}
	@media (max-width: 599.98px) {
		.sheets {
			display: flex;
			gap: 10px;
			overflow-x: auto;
			padding: 14px 14px 4px;
			scroll-snap-type: x proximity;
		}
		.sheets img {
			height: 38vh;
			flex: none;
			scroll-snap-align: center;
			border-radius: 4px;
			background: #fff;
			box-shadow: 0 0 0 1px var(--paper-line), 0 2px 8px rgba(11, 26, 42, 0.16);
		}
	}
	.minipages {
		padding: 4px;
		overflow-y: auto;
		align-content: start;
	}
	.mp img {
		width: 100%;
		aspect-ratio: 3 / 4;
		object-fit: contain;
	}
	.words {
		width: 100%;
		resize: vertical;
		padding: 14px;
		font: inherit;
		line-height: 1.8;
		color: var(--ink);
		background: var(--sunk);
		border: 0;
		border-radius: var(--r-md);
	}
	.dialog:focus {
		outline: none;
	}
	.page > .bar {
		margin-bottom: 10px;
	}
</style>
