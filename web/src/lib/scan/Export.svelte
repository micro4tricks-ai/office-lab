<script lang="ts" module>
	import type { Quality } from './quality';
	export type Choice = { name: string; format: 'pdf' | 'jpg' | 'png'; pageSize: 'a4' | 'letter' | 'fit'; quality: Quality; ocr: boolean; password: string };
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import Ui from '../components/Ui.svelte';
	import { formatSize, t } from '../i18n';
	import type { Lang } from '../registry/types';

	/** The export sheet: name, format, paper, quality with its expected size, searchable text, password. */
	let {
		lang,
		choice = $bindable(),
		sizes,
		progress,
		error,
		onsave,
		oncancel,
		onclose
	}: {
		lang: Lang;
		choice: Choice;
		sizes: Partial<Record<Quality, number>>;
		/** 0…1 while the file is being made. */
		progress: number | null;
		error: string;
		onsave: () => void;
		oncancel: () => void;
		onclose: () => void;
	} = $props();

	let locked = $state(untrack(() => !!choice.password));
	let show = $state(false);
	const pdf = $derived(choice.format === 'pdf');
	const missing = $derived(pdf && locked && !choice.password);
	const close = () => progress === null && onclose();
	let dialog: HTMLElement;
	$effect(() => dialog.focus());
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} />
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="scrim" onclick={(e) => e.target === e.currentTarget && close()}>
	<div class="dialog wide" role="dialog" aria-modal="true" aria-labelledby="xt" tabindex="-1" bind:this={dialog}>
		<span class="grab"></span>
		<div class="row">
			<h2 class="dtitle grow" id="xt">{t(lang, 'scan.exportTitle')}</h2>
			{#if progress === null}<button class="iconbtn" type="button" onclick={onclose} aria-label={t(lang, 'nav.close')}><Ui name="x" /></button>{/if}
		</div>
		{#if progress !== null}
			<div class="making" role="status">
				<div class="pct num">{Math.round(progress * 100)}%</div>
				<strong>{t(lang, choice.ocr && pdf ? 'scan.reading' : 'scan.making')}</strong>
				<div class="bar" style="--p:{Math.max(3, progress * 100)}%"><i></i></div>
				<button class="btn line" type="button" onclick={oncancel}>{t(lang, 'tool.cancel')}</button>
			</div>
		{:else}
			<div class="field">
				<label class="label" for="xn">{t(lang, 'scan.name')}</label>
				<div class="input"><input id="xn" bind:value={choice.name} maxlength="120" dir="auto" /><span class="unit" dir="ltr">.{choice.format}</span></div>
			</div>
			<div class="xrow">
				<div class="field">
					<span class="label">{t(lang, 'scan.format')}</span>
					<div class="seg" role="group" aria-label={t(lang, 'scan.format')}>
						{#each ['pdf', 'jpg', 'png'] as const as f (f)}
							<button class:on={choice.format === f} aria-pressed={choice.format === f} type="button" onclick={() => (choice.format = f)}>{f.toUpperCase()}</button>
						{/each}
					</div>
				</div>
				{#if pdf}
					<div class="field">
						<span class="label">{t(lang, 'scan.paper')}</span>
						<div class="seg" role="group" aria-label={t(lang, 'scan.paper')}>
							{#each ['a4', 'letter', 'fit'] as const as s (s)}
								<button class:on={choice.pageSize === s} aria-pressed={choice.pageSize === s} type="button" onclick={() => (choice.pageSize = s)}>{t(lang, `scan.p.${s}`)}</button>
							{/each}
						</div>
					</div>
				{/if}
			</div>
			<div class="field">
				<span class="label">{t(lang, choice.format === 'png' ? 'scan.quality' : 'scan.qualitySize')}</span>
				<div class="seg q3" role="group" aria-label={t(lang, 'scan.quality')}>
					{#each ['small', 'medium', 'high'] as const as q (q)}
						<button class:on={choice.quality === q} aria-pressed={choice.quality === q} type="button" onclick={() => (choice.quality = q)}>
							{t(lang, `scan.q.${q}`)}{#if choice.format !== 'png'}<small>{sizes[q] ? `≈ ${formatSize(lang, sizes[q])}` : '…'}</small>{/if}
						</button>
					{/each}
				</div>
			</div>
			{#if pdf}
				<button class="sw" class:on={choice.ocr} role="switch" aria-checked={choice.ocr} type="button" onclick={() => (choice.ocr = !choice.ocr)}>
					<span class="stx"><strong>{t(lang, 'scan.ocr2')}</strong><small>{t(lang, 'scan.ocrHint2')}</small></span><span class="track"></span>
				</button>
				<button class="sw" class:on={locked} role="switch" aria-checked={locked} type="button" onclick={() => ((locked = !locked), (choice.password = ''))}>
					<span class="stx"><strong>{t(lang, 'scan.lock')}</strong></span><span class="track"></span>
				</button>
				{#if locked}
					<div class="field">
						<label class="label" for="xp">{t(lang, 'scan.password')}</label>
						<div class="input">
							<input id="xp" type={show ? 'text' : 'password'} autocomplete="new-password" bind:value={choice.password} dir="ltr" />
							<button class="iconbtn sm" type="button" aria-pressed={show} aria-label={t(lang, 'scan.showPassword')} onclick={() => (show = !show)}><Ui name={show ? 'eye-slash' : 'eye'} /></button>
						</div>
						<small class="muted">{t(lang, 'scan.passwordHint')}</small>
					</div>
				{/if}
			{/if}
			{#if error}<p class="errtx" role="alert"><Ui name="warning-circle" w="fill" />{error}</p>{/if}
			<div class="dacts">
				<button class="btn big wide" type="button" onclick={onsave} disabled={missing || !choice.name.trim()}><Ui name="check" w="bold" />{t(lang, 'scan.make', { format: choice.format.toUpperCase() })}</button>
			</div>
		{/if}
	</div>
</div>

<style>
	.dialog:focus {
		outline: none;
	}
	.making {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		padding: 12px 0;
		text-align: center;
	}
	.making .pct {
		font-size: var(--fs-3xl);
		font-weight: 700;
		line-height: 1.1;
	}
	.making .bar {
		width: 100%;
	}
</style>
