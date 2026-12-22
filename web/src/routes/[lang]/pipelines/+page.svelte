<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import DropZone from '#lib/components/DropZone.svelte';
	import Tile from '#lib/components/Tile.svelte';
	import Ui from '#lib/components/Ui.svelte';
	import OptionsForm from '#lib/components/OptionsForm.svelte';
	import ProgressBar from '#lib/components/ProgressBar.svelte';
	import ResultList, { type Item } from '#lib/components/ResultList.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { errorVars, serverCapabilities } from '#lib/config.ts';
	import { takeHandoff } from '#lib/handoff.ts';
	import { saveAll } from '#lib/save.ts';
	import { keepResults } from '#lib/recent.svelte.ts';
	import { GROUPS, short } from '#lib/tools-ui.ts';
	import { formatSize, t } from '#lib/i18n/index.ts';
	import {
		accepts,
		chainError,
		defaults,
		loadChains,
		nextTools,
		PRESETS,
		runChain,
		saveChains,
		storableSteps,
		type Chain,
		type RunStep
	} from '#lib/pipeline.ts';
	import { optionsOf } from '#lib/registry/merged.ts';
	import { formatList, runTool, toolById } from '#lib/registry/tools.ts';
	import { ConvertError, type FileData, type OptionSpec, type Options, type Tool } from '#lib/registry/types.ts';
	import { prepare } from '#lib/workers/prepare.ts';
	import { acceptOf, createRunner } from '#lib/workers/runner.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);

	type UiStep = { uid: number; tool: Tool; options: Options };
	let uid = 0;
	let steps = $state<UiStep[]>([]);
	let saved = $state<Chain[]>([]);
	let caps = $state(new Set<string>());
	let files = $state<File[]>([]);
	let name = $state('');
	let savedOk = $state(false);
	let missing = $state<{ step: number; id: string } | null>(null);
	let items = $state<Item[]>([]);
	let busy = $state(false);
	let stepNow = $state(0);
	let ratio = $state(0);

	const runner = createRunner();
	onDestroy(runner.dispose);

	onMount(async () => {
		saved = loadChains();
		const shared = takeHandoff();
		if (shared.length) files = shared;
		caps = await serverCapabilities();
	});

	/** Tools worth a tap as the next step: the everyday ones that take what comes out now. */
	const EVERYDAY = ['merge-pdf', 'compress-pdf', 'pdf-page-numbers', 'watermark-pdf', 'protect-pdf', 'ocr-pdf', 'image-to-pdf', 'compress-image', 'resize-image', 'convert-to-jpg', 'remove-background', 'clean-data', 'remove-duplicates', 'excel-to-csv', 'pdf-to-image'];
	const usable = (tool: Tool) => tool.runtime === 'browser' || caps.has(tool.id);
	const plain = $derived(steps.map((s) => ({ tool: s.tool.id, options: s.options })));
	const problem = $derived(steps.length ? chainError(plain) : null);
	const mismatchAt = $derived(problem?.startsWith('mismatch:') ? Number(problem.split(':')[1]) : -1);
	const choices = $derived(nextTools(plain).filter(usable));
	const quick = $derived(EVERYDAY.filter((id) => choices.some((x) => x.id === id) && !steps.some((s) => s.tool.id === id)).slice(0, 9));
	const first = $derived(steps[0]?.tool);
	const shown = (s: UiStep) =>
		optionsOf(s.tool, !!s.tool.via && caps.has(s.tool.via.tool)).filter((o: OptionSpec) => !o.when || o.when.in.includes(s.options[o.when.id] as string));

	/** The builder and the run, shown once a chain is open. */
	let open = $state(false);
	let workArea = $state<HTMLElement>();
	async function show() {
		open = true;
		await tick();
		workArea?.scrollIntoView({ block: 'start' });
	}
	function blank() {
		steps = [];
		name = '';
		items = [];
		savedOk = false;
		show();
	}

	function load(chain: Chain) {
		steps = chain.steps.map((s) => {
			const tool = toolById(s.tool)!;
			return { uid: ++uid, tool, options: { ...defaults(tool), ...s.options } };
		});
		name = chain.name[lang];
		items = [];
		savedOk = false;
		show();
	}

	function add(e: Event) {
		const select = e.currentTarget as HTMLSelectElement;
		addTool(select.value);
		select.value = '';
	}
	function addTool(id: string) {
		const tool = toolById(id);
		if (!tool) return;
		steps.push({ uid: ++uid, tool, options: defaults(tool) });
		savedOk = false;
	}

	function move(i: number, by: -1 | 1) {
		const j = i + by;
		if (j < 0 || j >= steps.length) return;
		[steps[i], steps[j]] = [steps[j], steps[i]];
	}

	function save() {
		const label = name.trim() || steps.map((s) => s.tool.i18n[lang].title).join(lang === 'ar' ? ' ← ' : ' → ');
		const chain: Chain = { id: `c${Date.now()}`, name: { ar: label, en: label }, steps: storableSteps($state.snapshot(plain) as typeof plain) };
		saved = [...saved, chain];
		saveChains(saved);
		savedOk = true;
	}

	function forget(id: string) {
		saved = saved.filter((c) => c.id !== id);
		saveChains(saved);
	}

	/** One step's work: worker engines in the browser, a request for server tools. */
	const runStep: RunStep = (step, inputs, options, progress) =>
		// Some choices are another tool's work (the strongest PDF compression).
		runTool(step, $state.snapshot(options) as Options, async (tool, chosen) => {
			const opts = { ...tool.params, ...chosen, uiLang: lang };
			// Where two ways may run, each gets its own copy: the bytes are handed over to the worker.
			const mine = step.via?.own ? inputs.map((f) => ({ ...f, bytes: f.bytes.slice() })) : inputs;
			if (tool.runtime === 'server') return (await tool.load()).convert(mine[0], opts, progress);
			return runner.runData(tool.engine, tool.combine ? mine : mine[0], opts, progress);
		});

	async function run() {
		for (const [i, s] of steps.entries()) {
			const need = shown(s).find((o) => (o.type === 'image' || (o.type === 'text' && o.required)) && !String(s.options[o.id] ?? '').trim());
			if (need) {
				missing = { step: i, id: need.id };
				document.getElementById(`s${s.uid}-${need.id}`)?.focus();
				return;
			}
		}
		missing = null;
		busy = true;
		const job: Item = {
			id: Date.now(),
			file: files[0],
			label: t(lang, 'pipe.result', { n: files.length }),
			inputSize: files.reduce((n, f) => n + f.size, 0),
			status: 'working',
			progress: 0,
			outputs: []
		};
		items = [job];
		const row = items[0];
		try {
			let inputs: FileData[];
			try {
				inputs = await Promise.all(files.map(prepare));
			} catch {
				throw new ConvertError('corrupted');
			}
			row.outputs = await runChain(
				steps.map((s) => ({ tool: s.tool, options: s.options })),
				inputs,
				runStep,
				(r, i) => {
					row.progress = r;
					ratio = r;
					stepNow = i;
				}
			);
			row.status = 'done';
			keepResults(steps.at(-1)!.tool.id, row.outputs);
		} catch (e) {
			row.status = 'error';
			row.error = e instanceof ConvertError ? e.code : 'unknown';
			if (row.error === 'unknown') console.error('[office-lab] chain:', e);
		}
		busy = false;
	}

	function again() {
		files = [];
		items = [];
	}
