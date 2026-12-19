<script lang="ts">
	import { t } from '../i18n';
	import { toWesternDigits } from '../office/arabic-text';
	import { CURRENCIES, tafqeet } from '../office/tafqeet';
	import type { Lang } from '../registry/types';
	import CopyButton from './CopyButton.svelte';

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
	const money = (n: number) =>
		new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(round(n));
	const words = $derived(valid ? tafqeet(round(total), CURRENCIES.find((c) => c.code === code) ?? null) : '');
</script>

<div class="w-panel">
	<div class="w-grid">
		<label class="w-field"><span>{t(lang, 'w.vat.amount')}</span><input type="text" inputmode="decimal" dir="ltr" bind:value={raw} aria-invalid={!amountOk} data-testid="vat-amount" /></label>
		<label class="w-field"><span>{t(lang, 'w.vat.rate')}</span><input type="text" inputmode="decimal" dir="ltr" autocomplete="off" bind:value={rawRate} aria-invalid={rawRate.trim() !== '' && !rateOk} data-testid="vat-rate" /></label>
		<label class="w-field">
			<span>{t(lang, 'w.vat.mode')}</span>
			<select bind:value={mode} data-testid="vat-mode">
				<option value="add">{t(lang, 'w.vat.add')}</option>
				<option value="remove">{t(lang, 'w.vat.remove')}</option>
			</select>
		</label>
		<label class="w-field">
			<span>{t(lang, 'w.taf.currency')}</span>
			<select bind:value={code} data-testid="vat-currency">
				<option value="">{t(lang, 'w.taf.none')}</option>
				{#each CURRENCIES as c (c.code)}<option value={c.code}>{c.label[lang]}</option>{/each}
			</select>
		</label>
	</div>
	{#if valid}
		<dl class="table">
			<dt>{t(lang, 'w.vat.net')}</dt><dd data-testid="vat-net">{money(net)}</dd>
			<dt>{t(lang, 'w.vat.vat')} ({rate}%)</dt><dd data-testid="vat-vat">{money(vat)}</dd>
			<dt>{t(lang, 'w.vat.total')}</dt><dd class="total" data-testid="vat-total">{money(total)}</dd>
		</dl>
		<p class="w-out" dir="rtl" lang="ar">{words}</p>
		<div class="w-row"><CopyButton {lang} text={words} /></div>
	{:else if !amountOk}
		<p class="err" role="alert">{t(lang, 'w.taf.invalid')}</p>
	{:else if rawRate.trim() === ''}
		<p class="hint" role="status">{t(lang, 'w.vat.needRate')}</p>
	{:else}
		<p class="err" role="alert">{t(lang, 'w.vat.badRate')}</p>
	{/if}
</div>

<style>
	.err {
		color: var(--danger);
	}
	.hint {
		color: var(--muted);
	}
	.table {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: var(--space-2) var(--space-6);
		margin: 0;
		font-size: 1.05rem;
	}
	dt {
		color: var(--muted);
	}
	dd {
		margin: 0;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.total {
		color: var(--accent-strong);
		font-size: 1.25rem;
	}
</style>
