<script lang="ts">
	import { t } from '../i18n';
	import type { Lang } from '../registry/types';
	import { BUNDLED } from '../site-config';
	import { api } from './api';

	/**
	 * Statistics (roadmap Stage 3 B4): runs per tool per day, success and failure, average time,
	 * device vs server, and searches that found no tool. Anonymous counters only (app/stats.py).
	 * Numbers first; the one bar per day is a single colour next to its number (never colour alone).
	 */
	let { lang }: { lang: Lang } = $props();

	type Tool = { tool: string; runs: number; ok: number; fail: number; avgMs: number; device: number; server: number };
	type Day = { day: string; device: number; server: number; ok: number; fail: number };
	type Stats = { days: number; perDay: Day[]; perTool: Tool[]; searches: { q: string; n: number }[] };

	let days = $state(14);
	let data = $state<Stats | null>(null);
	let error = $state('');

	$effect(() => {
		const d = days;
		error = '';
		api<Stats>(`/api/admin/stats?days=${d}`)
			.then((s) => (data = s))
			.catch(() => (error = t(lang, 'admin.err.unknown')));
	});

	const names = new Map(BUNDLED.tools.map((e) => [e.id, e]));
	const nameOf = (id: string) => names.get(id)?.[lang].name ?? id;
	const nf = $derived(new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en'));
	const pf = $derived(new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en', { style: 'percent', maximumFractionDigits: 1 }));
	const secs = (ms: number) => t(lang, 'admin.st.secs', { n: nf.format(Math.round(ms / 100) / 10) });

	const totals = $derived.by(() => {
		const all = data?.perTool ?? [];
		const runs = all.reduce((s, x) => s + x.runs, 0);
		const ok = all.reduce((s, x) => s + x.ok, 0);
		const ms = all.reduce((s, x) => s + x.avgMs * x.runs, 0);
		return {
			runs,
			ok,
			fail: runs - ok,
			device: all.reduce((s, x) => s + x.device, 0),
			server: all.reduce((s, x) => s + x.server, 0),
			avg: runs ? ms / runs : 0
		};
	});
	const maxDay = $derived(Math.max(1, ...(data?.perDay ?? []).map((d) => d.device + d.server)));
</script>

<section class="stats" aria-labelledby="st-h">
	<div class="head">
		<h2 id="st-h">{t(lang, 'admin.tab.stats')}</h2>
		<label>
			{t(lang, 'admin.st.range')}
			<select bind:value={days}>
				{#each [7, 14, 30, 90] as d (d)}<option value={d}>{t(lang, 'admin.st.days', { n: d })}</option>{/each}
			</select>
		</label>
	</div>
	<p class="muted">{t(lang, 'admin.st.help')}</p>
	{#if error}<p class="err" role="alert">{error}</p>{/if}

	{#if data}
		<dl class="tiles">
			<div><dt>{t(lang, 'admin.st.runs')}</dt><dd>{nf.format(totals.runs)}</dd></div>
			<div><dt>{t(lang, 'admin.st.success')}</dt><dd>{totals.runs ? pf.format(totals.ok / totals.runs) : '—'}</dd><dd class="sub">{t(lang, 'admin.st.okFail', { ok: nf.format(totals.ok), fail: nf.format(totals.fail) })}</dd></div>
			<div><dt>{t(lang, 'admin.st.device')}</dt><dd>{nf.format(totals.device)}</dd></div>
			<div><dt>{t(lang, 'admin.st.server')}</dt><dd>{nf.format(totals.server)}</dd></div>
			<div><dt>{t(lang, 'admin.st.avg')}</dt><dd>{totals.runs ? secs(totals.avg) : '—'}</dd></div>
		</dl>

		{#if !totals.runs}
			<p class="empty" role="status">{t(lang, 'admin.st.empty')}</p>
		{:else}
			<h3>{t(lang, 'admin.st.perDay')}</h3>
			<div class="scroll">
				<table>
					<thead><tr><th scope="col">{t(lang, 'admin.st.day')}</th><th scope="col">{t(lang, 'admin.st.runs')}</th><th scope="col">{t(lang, 'admin.st.device')}</th><th scope="col">{t(lang, 'admin.st.server')}</th><th scope="col">{t(lang, 'admin.st.failed')}</th></tr></thead>
					<tbody>
						{#each data.perDay as d (d.day)}
							<tr>
								<th scope="row" dir="ltr">{d.day}</th>
								<td class="barcell">
									<span class="track" aria-hidden="true"><span class="bar" style="inline-size: {((d.device + d.server) / maxDay) * 100}%"></span></span>
									<span class="num">{nf.format(d.device + d.server)}</span>
								</td>
								<td>{nf.format(d.device)}</td>
								<td>{nf.format(d.server)}</td>
								<td>{nf.format(d.fail)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<h3>{t(lang, 'admin.st.perTool')}</h3>
			<div class="scroll">
				<table>
					<thead>
						<tr>
							<th scope="col">{t(lang, 'admin.st.tool')}</th><th scope="col">{t(lang, 'admin.st.runs')}</th><th scope="col">{t(lang, 'admin.st.ok')}</th>
							<th scope="col">{t(lang, 'admin.st.failed')}</th><th scope="col">{t(lang, 'admin.st.avg')}</th><th scope="col">{t(lang, 'admin.st.device')}</th><th scope="col">{t(lang, 'admin.st.server')}</th>
						</tr>
					</thead>
					<tbody>
						{#each data.perTool as x (x.tool)}
							<tr>
								<th scope="row">{nameOf(x.tool)}</th>
								<td>{nf.format(x.runs)}</td><td>{nf.format(x.ok)}</td><td>{nf.format(x.fail)}</td>
								<td>{secs(x.avgMs)}</td><td>{nf.format(x.device)}</td><td>{nf.format(x.server)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}

		<h3>{t(lang, 'admin.st.searches')}</h3>
		{#if data.searches.length}
			<ol class="searches">
				{#each data.searches as s (s.q)}<li><span dir="auto">{s.q}</span> <span class="muted">× {nf.format(s.n)}</span></li>{/each}
			</ol>
		{:else}
			<p class="muted">{t(lang, 'admin.st.noSearches')}</p>
		{/if}
	{/if}
</section>

<style>
	.stats {
		display: grid;
		gap: var(--space-3);
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	h2 {
		font-size: 1.2rem;
	}
	h3 {
		font-size: 1rem;
		margin-top: var(--space-4);
	}
	select {
		min-height: 36px;
		margin-inline-start: var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
	}
	.muted {
		color: var(--muted);
		font-size: 0.85rem;
	}
	.err {
		color: var(--danger, #b42318);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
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
	dd.sub {
		font-size: 0.8rem;
		font-weight: 400;
		color: var(--muted);
	}
	.empty {
		padding: var(--space-4);
		background: var(--surface);
		border: 1px dashed var(--border);
		border-radius: var(--radius-sm);
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
	}
	th,
	td {
		padding: var(--space-1) var(--space-2);
		border-bottom: 1px solid var(--border);
		text-align: start;
		white-space: nowrap;
	}
	thead th {
		color: var(--muted);
		font-weight: 600;
	}
	tbody th {
		font-weight: 600;
	}
	.barcell {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 10rem;
	}
	.track {
		display: block;
		inline-size: 8rem;
		flex: none;
	}
	.bar {
		display: block;
		block-size: 10px;
		min-inline-size: 2px;
		border-radius: 0 4px 4px 0;
		background: var(--accent);
	}
	:global([dir='rtl']) .bar {
		border-radius: 4px 0 0 4px;
	}
	.searches {
		margin: 0;
		padding-inline-start: var(--space-6);
		display: grid;
		gap: var(--space-1);
	}
</style>