</script>

<Seo {lang} title="{t(lang, 'pipe.title')} — {t(lang, 'app.name')}" desc={t(lang, 'pipe.desc')} path="pipelines/" />

<div class="page">
	<header class="phead">
		<h1 class="h1">{t(lang, 'pipe.title')}</h1>
		<button class="btn" type="button" onclick={blank}><Ui name="plus" w="bold" />{t(lang, 'pipe.new')}</button>
	</header>
	<p class="muted lead">{t(lang, 'pipe.lead')}</p>

	{#snippet chainCard(c: Chain, own: boolean)}
		<div class="chain card">
			<button class="pickchain" type="button" onclick={() => load(c)} aria-label={c.name[lang]}>
				<span class="h2" dir="auto">{c.name[lang]}</span>
				<span class="steps">
					{#each c.steps as s, i (i)}
						{#if i}<span class="arw"><Ui name="arrow-left" w="bold" /></span>{/if}
						<span class="step"><Tile id={s.tool} /><span>{short(s.tool, lang)}</span></span>
					{/each}
				</span>
				<span class="btn soft"><Ui name="play" w="fill" />{t(lang, 'pipe.use')}</span>
			</button>
			{#if own}
				<button class="iconbtn del" type="button" onclick={() => forget(c.id)} aria-label={t(lang, 'pipe.delete', { name: c.name[lang] })}><Ui name="trash" /></button>
			{/if}
		</div>
	{/snippet}

	{#if saved.length}
		<h2 class="day">{t(lang, 'pipe.saved')}</h2>
		<div class="chgrid">{#each saved as c (c.id)}{@render chainCard(c, true)}{/each}</div>
		<h2 class="day">{t(lang, 'pipe.ready')}</h2>
	{/if}
	<div class="chgrid">{#each PRESETS as c (c.id)}{@render chainCard(c, false)}{/each}</div>

	{#if open}
		<div class="builder" bind:this={workArea}>
			<section class="card pad stack" aria-labelledby="steps">
				<h2 class="h2" id="steps">{t(lang, 'pipe.steps')}</h2>
				{#if !steps.length}<p class="muted">{t(lang, 'pipe.empty')}</p>{/if}
				<ol class="blist">
					{#each steps as s, i (s.uid)}
						<li class="bitem" class:bad={mismatchAt === i}>
							<div class="bhead">
								<span class="ordn">{i + 1}</span>
								<Tile id={s.tool.id} size="s" />
								<h3 class="grow">{s.tool.i18n[lang].title}</h3>
								<span class="acts3">
									<button class="iconbtn sm" type="button" disabled={busy || i === 0} onclick={() => move(i, -1)} aria-label={t(lang, 'pipe.up', { n: i + 1 })}><Ui name="arrow-up" /></button>
									<button class="iconbtn sm" type="button" disabled={busy || i === steps.length - 1} onclick={() => move(i, 1)} aria-label={t(lang, 'pipe.down', { n: i + 1 })}><Ui name="arrow-down" /></button>
									<button class="iconbtn sm" type="button" disabled={busy} onclick={() => steps.splice(i, 1)} aria-label={t(lang, 'pipe.remove', { n: i + 1 })}><Ui name="x" /></button>
								</span>
							</div>
							{#if mismatchAt === i}<p class="errtx" role="alert"><Ui name="warning-circle" w="fill" />{t(lang, 'pipe.mismatch', { n: i + 1 })}</p>{/if}
							{#if shown(s).length}
								<OptionsForm {lang} specs={shown(s)} bind:options={s.options} missing={missing?.step === i ? missing.id : null} disabled={busy} legend={t(lang, 'tool.options')} prefix="s{s.uid}-" />
							{/if}
						</li>
					{/each}
				</ol>
				<div class="field">
					<label class="label" for="add-step">{t(lang, steps.length ? 'pipe.add' : 'pipe.addFirst')}</label>
					{#if quick.length}
						<div class="pickgrid">
							{#each quick as id (id)}
								<button class="tool" type="button" disabled={busy} onclick={() => addTool(id)} aria-label="{t(lang, 'pipe.add')}: {toolById(id)!.i18n[lang].title}"><Tile {id} /><span class="tname">{short(id, lang)}</span></button>
							{/each}
						</div>
					{/if}
					<select id="add-step" class="input" onchange={add} disabled={busy} data-testid="add-step">
						<option value="">{t(lang, 'pipe.pick')}</option>
						{#each GROUPS as g (g.id)}
							{@const list = g.tools.filter((x) => choices.some((c) => c.id === x.id))}
							{#if list.length}
								<optgroup label={g[lang]}>{#each list as x (x.id)}<option value={x.id}>{toolById(x.id)!.i18n[lang].title}</option>{/each}</optgroup>
							{/if}
						{/each}
					</select>
				</div>
			</section>

			<div class="stack">
				{#if first && !problem}
					<section class="card pad stack run">
						{#if !items.length}
							{#if files.length}
								<ul class="given">
									{#each files as f, i (i)}
										<li class:bad={!accepts(first, f)}>
											<span class="fname grow">{f.name}</span><span class="muted">{formatSize(lang, f.size)}</span>
											<button class="iconbtn sm" type="button" onclick={() => files.splice(i, 1)} aria-label={t(lang, 'drop.remove', { name: f.name })}><Ui name="x" /></button>
										</li>
									{/each}
								</ul>
								<button class="btn big wide" type="button" onclick={run} disabled={busy || !files.some((f) => accepts(first, f))}><Ui name="play" w="fill" />{t(lang, 'pipe.run')}</button>
								<button class="btn ghost wide" type="button" onclick={() => (files = [])}>{t(lang, 'pipe.clear')}</button>
							{:else}
								<DropZone {lang} accept={acceptOf(first)} formats={formatList(first.from).join(lang === 'ar' ? '، ' : ', ')} maxMB={first.maxMB} onfiles={(f) => (files = f)} />
							{/if}
						{:else}
							{#if busy}
								<p role="status">{t(lang, 'pipe.running', { n: stepNow + 1, total: steps.length, name: steps[stepNow]?.tool.i18n[lang].title ?? '' })}</p>
								<ProgressBar value={ratio} label={t(lang, 'pipe.run')} />
							{/if}
							<ResultList {lang} {items} maxMB={first.maxMB} vars={errorVars()} />
							{#if !busy}
								{#if items[0].outputs.length > 1}<button class="btn big wide" type="button" onclick={() => saveAll(lang, items[0].outputs)}><Ui name="floppy-disk" w="fill" />{t(lang, 'result.downloadAll')}</button>{/if}
								<button class="btn ghost wide" type="button" onclick={again}>{t(lang, 'tool.again')}</button>
							{/if}
						{/if}
					</section>
					<section class="card pad stack">
						<div class="field">
							<label class="label" for="chain-name">{t(lang, 'pipe.name')}</label>
							<div class="input"><input id="chain-name" type="text" dir="auto" bind:value={name} oninput={() => (savedOk = false)} /></div>
						</div>
						<button class="btn soft wide" type="button" onclick={save}><Ui name="floppy-disk" />{t(lang, 'pipe.save')}</button>
						{#if savedOk}<span class="okay" role="status">{t(lang, 'pipe.savedOk')}</span>{/if}
					</section>
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.lead {
		margin: -6px 4px 14px;
	}
	.chain {
		position: relative;
		padding: 0;
	}
	.pickchain {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 14px;
		width: 100%;
		height: 100%;
		padding: 18px;
		border-radius: inherit;
		text-align: start;
	}
	.pickchain .h2 {
		padding-inline-end: 44px;
	}
	.pickchain .btn {
		margin-top: auto;
	}
	.pickchain:hover {
		box-shadow: var(--sh-raise);
	}
	.del {
		position: absolute;
		inset-block-start: 6px;
		inset-inline-end: 6px;
	}
	.builder {
		margin-top: 20px;
		scroll-margin-top: 14px;
		grid-template-columns: minmax(0, 1fr) minmax(300px, 420px);
	}
	@media (max-width: 1023.98px) {
		.builder {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.blist,
	.given {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}
	.bitem {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 14px;
		padding: 12px 14px;
		border-radius: var(--r-md);
		box-shadow: inset 0 0 0 1.5px var(--line);
	}
	.bitem.bad {
		box-shadow: inset 0 0 0 2px var(--err);
	}
	.bhead {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.bhead h3 {
		font-size: var(--fs-md);
		font-weight: 600;
	}
	.ordn {
		min-width: 1.2em;
		font-weight: 700;
		color: var(--muted);
	}
	.acts3 {
		display: flex;
	}
	.given li {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.given li.bad {
		color: var(--err);
	}
	.okay {
		color: var(--ok);
		font-weight: 600;
		text-align: center;
	}
	select.input {
		width: 100%;
		border: 0;
	}
	select option,
	select optgroup {
		background: var(--card);
		color: var(--ink);
	}
</style>
