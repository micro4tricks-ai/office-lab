<script lang="ts">
	import { t } from '../i18n';
	import type { FileData, Lang, OptionSpec, Options } from '../registry/types';
	import { prepare } from '../workers/prepare';
	import type { AssetKind } from '../assets.svelte';
	import SavedAssets from './SavedAssets.svelte';
	import Ui from './Ui.svelte';

	/**
	 * The options of one tool (or one step of a chain). `specs` are the options to show (already
	 * filtered by `when`); `missing` marks a required one left empty; `prefix` keeps ids unique
	 * when several forms share a page.
	 */
	let {
		lang,
		specs,
		options = $bindable(),
		missing = null,
		disabled = false,
		legend,
		prefix = 'opt-'
	}: {
		lang: Lang;
		specs: OptionSpec[];
		options: Options;
		missing?: string | null;
		disabled?: boolean;
		legend: string;
		prefix?: string;
	} = $props();

	/** A few choices are shown as cards to tap; more than this stay a menu. */
	const CARDS = 4;

	/** Image options filled from a saved logo / stamp: its name, shown next to the file field. */
	let fromSaved = $state<Record<string, string>>({});

	async function pickImage(id: string, e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		delete fromSaved[id];
		options[id] = file ? ((await prepare(file)) as FileData) : null;
	}

	async function useSaved(id: string, kind: AssetKind, file: File) {
		options[id] = (await prepare(file)) as FileData;
		fromSaved[id] = t(lang, `assets.use.${kind}`);
	}
</script>

<fieldset class="options" {disabled}>
	<legend class="visually-hidden">{legend}</legend>
	{#each specs as opt (opt.id)}
		{@const id = prefix + opt.id}
		{@const bad = missing === opt.id}
		{#if opt.type === 'checkbox'}
			<label class="sw" class:on={options[opt.id]}>
				<span class="stx">{opt.label[lang]}</span>
				<input {id} class="box" type="checkbox" role="switch" bind:checked={options[opt.id] as boolean} />
				<span class="track" aria-hidden="true"></span>
			</label>
		{:else}
			<div class="field">
				<label class="label" for={id}>
					{opt.label[lang]}
					{#if opt.type === 'range'}<output for={id} class="num">{options[opt.id]}{opt.unit ?? ''}</output>{/if}
				</label>
				{#if opt.type === 'select' && opt.choices.length <= CARDS}
					<!-- The menu stays for the keyboard and screen readers; the cards are the same choice to tap. -->
					<div class="cards">
						<select {id} class="visually-hidden" bind:value={options[opt.id]}>
							{#each opt.choices as c (c.value)}<option value={c.value}>{c.label[lang]}</option>{/each}
						</select>
						<div class="choices" aria-hidden="true">
							{#each opt.choices as c (c.value)}
								{@const on = options[opt.id] === c.value}
								<button class="choice" class:on type="button" tabindex="-1" {disabled} onclick={() => (options[opt.id] = c.value)}>
									<span class="radio">{#if on}<Ui name="check" w="bold" />{/if}</span><span class="ctx">{c.label[lang]}</span>
								</button>
							{/each}
						</div>
					</div>
				{:else if opt.type === 'select'}
					<select {id} class="input menu" bind:value={options[opt.id]}>
						{#each opt.choices as c (c.value)}<option value={c.value}>{c.label[lang]}</option>{/each}
					</select>
				{:else if opt.type === 'text'}
					<div class="input" class:bad>
						<input
							{id}
							type={opt.secret ? 'password' : 'text'}
							dir="auto"
							autocomplete={opt.secret ? 'off' : undefined}
							placeholder={opt.placeholder?.[lang]}
							aria-invalid={bad}
							aria-describedby={bad ? `${id}-err` : undefined}
							bind:value={options[opt.id]}
						/>
					</div>
					{#if bad}<span id="{id}-err" class="errtx" role="alert"><Ui name="warning-circle" w="fill" />{t(lang, 'tool.needValue')}</span>{/if}
				{:else if opt.type === 'color'}
					<input {id} class="colour" type="color" bind:value={options[opt.id]} />
				{:else if opt.type === 'image'}
					<input
						{id}
						class="file"
						type="file"
						accept={opt.accept ?? 'image/*'}
						aria-invalid={bad}
						aria-describedby={bad ? `${id}-err` : undefined}
						onchange={(e) => pickImage(opt.id, e)}
					/>
					{#if fromSaved[opt.id] && options[opt.id]}
						<span class="help" role="status">{t(lang, 'assets.using', { name: (options[opt.id] as FileData).name })}</span>
					{/if}
					{#if bad}<span id="{id}-err" class="errtx" role="alert"><Ui name="warning-circle" w="fill" />{t(lang, opt.accept ? 'tool.needFile' : 'tool.needImage')}</span>{/if}
					<SavedAssets {lang} kinds={['logo', 'stamp']} onuse={(kind, file) => useSaved(opt.id, kind, file)} />
				{:else if opt.type === 'range'}
					<input {id} class="range" type="range" min={opt.min} max={opt.max} step={opt.step ?? 1} bind:value={options[opt.id]} />
				{:else}
					<div class="input">
						<input {id} class="num" type="number" inputmode="numeric" min={opt.min} max={opt.max} step={opt.step ?? 1} bind:value={options[opt.id]} />
						{#if opt.unit}<span class="unit" dir="ltr">{opt.unit}</span>{/if}
					</div>
				{/if}
			</div>
		{/if}
	{/each}
</fieldset>

<style>
	.options {
		display: flex;
		flex-direction: column;
		gap: var(--s4);
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.options:disabled {
		opacity: 0.55;
	}
	.label {
		display: flex;
		justify-content: space-between;
		gap: 8px;
	}
	output {
		color: var(--accent-strong);
		font-weight: 700;
	}
	.cards {
		position: relative;
	}
	.cards:has(select:focus-visible) .choices {
		outline: 2.5px solid var(--accent);
		outline-offset: 3px;
		border-radius: var(--r-md);
	}
	.choice {
		min-height: 48px;
		padding-block: 6px;
		font-weight: 500;
	}
	.sw {
		position: relative;
		cursor: pointer;
		font-weight: 500;
	}
	/* The real checkbox covers the drawn switch, so it is what gets the tap and the focus. */
	.box {
		position: absolute;
		inset-inline-end: 0;
		width: 48px;
		height: 48px;
		margin: 0;
		opacity: 0;
		cursor: pointer;
		z-index: 1;
	}
	.box:focus-visible + .track {
		outline: 2.5px solid var(--accent);
		outline-offset: 2px;
	}
	.menu {
		width: 100%;
		border: 0;
		font-size: var(--fs-md);
		cursor: pointer;
	}
	.menu option {
		background: var(--card);
		color: var(--ink);
	}
	.range {
		width: 100%;
		min-height: var(--touch);
		accent-color: var(--accent);
	}
	.colour {
		width: 100%;
		height: var(--touch);
		padding: 4px;
		border: 1.5px solid var(--line-strong);
		border-radius: var(--r-md);
		background: var(--card);
	}
	.file {
		width: 100%;
		min-height: var(--touch);
		padding: 10px 12px;
		border: 1.5px dashed var(--h-line, var(--brand-line));
		border-radius: var(--r-md);
		background: var(--h-tint, var(--brand-wash));
		font-size: var(--fs-sm);
	}
	.file::file-selector-button {
		margin-inline-end: 10px;
		padding: 4px 12px;
		border: 0;
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--accent-strong);
		font: inherit;
		font-weight: 600;
	}
</style>
