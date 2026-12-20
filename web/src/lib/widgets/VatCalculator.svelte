<script lang="ts">
	import { t } from '../i18n';
	import { toWesternDigits } from '../office/arabic-text';
	import { CURRENCIES, tafqeet } from '../office/tafqeet';
	import type { Lang } from '../registry/types';
	import CopyButton from './CopyButton.svelte';
	import Ui from '../components/Ui.svelte';

	let { lang }: { lang: Lang } = $props();

	// No country's rate is assumed: the visitor types theirs.
	let raw = $state('1000');
	let rawRate = $state('');
	let mode = $state<'add' | 'remove'>('add');
	let code = $state('');

	/** A typed number, with Arabic or Western digits; NaN when empty or not a number. */
	const parse = (s: string) => {
		const digits = toWesternDigits(s).replace(/[,،٬\s]/g, '').replace('٫', '.');
		return digits === '' ? NaN : Number(digits);
	};
	const ok = (n: number) => Number.isFinite(n) && n >= 0;
	const amount = $derived(parse(raw));
	const rate = $derived(parse(rawRate.replace(/[%٪]/g, '')));
	const amountOk = $derived(ok(amount) && amount < 1e12);
	const rateOk = $derived(ok(rate) && rate <= 1000);
	const valid = $derived(amountOk && rateOk);
	const round = (n: number) => Math.round(n * 100) / 100;
	const net = $derived(mode === 'add' ? amount : amount / (1 + rate / 100));
	const vat = $derived(net * (rate / 100));
	const total = $derived(net + vat);
	const unit = $derived(CURRENCIES.find((c) => c.code === code)?.label[lang] ?? '');
	const money = (n: number) =>
		new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(round(n));
	const words = $derived(valid ? tafqeet(round(total), CURRENCIES.find((c) => c.code === code) ?? null) : '');
</script>

<div class="calc">
	<section class="card pad stack">
		<div class="seg" role="radiogroup" aria-label={t(lang, 'w.vat.mode')}>
			{#each ['add', 'remove'] as const as m (m)}
				<button class:on={mode === m} role="radio" aria-checked={mode === m} type="button" onclick={() => (mode = m)} data-testid="vat-{m}">{t(lang, `w.vat.${m}`)}</button>
			{/each}
		</div>
		<div class="field">
			<label class="label" for="vat-amount">{t(lang, mode === 'add' ? 'w.vat.net' : 'w.vat.total')}</label>
			<div class="input xl" class:bad={!amountOk}>
				<input id="vat-amount" class="num" type="text" inputmode="decimal" bind:value={raw} aria-invalid={!amountOk} data-testid="vat-amount" />
			</div>
			{#if !amountOk}<p class="errtx" role="alert"><Ui name="warning-circle" w="fill" />{t(lang, 'w.taf.invalid')}</p>{/if}
		</div>
		<div class="field">
			<label class="label" for="vat-rate">{t(lang, 'w.vat.rate')}</label>
			<div class="input xl" class:bad={rawRate.trim() !== '' && !rateOk}>
				<input id="vat-rate" class="num" type="text" inputmode="decimal" autocomplete="off" bind:value={rawRate} aria-invalid={rawRate.trim() !== '' && !rateOk} data-testid="vat-rate" /><span class="unit">%</span>
			</div>
			{#if rawRate.trim() !== '' && !rateOk}<p class="errtx" role="alert"><Ui name="warning-circle" w="fill" />{t(lang, 'w.vat.badRate')}</p>
			{:else}<p class="help">{t(lang, 'w.vat.rateHint')}</p>{/if}
		</div>
		<div class="field">
			<label class="label" for="vat-cur">{t(lang, 'w.taf.currency')}</label>
			<select id="vat-cur" class="input" bind:value={code} data-testid="vat-currency">
				<option value="">{t(lang, 'w.taf.none')}</option>
				{#each CURRENCIES as c (c.code)}<option value={c.code}>{c.label[lang]}</option>{/each}
			</select>
		</div>
	</section>

	<section class="result" aria-live="polite">
		{#if valid}
			<div class="rline"><span>{t(lang, 'w.vat.net')}</span><b class="num" data-testid="vat-net">{money(net)}</b></div>
			<div class="rline"><span>{t(lang, 'w.vat.vat')} <span class="num">{rate}%</span></span><b class="num" data-testid="vat-vat">{money(vat)}</b></div>
			<div class="rtotal"><span>{t(lang, 'w.vat.total')}</span><span class="big"><span class="num" data-testid="vat-total">{money(total)}</span> <small>{unit}</small></span></div>
			<p class="words" dir="rtl" lang="ar">{words}</p>
			<div class="acts"><CopyButton {lang} text={words} /></div>
		{:else}
			<p role="status">{t(lang, 'w.vat.needRate')}</p>
		{/if}
	</section>
</div>

<style>
	.big small {
		font-size: var(--fs-lg);
	}
	select {
		width: 100%;
		border: 0;
	}
</style>
