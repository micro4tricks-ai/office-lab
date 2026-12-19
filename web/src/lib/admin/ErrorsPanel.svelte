<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '../i18n';
	import type { Lang } from '../registry/types';
	import { BUNDLED } from '../site-config';
	import { api } from './api';

	/** Error log (roadmap Stage 3 B6): time, tool and error type only — never files or names. */
	let { lang }: { lang: Lang } = $props();

	type Entry = { at: number; tool: string; code: string };
	let list = $state<Entry[] | null>(null);
	let error = $state('');

	async function load() {
		try {
			list = (await api<{ errors: Entry[] }>('/api/admin/errors?limit=300')).errors;
			error = '';
		} catch {
			error = t(lang, 'admin.err.unknown');
		}
	}
	onMount(load);

	const names = new Map(BUNDLED.tools.map((e) => [e.id, e]));
	const nameOf = (id: string) => names.get(id)?.[lang].name ?? id;
	const when = (at: number) =>
		new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'short', timeStyle: 'medium' }).format(at * 1000);
	/** The server's error codes, in words (the same texts visitors see). */
	const KNOWN = ['wrong-type', 'too-big', 'password', 'drm', 'corrupted', 'pages', 'nothing', 'busy', 'timeout', 'too-many-files', 'daily-limit', 'disabled', 'unknown'];
	const kind = (code: string) => (KNOWN.includes(code) ? t(lang, `admin.e.${code as 'unknown'}`) : code);
</script>

<section class="errors" aria-labelledby="e-h">
	<div class="head">
		<h2 id="e-h">{t(lang, 'admin.tab.errors')}</h2>
		<button class="btn" type="button" onclick={load}>{t(lang, 'admin.h.refresh')}</button>
	</div>
	<p class="muted">{t(lang, 'admin.e.help')}</p>
	{#if error}<p class="err" role="alert">{error}</p>{/if}
	{#if list && !list.length}
		<p class="empty" role="status">{t(lang, 'admin.e.none')}</p>
	{:else if list}
		<div class="scroll">
			<table>
				<thead><tr><th scope="col">{t(lang, 'admin.e.time')}</th><th scope="col">{t(lang, 'admin.st.tool')}</th><th scope="col">{t(lang, 'admin.e.type')}</th></tr></thead>
				<tbody>
					{#each list as e, i (i)}
						<tr><td dir="ltr">{when(e.at)}</td><th scope="row">{nameOf(e.tool)}</th><td><code>{e.code}</code> {kind(e.code)}</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>

<style>
	.errors {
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
	.muted {
		color: var(--muted);
		font-size: 0.85rem;
	}
	.err {
		color: var(--danger, #b42318);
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
	}
	thead th {
		color: var(--muted);
		font-weight: 600;
	}
	td[dir='ltr'] {
		white-space: nowrap;
	}
	code {
		font-size: 0.8rem;
		color: var(--muted);
		margin-inline-end: var(--space-1);
	}
</style>
