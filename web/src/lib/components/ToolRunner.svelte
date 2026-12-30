<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { handOff, takeHandoff, takeWanted } from '../handoff';
	import { fileIcon } from '../file-icon';
	import { formatSize, pageCount, t } from '../i18n';
	import { optionsOf } from '../registry/merged';
	import { formatList, runTool, toolById } from '../registry/tools';
	import type { FormValues, Lang, OptionSpec, Options, PagePlan, Placement, Tool } from '../registry/types';
	import { ConvertError } from '../registry/types';
	import { prepare } from '../workers/prepare';
	import { acceptOf, createRunner, deviceMaxMB, validate } from '../workers/runner.svelte';
	import { serverInfo } from '../config';
	import { keepResults, loadRecent, recent, recentFile, type Recent } from '../recent.svelte';
	import { saveAll } from '../save';
	import { reportRun } from '../stats';
	import { longJob, platform } from '../platform';
	import { chooseFolder, saveInto, showFolder, taskbar, type Folder } from '../platform/desktop';
	import { say } from '../toast.svelte';
	import { takes } from '../suggest';
	import { actionOf } from '../tools-ui';
	import DonePanel from './DonePanel.svelte';
	import DropZone from './DropZone.svelte';
	import FilePreview from './FilePreview.svelte';
	import OptionsForm from './OptionsForm.svelte';
	import PdfOrganizer from './PdfOrganizer.svelte';
	import PdfForm from './PdfForm.svelte';
	import PdfPlacer from './PdfPlacer.svelte';
	import ResultList, { type Item } from './ResultList.svelte';
	import Ui from './Ui.svelte';

	/** A file tool from start to end: choose, set, run, result. `stage` is the big pane, `side` the options. */
	/** `blocked`: the helper program this tool needs is still on its way; files and settings can be given meanwhile. */
	/** `doing`: the other tool that does the work for the choices made (`Tool.via`), for the page to know which helper program is needed. */
	let {
		tool,
		lang,
		cta = $bindable(false),
		blocked = false,
		doing = $bindable(null),
		back = $bindable(null)
	}: { tool: Tool; lang: Lang; cta?: boolean; blocked?: boolean; doing?: string | null; back?: (() => void) | null } = $props();

	const runner = createRunner();
	onDestroy(runner.dispose);

	let items = $state<Item[]>([]);
	let busy = $state(false);
	let seq = 0;
	let options = $state<Options>(
		untrack(() => Object.fromEntries((tool.options ?? []).map((o) => [o.id, o.default])))
	);
	let missing = $state<string | null>(null);
	let countError = $state(false);
	let editorError = $state<string | null>(null);
	let pages = $state<number | null>(null);
	let more = $state<HTMLInputElement>();

	// ---- the desktop app: results straight into a folder, and the taskbar's progress
	const desktop = platform() === 'desktop';
	let folder = $state<Folder | null>(null);
	/** Pictures of every file would slow a large batch down. */
	const plainCards = $derived(items.length > 40);
	$effect(() => {
		if (desktop) taskbar(busy ? progress : null);
		else longJob(busy ? progress : null, { title: `${tool.i18n[lang].title}: ${t(lang, 'tool.converting')}`, cancel: t(lang, 'tool.cancel') }, cancel);
	});
	// A job whose progress stands still for a while still counts its seconds.
	const tick = setInterval(() => busy && !desktop && longJob(progress, { title: `${tool.i18n[lang].title}: ${t(lang, 'tool.converting')}`, cancel: t(lang, 'tool.cancel') }, cancel), 1500);
	onDestroy(() => {
		clearInterval(tick);
		if (desktop) taskbar(null);
		else longJob(null, { title: '', cancel: '' }, cancel);
	});

	const comma = $derived(lang === 'ar' ? '، ' : ', ');
	const pending = $derived(items.some((i) => i.status === 'waiting'));
	const finished = $derived(!busy && items.length > 0 && items.every((i) => i.status === 'done' || i.status === 'error'));
	const only = $derived(items.length === 1 ? items[0] : null);
	/** Several files can be given: show them as cards, in order. */
	const many = $derived(!tool.editor && (items.length > 1 || !!tool.combine));
	const formats = $derived(formatList(tool.from).join(lang === 'ar' ? '، ' : ', '));
	const shown = (o: OptionSpec) => !o.when || o.when.in.includes(options[o.when.id] as string);
	/** The other tool some choices need is on this device (not on the phone). */
	let viaOk = $state(false);
	const visible = $derived(optionsOf(tool, viaOk).filter(shown));
	$effect(() => {
		const via = tool.via;
		doing = via && viaOk && via.when.in.includes(String(options[via.when.id])) ? via.tool : null;
	});
	const progress = $derived(items.length ? items.reduce((n, i) => n + (i.status === 'done' || i.status === 'error' ? 1 : i.progress), 0) / items.length : 0);
	const outputs = $derived(items.flatMap((i) => i.outputs));
	const reopen = $derived(recent.list.filter((r) => takes(tool.from, { name: r.name, type: r.type } as File)).slice(0, 5));

	// On a phone the main button is pinned to the bottom edge while there is something to run.
	$effect(() => {
		cta = items.length > 0 && !finished;
	});

	// Server tools: the limits are the server's own (they can change without a rebuild).
	let maxMB = $state(untrack(() => (platform() === 'android' ? deviceMaxMB(tool.maxMB) : tool.maxMB)));
	let limitVars = $state<Record<string, number>>({});
	onMount(async () => {
		loadRecent();
		if (tool.via) viaOk = (await serverInfo()).tools.has(tool.via.tool);
		if (tool.runtime !== 'server') return;
		const s = await serverInfo();
		if (s.tools.has(tool.id)) {
			maxMB = s.maxMB;
			limitVars = { files: s.maxFiles, jobs: s.dailyJobs };
		}
	});

	// Files sent here from Home, "My files", another tool's result or the Share menu.
	onMount(() => {
		const wanted = takeWanted();
		for (const o of tool.options ?? []) if (o.id in wanted) options[o.id] = wanted[o.id];
		const shared = takeHandoff();
		if (shared.length) add(shared);
	});

	/** These tools read the text that is in a PDF: a scanned one has none, and gives back a picture. */
	const READS_TEXT = new Set(['pdf-to-word', 'pdf-to-excel', 'pdf-to-epub']);
	let scanned = $state(false);
	async function lookForText(file: File) {
		scanned = false;
		if (!READS_TEXT.has(tool.id) || !isPdf(file)) return;
		const none = await runEngine('pdf-text', file, {}).then(
			() => false,
			(e) => e instanceof ConvertError && e.code === 'nothing'
		);
		if (items[0]?.file === file) scanned = none;
	}
	/**
	 * A file over this tool's limit: the tools that can make it smaller first, when they take it
	 * themselves (a PDF: compress or split; a picture: compress or resize).
	 */
	const SMALLER: Record<string, string[]> = { pdf: ['compress-pdf', 'split-pdf'], image: ['compress-image', 'resize-image'] };
	const cap = (x: Tool) => (platform() === 'android' ? deviceMaxMB(x.maxMB) : x.maxMB);
	const smaller = $derived.by(() => {
		if (only?.error !== 'too-big') return [];
		const kind = isPdf(only.file) ? 'pdf' : only.file.type.startsWith('image/') ? 'image' : '';
		return (SMALLER[kind] ?? []).map((id) => toolById(id)).filter((x): x is Tool => !!x && x.id !== tool.id && !validate(x, only.file, cap(x)));
	});
	function smallerFirst(id: string) {
		handOff([only!.file]);
		goto(resolve('/[lang]/[tool]', { lang, tool: id }) + '/');
	}

	function textFirst() {
		// As a searchable PDF, so the result can come straight back here.
		handOff(items.map((i) => i.file), { output: 'pdf' });
		goto(resolve('/[lang]/[tool]', { lang, tool: 'ocr-pdf' }) + '/');
	}

	/** What an editor made belongs to one file: another file starts clean. */
	function clearEdits() {
		for (const k of ['items', 'plan', 'fields']) delete options[k];
	}

	function add(files: File[]) {
		if (!tool.batch) items = [];
		if (tool.editor) clearEdits();
		pages = null;
		if (files[0]) void lookForText(files[0]);
		for (const file of tool.batch ? files : files.slice(0, 1)) {
			const err = validate(tool, file, maxMB);
			if (!err && tool.editor && isPdf(file)) {
				void addChecked(file);
				continue;
			}
			items.push({
				id: ++seq,
				file,
				status: err ? 'error' : 'waiting',
				error: err?.code,
				progress: 0,
				outputs: []
			});
		}
	}
	/** The page editors open the file at once: a protected or damaged PDF is caught before, with the password asked in place. */
	async function addChecked(file: File) {
		const bad = await probe(file);
		items.push({ id: ++seq, file, status: bad ? 'error' : 'waiting', error: bad ?? undefined, progress: 0, outputs: [] });
	}
	async function addRecent(r: Recent) {
		add([await recentFile(r)]);
	}

	/** Editors get previews (and other helper runs) from the same worker pool. */
	const runEngine = async (engine: string, file: File, opts: Record<string, string | number>) =>
		runner.runData(engine, await prepare(file), opts);
	const preview = (file: File, opts: Record<string, string | number>) => runEngine('pdf-thumbs', file, opts);
	/** The one file an editor works on (editor tools take a single file). */
	const editing = $derived(tool.editor ? items.find((i) => i.status === 'waiting') : undefined);

	// Seconds since the work began, for jobs that report no percent.
	let seconds = $state(0);
	$effect(() => {
		if (!busy) return;
		seconds = 0;
		const tick = setInterval(() => seconds++, 1000);
		return () => clearInterval(tick);
	});

	let cancelled = false;
	function cancel() {
		cancelled = true;
		runner.dispose();
		for (const i of items) if (i.status === 'working') Object.assign(i, { status: 'waiting', progress: 0 });
	}

	/** Unexpected failures go to the console so a bug report can include them. */
	function errorCode(e: unknown) {
		const told = /^not saved: (space|write)/.exec(e instanceof Error ? e.message : '')?.[1];
		if (told) return told as 'space' | 'write';
		const code = e instanceof ConvertError ? e.code : 'unknown';
		if (code === 'unknown') console.error(`[office-lab] ${tool.id}:`, e);
		return code;
	}

	/** Device runs are counted for the dashboard (server version only; server runs count there). */
	const counted = (ok: boolean, started: number) => tool.runtime === 'browser' && reportRun(tool.id, ok, performance.now() - started);

	async function work(item: Item, job: (progress: (r: number) => void) => Promise<Item['outputs']>) {
		item.status = 'working';
		const started = performance.now();
		try {
			const made = await job((r) => (item.progress = r));
			if (folder && !tool.combine) {
				const names: string[] = [];
				for (const o of made) names.push(await saveInto(folder, o.name, o.bytes));
				item.savedAs = names.join(comma);
			} else {
				item.outputs = made;
				keepResults(tool.id, made);
			}
			item.status = 'done';
			counted(true, started);
		} catch (e) {
			if (cancelled) return;
			item.status = 'error';
			item.error = errorCode(e);
			counted(false, started);
		}
	}

	function move(id: number, by: -1 | 1) {
		const i = items.findIndex((x) => x.id === id);
		const j = i + by;
		if (i < 0 || j < 0 || j >= items.length) return;
		[items[i], items[j]] = [items[j], items[i]];
	}
	let dragId = $state<number | null>(null);
	function dropOn(target: number) {
		const from = items.findIndex((x) => x.id === dragId);
		const to = items.findIndex((x) => x.id === target);
		dragId = null;
		if (from < 0 || to < 0 || from === to) return;
		const [it] = items.splice(from, 1);
		items.splice(to, 0, it);
	}

	/** The files behind a combined result, to go back to. */
	let combined: Item[] = [];
	/** Combine tools: every waiting file goes into one job; its result replaces the list. */
	async function convertCombined(min: number, max = Infinity) {
		const inputs = items.filter((i) => i.status === 'waiting');
		countError = inputs.length < min || inputs.length > max;
		if (countError) return;
		const before = items;
		combined = before;
		items = [
			{
				id: ++seq,
				file: inputs[0].file,
				label: t(lang, 'result.combined', { n: inputs.length }),
				inputSize: inputs.reduce((s, i) => s + i.file.size, 0),
				status: 'working',
				progress: 0,
				outputs: []
			}
		];
		await work(items[0], (p) => runner.runAll(tool, inputs.map((i) => i.file), { ...options, uiLang: lang }, p));
		if (cancelled) items = before;
		else if (items[0].status === 'error' && (items[0].error === 'password' || items[0].error === 'corrupted' || items[0].error === 'unknown')) {
			// Which file was it? Mark it in the list, so the others can go on without it.
			const bad = await Promise.all(inputs.map((i) => (isPdf(i.file) ? probe(i.file) : null)));
			if (bad.some(Boolean)) {
				inputs.forEach((i, n) => bad[n] && Object.assign(i, { status: 'error', error: bad[n] }));
				items = before;
			}
		}
	}

	const needsItem = $derived(tool.editor === 'place' && !(options.items as Placement[] | undefined)?.length);

	async function convert() {
		const need = visible.find(
			(o) => (o.type === 'image' || (o.type === 'text' && o.required)) && !String(options[o.id] ?? '').trim()
		);
		if (need) {
			missing = need.id;
			document.getElementById(`opt-${need.id}`)?.focus();
			return;
		}
		missing = null;
		editorError = null;
		if (tool.editor === 'place' && !(options.items as Placement[] | undefined)?.length) {
			editorError = t(lang, 'place.needItem');
			return;
		}
		busy = true;
		cancelled = false;
		if (tool.combine) await convertCombined(tool.combine.min, tool.combine.max);
		// The runner queues these and runs as many at once as it has workers.
		else
			await Promise.all(
				items.filter((i) => i.status === 'waiting').map((i) => work(i, (p) => runTool(tool, { ...options, uiLang: lang }, (t2, o2) => runner.run(t2, i.file, o2, p))))
			);
		busy = false;
	}

	function reset() {
		items = [];
		if (tool.editor) clearEdits();
		wrongPassword = false;
		wentInto = null;
	}

	// The desktop: many results are written into a folder as they are, not packed into a ZIP.
	let wentInto = $state<{ folder: Folder; n: number } | null>(null);
	async function saveAllInto() {
		const to = await chooseFolder();
		if (!to) return;
		try {
			for (const o of outputs) await saveInto(to, o.name, o.bytes);
			wentInto = { folder: to, n: outputs.length };
		} catch (e) {
			console.error('[office-lab] save:', e);
			say(t(lang, 'save.failed'));
		}
	}

	const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
	/** Opens a PDF with a password and gives back the open copy; throws ConvertError('password') if it is wrong. */
	async function unlocked(file: File, password: string): Promise<File> {
		const [out] = await runEngine('pdf-security', file, { action: 'unlock', password });
		return new File([out.bytes as Uint8Array<ArrayBuffer>], file.name, { type: 'application/pdf' });
	}
	/** What is wrong with this PDF, if anything: protected, or cannot be read. */
	const probe = (file: File): Promise<'password' | 'corrupted' | null> =>
		unlocked(file, '').then(
			() => null,
			(e) => (e instanceof ConvertError && e.code === 'password' ? 'password' : 'corrupted')
		);

	// A protected PDF: the password is asked for right where the work stopped.
	let typed = $state('');
	let wrongPassword = $state(false);
	let opening = $state(false);
	async function openWithPassword(item: Item) {
		if (!typed || opening) return;
		opening = true;
		try {
			if (tool.engine === 'pdf-security' && tool.params?.action === 'unlock') options.password = typed;
			else item.file = await unlocked(item.file, typed);
			wrongPassword = false;
			typed = '';
			retry();
			// An editor opens the file now; any other tool goes on with the work that stopped.
			if (!tool.editor) await convert();
			if (item.error === 'password') wrongPassword = true;
		} catch (e) {
			if (e instanceof ConvertError && e.code === 'password') wrongPassword = true;
			else Object.assign(item, { error: errorCode(e) });
		}
		opening = false;
	}
	/** Same files, other settings. */
	function retry() {
		for (const i of items) if (!validate(tool, i.file, maxMB)) Object.assign(i, { status: 'waiting', progress: 0, outputs: [], error: undefined, savedAs: undefined });
	}

	/** From the result, one step back: the editor with what was placed, the list of files, or the settings. */
	function stepBack() {
		if (tool.combine) items = combined;
		wentInto = null;
		retry();
	}
	const canStepBack = $derived(finished && items.some((i) => i.status === 'done'));
	$effect(() => {
		back = canStepBack ? stepBack : null;
	});
	// The phone's own Back (and Alt+Left) does the same; leaving the page editor with work on it asks first.
	beforeNavigate((nav) => {
		if (nav.willUnload) return;
		if (canStepBack && nav.type === 'popstate') {
			nav.cancel();
			stepBack();
		} else if (!sure && nav.to && editing && tool.editor === 'place' && (options.items as Placement[] | undefined)?.length) {
			nav.cancel();
			const { type, to } = nav;
			const delta = type === 'popstate' ? nav.delta : undefined;
			leave = () => {
				sure = true;
				leave = null;
				if (delta) history.go(delta);
				else goto(to.url);
			};
		}
	});
	/** Where the person was going when work was still on the page; asked about in a dialog. */
	let leave = $state.raw<(() => void) | null>(null);
	let sure = false;
	const focusIt = (node: HTMLElement) => node.focus();
