<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { formatSize, t } from '../i18n';
	import type { Lang } from '../registry/types';
	import { api } from './api';

	/** Server health (roadmap Stage 3 B5): temp files, the queue, the last clean-up, and "clean now". */
	let { lang }: { lang: Lang } = $props();

	type Health = {
		tempBytes: number;
		space: { total: number; free: number };
		activeJobs: number;
		queue: { running: number; heavyRunning: number; waiting: number };
		lastCleanup: { at: number; removed: number };
		deleteAfterMin: number;
	};

	let h = $state<Health | null>(null);
	let error = $state('');
	let msg = $state('');
	let busy = $state(false);
	let timer: ReturnType<typeof setInterval>;

	async function refresh() {
		try {
			h = await api<Health>('/api/admin/health');
			error = '';
		} catch {
			error = t(lang, 'admin.err.unknown');
		}
	}
	onMount(() => {
		refresh();
		timer = setInterval(refresh, 10_000);
	});
	onDestroy(() => clearInterval(timer));

	async function clean() {
		busy = true;
		msg = '';
		try {
			const r = await api<Health & { removed: number }>('/api/admin/cleanup', { method: 'POST' });
			h = r;
			msg = t(lang, 'admin.h.cleaned', { n: r.removed });
		} catch {
			error = t(lang, 'admin.err.unknown');
		} finally {
			busy = false;
		}
	}

	const when = (at: number) =>
		at ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'medium' }).format(at * 1000) : '—';
	const nf = $derived(new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en'));
</script>

<section class="health" aria-labelledby="h-h">
	<div class="head">
		<h2 id="h-h">{t(lang, 'admin.tab.health')}</h2>
		<button class="btn" type="button" onclick={refresh}>{t(lang, 'admin.h.refresh')}</button>
	</div>
	{#if error}<p class="err" role="alert">{error}</p>{/if}
	{#if h}
		<dl class="tiles">
			<div><dt>{t(lang, 'admin.h.temp')}</dt><dd>{formatSize(lang, h.tempBytes)}</dd><dd class="sub">{t(lang, 'admin.h.free', { free: formatSize(lang, h.space.free), total: formatSize(lang, h.space.total) })}</dd></div>
			<div><dt>{t(lang, 'admin.h.waiting')}</dt><dd>{nf.format(h.queue.waiting)}</dd></div>
			<div><dt>{t(lang, 'admin.h.running')}</dt><dd>{nf.format(h.queue.running)}</dd><dd class="sub">{t(lang, 'admin.h.heavy', { n: nf.format(h.queue.heavyRunning) })}</dd></div>
			<div><dt>{t(lang, 'admin.h.last')}</dt><dd class="time">{when(h.lastCleanup.at)}</dd><dd class="sub">{t(lang, 'admin.h.removed', { n: nf.format(h.lastCleanup.removed) })}</dd></div>
		</dl>
		<p class="muted">{t(lang, 'admin.h.help', { min: h.deleteAfterMin })}</p>
		<div class="row">
			<button class="btn btn-primary" type="button" onclick={clean} disabled={busy}>{t(lang, 'admin.h.clean')}</button>
			<p class="ok" role="status">{msg}</p>
		</div>
	{/if}
</section>

<style>
	.health {
		display: grid;
		gap: var(--space-3);
	}
	.head,
	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.row {
		justify-content: start;
	}
	h2 {
		font-size: 1.2rem;
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
		gap: var(--space-2);
		margin: 0;
	}
	.tiles div {
		padding: var(--space-3);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
	}
	dt {
		color: var(--muted);
		font-size: 0.85rem;
	}
	dd {
		margin: 0;
		font-size: 1.5rem;
		font-weight: 800;
	}
	dd.time {
		font-size: 1rem;
	}
	dd.sub {
		font-size: 0.8rem;
		font-weight: 400;
		color: var(--muted);
	}
	.muted {
		color: var(--muted);
		font-size: 0.85rem;
	}
	.err {
		color: var(--danger, #b42318);
	}
	.ok {
		color: var(--accent-strong);
	}
</style>
