<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '../i18n';
	import type { Lang } from '../registry/types';
	import { BUNDLED, mergeConfig, safeLink, type Notice, type SiteConfig } from '../site-config';
	import { AdminError, api } from './api';

	/**
	 * Site settings (roadmap Stage 3 B3): the announcement banner and the business CTA (in the site
	 * config), and the server limits including the auto-delete minutes (PUT /api/admin/settings).
	 */
	let { lang }: { lang: Lang } = $props();

	const LIMITS = ['delete_after_min', 'max_mb', 'max_files', 'daily_jobs', 'concurrency', 'heavy_concurrency', 'job_timeout_s', 'queue_wait_s'] as const;
	type LimitKey = (typeof LIMITS)[number];
	type Settings = { limits: Record<LimitKey, number>; defaults: Record<LimitKey, number>; bounds: Record<LimitKey, { min: number; max: number }> };

	let cfg = $state<SiteConfig | null>(null);
	let s = $state<Settings | null>(null);
	let values = $state<Record<LimitKey, number>>({} as Record<LimitKey, number>);
	let msg = $state({ notices: '', limits: '' });
	let err = $state({ notices: '', limits: '' });

	onMount(async () => {
		try {
			const [{ config }, settings] = await Promise.all([
				api<{ config: SiteConfig | null }>('/api/admin/site-config'),
				api<Settings>('/api/admin/settings')
			]);
			cfg = mergeConfig(BUNDLED, config);
			s = settings;
			values = { ...settings.limits };
		} catch {
			err.notices = t(lang, 'admin.err.unknown');
		}
	});

	const linkOk = (n: Notice) => !n.link.trim() || safeLink(n.link) !== null;

	async function saveNotices(e: SubmitEvent) {
		e.preventDefault();
		if (!cfg) return;
		err.notices = msg.notices = '';
		if (!linkOk(cfg.banner) || !linkOk(cfg.cta)) {
			err.notices = t(lang, 'admin.set.badLink');
			return;
		}
		try {
			await api('/api/admin/site-config', { method: 'PUT', body: cfg });
			msg.notices = t(lang, 'admin.saved');
		} catch (e) {
			err.notices = t(lang, 'admin.saveFailed') + (e instanceof AdminError ? ` (${e.code})` : '');
		}
	}

	async function saveLimits(e: SubmitEvent) {
		e.preventDefault();
		if (!s) return;
		err.limits = msg.limits = '';
		const changes = Object.fromEntries(LIMITS.filter((k) => values[k] !== s!.limits[k]).map((k) => [k, Number(values[k])]));
		try {
			const r = await api<{ limits: Record<LimitKey, number> }>('/api/admin/settings', { method: 'PUT', body: changes });
			s.limits = r.limits;
			msg.limits = t(lang, 'admin.saved');
		} catch (e) {
			err.limits = t(lang, 'admin.set.badValue') + (e instanceof AdminError ? ` (${e.code})` : '');
		}
	}
</script>

{#snippet notice(n: Notice, key: 'banner' | 'cta')}
	<fieldset>
		<legend>{t(lang, `admin.set.${key}`)}</legend>
		<p class="muted">{t(lang, `admin.set.${key}Help`)}</p>
		<label class="check"><input type="checkbox" bind:checked={n.enabled} />{t(lang, 'admin.set.show')}</label>
		<label>{t(lang, 'admin.set.textAr')}<input type="text" dir="rtl" lang="ar" maxlength="300" bind:value={n.ar} /></label>
		<label>{t(lang, 'admin.set.textEn')}<input type="text" dir="ltr" lang="en" maxlength="300" bind:value={n.en} /></label>
		<label>
			{t(lang, 'admin.set.link')}
			<input type="text" dir="ltr" maxlength="500" placeholder="https://… /ar/about/" bind:value={n.link} aria-invalid={!linkOk(n)} />
		</label>
	</fieldset>
{/snippet}

<div class="settings">
	{#if cfg}
		<form onsubmit={saveNotices}>
			<h2>{t(lang, 'admin.set.notices')}</h2>
			{@render notice(cfg.banner, 'banner')}
			{@render notice(cfg.cta, 'cta')}
			{#if err.notices}<p class="err" role="alert">{err.notices}</p>{/if}
			<p class="ok" role="status">{msg.notices}</p>
			<button class="btn btn-primary" type="submit">{t(lang, 'admin.save')}</button>
		</form>
	{/if}

	{#if s}
		<form onsubmit={saveLimits}>
			<h2>{t(lang, 'admin.set.limits')}</h2>
			<p class="muted">{t(lang, 'admin.set.limitsHelp')}</p>
			<div class="grid">
				{#each LIMITS as k (k)}
					<label>
						{t(lang, `admin.lim.${k}`)}
						<input type="number" inputmode="numeric" min={s.bounds[k].min} max={s.bounds[k].max} step="1" required bind:value={values[k]} />
						<span class="muted">{t(lang, 'admin.set.range', { min: s.bounds[k].min, max: s.bounds[k].max, def: s.defaults[k] })}</span>
					</label>
				{/each}
			</div>
			{#if err.limits}<p class="err" role="alert">{err.limits}</p>{/if}
			<p class="ok" role="status">{msg.limits}</p>
			<button class="btn btn-primary" type="submit">{t(lang, 'admin.save')}</button>
		</form>
	{/if}
	{#if !cfg && err.notices}<p class="err" role="alert">{err.notices}</p>{/if}
</div>

<style>
	.settings {
		display: grid;
		gap: var(--space-8);
		max-width: 52rem;
	}
	form {
		display: grid;
		gap: var(--space-3);
	}
	h2 {
		font-size: 1.2rem;
	}
	fieldset {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface);
	}
	legend {
		font-weight: 700;
		padding-inline: var(--space-1);
	}
	label {
		display: grid;
		gap: var(--space-1);
		font-weight: 600;
		font-size: 0.9rem;
	}
	.check {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: 36px;
	}
	input[type='text'],
	input[type='number'] {
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
		font: inherit;
		font-weight: 400;
	}
	input[aria-invalid='true'] {
		border-color: var(--danger, #b42318);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: var(--space-3);
	}
	.muted {
		color: var(--muted);
		font-size: 0.8rem;
		font-weight: 400;
	}
	.err {
		color: var(--danger, #b42318);
	}
	.ok {
		color: var(--accent-strong);
		min-height: 1.2em;
	}
</style>