</script>

{#snippet filebar(item: Item)}
	<div class="filebar">
		<span class="ftype"><Ui name={fileIcon(item.file)} w="fill" /></span>
		<div class="grow">
			<strong class="fname">{item.file.name}</strong>
			<div class="fmeta">{#if pages}{pageCount(lang, pages)}{comma}{/if}{formatSize(lang, item.file.size)}</div>
		</div>
		{#if !busy}<button class="btn ghost chg" type="button" onclick={reset} aria-label={t(lang, 'tool.change')}><Ui name="arrows-clockwise" /><span>{t(lang, 'tool.change')}</span></button>{/if}
	</div>
{/snippet}

{#snippet running()}
	<div class="prog card" role="status">
		{#if progress > 0}
			<div class="pct num">{Math.round(progress * 100)}%</div>
			<strong>{t(lang, 'tool.converting')}</strong>
			<div class="bar" style="--p:{Math.max(3, progress * 100)}%"><i></i></div>
		{:else}
			<!-- A helper program gives no percent: show that it is working, and for how long. -->
			<div class="pct num">{t(lang, 'tool.seconds', { n: seconds })}</div>
			<strong>{t(lang, 'tool.converting')}</strong>
			<div class="bar noend" style="--p:100%"><i></i></div>
		{/if}
		{#if items.length > 1}<span class="muted">{t(lang, 'tool.ofFiles', { n: items.filter((i) => i.status === 'done').length, total: items.length })}</span>{/if}
	</div>
{/snippet}

<div class="work" class:one={finished && only?.status === 'error'}>
	<section class="stage card">
		{#if !items.length}
			<DropZone {lang} id={tool.id} accept={acceptOf(tool)} {formats} {maxMB} multiple={tool.batch} onfiles={add} />
		{:else if finished && only?.status === 'done'}
			<DonePanel {lang} {tool} item={only} />
		{:else if finished && only?.status === 'error'}
			{@render filebar(only)}
			<div class="problem" data-status="error">
				<span class="badge big" class:warn={only.error === 'too-big' || only.error === 'wrong-type'}>
					<Ui name={only.error === 'password' || only.error === 'drm' ? 'lock-key' : 'warning'} w="fill" />
				</span>
				<h2 class="h1">{t(lang, 'error.title')}</h2>
				{#if only.error === 'password' && isPdf(only.file)}
					<p role="alert">{t(lang, wrongPassword ? 'err.passwordWrong' : 'err.passwordAsk')}</p>
					<form class="pwform" onsubmit={(e) => (e.preventDefault(), openWithPassword(only))}>
						<label class="visually-hidden" for="pdf-password">{t(lang, 'err.passwordLabel')}</label>
						<input id="pdf-password" class="input" class:bad={wrongPassword} type="password" autocomplete="off" bind:value={typed} placeholder={t(lang, 'err.passwordLabel')} data-testid="pdf-password" />
						<button class="btn act big" type="submit" disabled={!typed || opening} data-testid="pdf-open">{t(lang, 'err.passwordGo')}</button>
					</form>
				{:else}
					<p role="alert">{t(lang, `err.${only.error ?? 'unknown'}`, { mb: maxMB, ...limitVars })}</p>
					{#if smaller.length}<p class="muted">{t(lang, 'tool.smallerFirst')}</p>{/if}
				{/if}
				<div class="acts">
					{#each smaller as x (x.id)}
						<button class="btn act big" type="button" onclick={() => smallerFirst(x.id)} data-testid="smaller-{x.id}">{x.i18n[lang].title}</button>
					{/each}
					<button class="btn big" class:act={only.error !== 'password' && !smaller.length} class:line={only.error === 'password' || smaller.length > 0} type="button" onclick={reset}>{t(lang, 'tool.other')}</button>
					{#if only.error !== 'password' && !validate(tool, only.file, maxMB)}<button class="btn line big" type="button" onclick={retry}><Ui name="arrow-counter-clockwise" />{t(lang, 'tool.retry')}</button>{/if}
				</div>
			</div>
		{:else if finished}
			{#if items.length > 1}
				<div class="filebar" data-testid="batch-report">
					<div class="grow"><strong>{t(lang, 'batch.report', { ok: items.filter((i) => i.status === 'done').length, bad: items.filter((i) => i.status === 'error').length })}</strong>{#if folder}<div class="fmeta">{t(lang, 'batch.saved')}</div>{/if}</div>
					{#if folder}<button class="btn act-soft" type="button" onclick={() => showFolder(folder!)}><Ui name="folder-open" />{t(lang, 'batch.open')}</button>{/if}
				</div>
			{/if}
			<div class="scrolls"><ResultList {lang} {items} {maxMB} vars={limitVars} /></div>
		{:else if many}
			<div class="filebar">
				<div class="grow">
					<strong>{t(lang, tool.combine ? 'tool.order' : 'tool.files', { n: items.length })}</strong>
					<div class="fmeta" class:bad={countError} role={countError ? 'alert' : undefined}>
						{tool.combine ? t(lang, 'tool.combineHint', { n: tool.combine.min }) : formatSize(lang, items.reduce((n, i) => n + i.file.size, 0))}
					</div>
				</div>
				{#if !busy}<button class="btn act-soft hidep" type="button" onclick={() => more?.click()}><Ui name="plus" w="bold" />{t(lang, 'tool.add')}</button>{/if}
			</div>
			<div class="flist" class:dim={busy}>
				{#each items as item, i (item.id)}
					<!-- svelte-ignore a11y_no_static_element_interactions -- dragging is a shortcut; the arrows do the same -->
					<div
						class="fcard"
						class:drag={dragId === item.id}
						class:wrong={item.status === 'error'}
						data-status={item.status}
						draggable={!!tool.combine && !busy}
						ondragstart={() => (dragId = item.id)}
						ondragend={() => (dragId = null)}
						ondragover={(e) => e.preventDefault()}
						ondrop={(e) => {
							if (dragId === null) return;
							e.preventDefault();
							e.stopPropagation();
							dropOn(item.id);
						}}
					>
						<span class="ord">{i + 1}</span>
						<span class="paper">{#if plainCards}<span class="ftype"><Ui name={fileIcon(item.file)} w="fill" /></span>{:else}<FilePreview file={item.file} width={160} />{/if}</span>
						<div class="ftx">
							<div class="fn fname">{item.file.name}</div>
							<div class="fmeta">
								{#if item.status === 'error'}<span class="bad" role="alert">{t(lang, item.error === 'password' || item.error === 'corrupted' ? `err.${item.error}InList` : `err.${item.error ?? 'unknown'}`, { mb: maxMB, ...limitVars })}</span>
								{:else}{formatSize(lang, item.file.size)}{/if}
							</div>
						</div>
						<div class="mv">
							{#if tool.combine && item.status === 'waiting'}
								<button class="iconbtn sm" type="button" disabled={busy || i === 0} onclick={() => move(item.id, -1)} aria-label={t(lang, 'drop.up', { name: item.file.name })}><Ui name="arrow-up" /></button>
								<button class="iconbtn sm" type="button" disabled={busy || i === items.length - 1} onclick={() => move(item.id, 1)} aria-label={t(lang, 'drop.down', { name: item.file.name })}><Ui name="arrow-down" /></button>
							{/if}
							{#if !busy}<button class="iconbtn sm rm" type="button" onclick={() => (items = items.filter((x) => x.id !== item.id))} aria-label={t(lang, 'drop.remove', { name: item.file.name })}><Ui name="x" /></button>{/if}
						</div>
					</div>
				{/each}
				{#if !busy}<button class="fcard add" type="button" onclick={() => more?.click()}><Ui name="plus-circle" /><span>{t(lang, 'tool.addMore')}</span></button>{/if}
			</div>
			{#if busy}<div class="over">{@render running()}</div>{/if}
		{:else if editing || (busy && tool.editor)}
			{@render filebar(items[0])}
			<div class="scrolls editor">
				{#if editing && tool.editor === 'organize'}
					{#key editing.id}<PdfOrganizer {lang} file={editing.file} {preview} bind:plan={options.plan as PagePlan[] | null} />{/key}
				{:else if editing && tool.editor === 'place'}
					{#key editing.id}
						<PdfPlacer
							{lang}
							file={editing.file}
							mode={tool.params?.mode === 'sign' || tool.params?.mode === 'redact' ? tool.params.mode : 'annotate'}
							{preview}
							bind:placements={options.items as Placement[] | null}
						/>
					{/key}
				{:else if editing && tool.editor === 'form'}
					{#key editing.id}<PdfForm {lang} file={editing.file} run={runEngine} bind:values={options.fields as FormValues | null} />{/key}
				{/if}
			</div>
			{#if busy}<div class="over">{@render running()}</div>{/if}
		{:else}
			{@render filebar(items[0])}
			{#if scanned && !busy}
				<div class="note warn" role="status" data-testid="scanned-note">
					<Ui name="warning" w="fill" />
					<div class="ntx"><strong>{t(lang, 'tool.scanned')}</strong><p>{t(lang, 'tool.scannedHint')}</p></div>
					<button class="btn act-soft" type="button" onclick={textFirst}>{t(lang, 'tool.scannedGo')}</button>
				</div>
			{/if}
			<div class="stagein" data-status={items[0].status}>
				<div class="big" class:dim={busy}><FilePreview file={items[0].file} width={720} onpages={(n) => (pages = n)} /></div>
				{#if busy}<div class="over">{@render running()}</div>{/if}
			</div>
		{/if}
	</section>

	{#if !(finished && only?.status === 'error')}
		<aside class="side card">
			{#if !items.length}
				{#if reopen.length}
					<h2 class="h2">{t(lang, 'tool.recent')}</h2>
					<div class="recent">
						{#each reopen as r (r.id)}
							<button class="rfile" type="button" onclick={() => addRecent(r)}>
								<span class="ftype"><Ui name={fileIcon(r)} w="fill" /></span>
								<span class="grow"><strong class="fname">{r.name}</strong><small>{formatSize(lang, r.size)}</small></span>
							</button>
						{/each}
					</div>
				{/if}
				<div class="note ok"><Ui name="shield-check" w="fill" /><div class="ntx"><strong>{t(lang, 'tool.privacy')}</strong><p>{t(lang, 'tool.private')}</p></div></div>
			{:else if finished}
				{#if only}
					<div class="preview"><FilePreview file={only.outputs.length ? new File([only.outputs[0].bytes as Uint8Array<ArrayBuffer>], only.outputs[0].name, { type: only.outputs[0].type }) : only.file} width={380} /><span class="muted">{t(lang, 'done.preview')}</span></div>
				{:else if outputs.length > 1}
					{#if desktop}
						<button class="btn act big wide" type="button" onclick={saveAllInto} data-testid="save-into"><Ui name="folder-simple" w="fill" />{t(lang, 'result.intoFolder')}</button>
						{#if wentInto}
							<div class="into" role="status" data-testid="saved-where"><Ui name="check-circle" w="fill" /><span class="grow">{t(lang, 'result.savedN', { n: wentInto.n })} <bdi class="fname">{wentInto.folder.path}</bdi></span>
								<button class="iconbtn sm" type="button" onclick={() => showFolder(wentInto!.folder)} aria-label={t(lang, 'result.show')}><Ui name="folder-open" /></button></div>
						{/if}
						<button class="btn line wide" type="button" onclick={() => saveAll(lang, outputs)}>{t(lang, 'result.downloadAll')}</button>
					{:else}
						<button class="btn act big wide" type="button" onclick={() => saveAll(lang, outputs)}><Ui name="floppy-disk" w="fill" />{t(lang, 'result.downloadAll')}</button>
					{/if}
				{/if}
				{#if canStepBack && (visible.length || tool.combine || tool.editor)}
					<button class="btn act-soft wide" type="button" onclick={stepBack} data-testid="step-back"><Ui name={tool.editor || tool.combine ? (lang === 'ar' ? 'arrow-right' : 'arrow-left') : 'sliders-horizontal'} />{t(lang, tool.editor ? 'tool.backEdit' : tool.combine ? 'tool.backFiles' : 'tool.settings')}</button>
				{/if}
				<button class="btn ghost wide" type="button" onclick={reset}><Ui name="plus" />{t(lang, 'tool.again')}</button>
			{:else}
				<div class="opts">
				{#if tool.editor}<div id="side-slot"></div>{/if}
				{#if tool.combine}
					<div class="sum">
						<div><b class="num">{items.length}</b><span>{t(lang, 'tool.sumFiles')}</span></div>
						<div><b>{formatSize(lang, items.reduce((n, i) => n + i.file.size, 0))}</b><span>{t(lang, 'tool.sumSize')}</span></div>
					</div>
				{/if}
				{#if visible.length}
					<OptionsForm {lang} specs={visible} bind:options {missing} disabled={busy} legend={t(lang, 'tool.options')} />
				{:else if !tool.editor && !tool.combine}
					<p class="help">{t(lang, 'tool.noOptions')}</p>
				{/if}
				{#if desktop && items.length > 1 && !tool.combine}
					<div class="field">
						<span class="label">{t(lang, 'batch.into')}</span>
						{#if folder}
							<div class="into"><Ui name="folder-simple" w="fill" /><bdi class="fname grow" title={folder.path}>{folder.path}</bdi>
								<button class="iconbtn sm" type="button" disabled={busy} onclick={() => (folder = null)} aria-label={t(lang, 'batch.clear')}><Ui name="x" /></button></div>
						{:else}
							<button class="btn act-soft wide" type="button" disabled={busy} onclick={async () => (folder = await chooseFolder())}><Ui name="folder-simple" />{t(lang, 'batch.choose')}</button>
						{/if}
						<small class="muted">{t(lang, 'batch.hint')}</small>
					</div>
				{/if}
				{#if editorError}<p class="errtx" role="alert"><Ui name="warning-circle" w="fill" />{editorError}</p>{/if}
				</div>
				<div class="cta">
					{#if busy}
						<button class="btn line big wide" type="button" onclick={cancel}><Ui name="x" w="bold" />{t(lang, 'tool.cancel')}</button>
					{:else}
						{#if blocked && pending}<p class="help" role="status">{t(lang, 'pack.wait')}</p>{/if}
						<!-- In the page editor the button stays quiet until something is on the page. -->
						<button class="btn {needsItem ? 'line' : 'act'} big wide" type="button" onclick={convert} disabled={!pending || blocked} data-testid="run">{actionOf(tool.id, lang)}</button>
					{/if}
				</div>
			{/if}
		</aside>
	{/if}
	<input
		bind:this={more}
		class="visually-hidden"
		type="file"
		multiple
		accept={acceptOf(tool)}
		tabindex="-1"
		aria-hidden="true"
		onchange={(e) => {
			add([...(e.currentTarget.files ?? [])]);
			e.currentTarget.value = '';
		}}
	/>
</div>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (leave = null)} />
{#if leave}
	<div class="scrim">
		<div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="lvt" aria-describedby="lvd" data-testid="leave">
			<h2 class="dtitle" id="lvt">{t(lang, 'tool.leaveTitle')}</h2>
			<p id="lvd">{t(lang, 'tool.leave')}</p>
			<div class="dacts">
				<button class="btn line" type="button" onclick={() => leave?.()} data-testid="leave-yes">{t(lang, 'tool.leaveYes')}</button>
				<button class="btn act" type="button" onclick={() => (leave = null)} {@attach focusIt} data-testid="leave-no">{t(lang, 'tool.leaveNo')}</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.into {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: var(--touch);
		padding-inline: 12px 4px;
		border-radius: var(--r-md);
		background: var(--h-tint, var(--sunk));
	}
	.into .fname {
		direction: ltr;
		text-align: start;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.stagein > .big {
		/* The whole page fits the pane, whatever its shape. */
		position: absolute;
		inset: 22px;
	}
	.stagein .big > :global(.fpre) {
		position: absolute;
		inset: 0;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
	}
	/* The options scroll; the main button under them stays on the screen. */
	.opts {
		display: flex;
		flex-direction: column;
		gap: var(--s4);
		flex: 0 1 auto;
		min-height: 0;
		overflow-y: auto;
		margin: -4px -8px;
		padding: 4px 8px 22px;
		/* Options that run under the main button fade out instead of being cut. */
		mask-image: linear-gradient(#000 calc(100% - 22px), transparent);
	}
	.side:has(.opts) {
		overflow: hidden;
	}
	.cta {
		flex: none;
	}
	.stagein .big :global(.sheet) {
		width: min(46%, 220px);
		font-size: 16px;
	}
	.over {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 20px;
		z-index: 3;
	}
	.dim {
		opacity: 0.3;
	}
	.sum {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.sum b {
		font-size: var(--fs-lg);
	}
	.scrolls {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
	.fcard .paper {
		max-width: 100px;
		box-shadow: none;
		background: none;
	}
	.fcard.wrong {
		background: var(--err-tint);
		box-shadow: inset 0 0 0 1.5px var(--err);
	}
	.fcard[draggable='true'] {
		cursor: grab;
	}
	.bad {
		color: var(--err) !important;
		font-weight: 500;
	}
	.badge.big {
		padding: 0;
	}
	.preview > :global(.fpre) {
		width: min(60%, 190px);
		max-height: 240px;
	}
	.preview :global(img) {
		max-height: 240px;
	}
	.bar.noend i {
		animation: working 1.1s ease-in-out infinite alternate;
	}
	@keyframes working {
		to {
			opacity: 0.4;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bar.noend i {
			animation: none;
		}
	}
	.pwform {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		justify-content: center;
		width: min(520px, 100%);
	}
	.pwform .input {
		flex: 1 1 220px;
	}
	.problem .acts {
		justify-content: center;
		margin-top: 8px;
	}
	@media (max-height: 500px) {
		.stagein > .big {
			inset: 8px;
		}
	}
	@media (max-width: 599.98px) {
		.stagein {
			height: 280px;
		}
		.opts {
			overflow: visible;
			padding-bottom: 4px;
			mask-image: none;
		}
		.side:has(.opts) {
			overflow: visible;
		}
		.scrolls {
			overflow: visible;
		}
	}
</style>
