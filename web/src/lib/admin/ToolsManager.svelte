<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '../components/Icon.svelte';
	import { t } from '../i18n';
	import { CATEGORIES, type Lang } from '../registry/types';
	import { BUNDLED, mergeConfig, type SiteConfig, type ToolEntry } from '../site-config';
	import { AdminError, api } from './api';

	/**
	 * Tools manager (roadmap Stage 3 B2): switch tools on/off, drag to reorder, mark featured,
	 * change category, edit the Arabic and English name and description. Saves the same
	 * site-config structure the homepage renders from (PUT /api/admin/site-config).
	 */
	let { lang }: { lang: Lang } = $props();

	let cfg = $state<SiteConfig | null>(null);
	let tools = $state<ToolEntry[]>([]);
	let filter = $state('');
	let open = $state<string | null>(null);
	let dirty = $state(false);
	let status = $state('');
	let error = $state('');
	let dragId = $state<string | null>(null);

	const shown = $derived(
		filter.trim()
			? tools.filter((e) => `${e.id} ${e.ar.name} ${e.en.name}`.toLowerCase().includes(filter.trim().toLowerCase()))
			: tools
	);
	const featuredCount = $derived(tools.filter((e) => e.featured && e.enabled).length);

	async function load() {
		error = '';
		try {
			const { config } = await api<{ config: SiteConfig | null }>('/api/admin/site-config');
			cfg = mergeConfig(BUNDLED, config);
			tools = [...cfg.tools].sort((a, b) => a.order - b.order);
			dirty = false;
		} catch (e) {
			error = t(lang, 'admin.err.unknown') + (e instanceof AdminError ? ` (${e.code})` : '');
		}
	}
	onMount(load);

	function changed() {
		dirty = true;
		status = '';
	}

	function moveTo(id: string, to: number) {
		const from = tools.findIndex((e) => e.id === id);
		if (from < 0 || to < 0 || to >= tools.length || from === to) return;
		const [item] = tools.splice(from, 1);
		tools.splice(to, 0, item);
		changed();
	}
	const step = (id: string, by: -1 | 1) => moveTo(id, tools.findIndex((e) => e.id === id) + by);

	// Drag to reorder (mouse and touch). The handle also moves the row with the arrow keys.
	function down(e: PointerEvent, id: string) {
		if (filter.trim()) return; // order is only meaningful on the full list
		dragId = id;
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}
	function over(e: PointerEvent) {
		if (!dragId) return;
		const row = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-row]');
		const target = row?.dataset.row;
		if (target && target !== dragId) moveTo(dragId, tools.findIndex((x) => x.id === target));
	}
	function keys(e: KeyboardEvent, id: string) {
		if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
			e.preventDefault();
			step(id, e.key === 'ArrowUp' ? -1 : 1);
			requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row="${id}"] .handle`)?.focus());
		}
	}

	async function save() {
		if (!cfg) return;
		error = '';
		const next: SiteConfig = { ...cfg, tools: tools.map((e, i) => ({ ...e, order: (i + 1) * 10 })) };
		try {
			await api('/api/admin/site-config', { method: 'PUT', body: next });
			cfg = next;
			dirty = false;
			status = t(lang, 'admin.saved');
		} catch (e) {
			error = t(lang, 'admin.saveFailed') + (e instanceof AdminError ? ` (${e.code})` : '');
		}
	}

	async function restore() {
		error = '';
		try {
			await api('/api/admin/site-config', { method: 'DELETE' });
			await load();
			status = t(lang, 'admin.restored');
		} catch {
			error = t(lang, 'admin.saveFailed');
		}
	}
</script>

<section class="tm" aria-labelledby="tm-h">
	<div class="head">
		<h2 id="tm-h">{t(lang, 'admin.tab.tools')}</h2>
		<p class="muted">{t(lang, 'admin.tools.help', { n: featuredCount })}</p>
	</div>

	<div class="bar">
		<label class="visually-hidden" for="tm-filter">{t(lang, 'admin.tools.filter')}</label>
		<input id="tm-filter" type="search" bind:value={filter} placeholder={t(lang, 'admin.tools.filter')} />
		<button class="btn btn-primary" type="button" onclick={save} disabled={!dirty}>{t(lang, 'admin.save')}</button>
		<button class="btn" type="button" onclick={restore}>{t(lang, 'admin.restore')}</button>
	</div>
	{#if error}<p class="err" role="alert">{error}</p>{/if}
	<p class="status" role="status">{status}{dirty ? t(lang, 'admin.unsaved') : ''}</p>

	<ol class="list" onpointermove={over} onpointerup={() => (dragId = null)} onpointercancel={() => (dragId = null)}>
		{#each shown as e (e.id)}
			<li data-row={e.id} class:dragging={dragId === e.id} class:off={!e.enabled}>
				<div class="line">
					<button
						class="handle"
						type="button"
						aria-label={t(lang, 'admin.tools.drag', { name: e[lang].name })}
						aria-describedby="tm-keys"
						disabled={!!filter.trim()}
						onpointerdown={(ev) => down(ev, e.id)}
						onkeydown={(ev) => keys(ev, e.id)}
					>
						<Icon name="drag" size={18} />
					</button>
					<span class="name">
						<strong>{e[lang].name}</strong>
						<span class="id" dir="ltr">{e.id}{e.runsOn === 'server' ? ' · server' : ''}</span>
					</span>
					<span class="moves">
						<button class="icon" type="button" onclick={() => step(e.id, -1)} aria-label={t(lang, 'admin.tools.up', { name: e[lang].name })}><Icon name="up" size={16} /></button>
						<button class="icon" type="button" onclick={() => step(e.id, 1)} aria-label={t(lang, 'admin.tools.down', { name: e[lang].name })}><Icon name="down" size={16} /></button>
					</span>
				</div>
				<div class="controls">
					<label class="check"><input type="checkbox" bind:checked={e.enabled} onchange={changed} />{t(lang, 'admin.tools.enabled')}</label>
					<label class="check"><input type="checkbox" bind:checked={e.featured} onchange={changed} />{t(lang, 'admin.tools.featured')}</label>
					<label class="cat">
						<span class="visually-hidden">{t(lang, 'admin.tools.category')}</span>
						<select bind:value={e.category} onchange={changed} aria-label={t(lang, 'admin.tools.category')}>
							{#each CATEGORIES as c (c)}<option value={c}>{t(lang, `cat.${c}`)}</option>{/each}
						</select>
					</label>
					<button class="btn small" type="button" aria-expanded={open === e.id} onclick={() => (open = open === e.id ? null : e.id)}>
						{t(lang, 'admin.tools.texts')}
					</button>
				</div>
				{#if open === e.id}
					<div class="texts">
						{#each ['ar', 'en'] as const as l (l)}
							<fieldset dir={l === 'ar' ? 'rtl' : 'ltr'} lang={l}>
								<legend>{l === 'ar' ? 'العربية' : 'English'}</legend>
								<label>{t(lang, 'admin.tools.name')}<input type="text" maxlength="120" bind:value={e[l].name} oninput={changed} required /></label>
								<label>{t(lang, 'admin.tools.desc')}<textarea rows="2" maxlength="600" bind:value={e[l].desc} oninput={changed} required></textarea></label>
							</fieldset>
						{/each}
					</div>
				{/if}
			</li>
		{/each}
	</ol>
	<p id="tm-keys" class="visually-hidden">{t(lang, 'admin.tools.keys')}</p>
</section>

<style>
	.tm {
		display: grid;
		gap: var(--space-3);
	}
	.head h2 {
		font-size: 1.2rem;
	}
	.muted,
	.id,
	.status {
		color: var(--muted);
		font-size: 0.85rem;
	}
	.bar {
		position: sticky;
		top: 56px;
		z-index: 5;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding: var(--space-2) 0;
		background: var(--bg);
	}
	.bar input {
		flex: 1;
		min-width: 12rem;
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface);
	}
	.err {
		color: var(--danger, #b42318);
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-2);
	}
	li {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
	}
	li.dragging {
		border-color: var(--accent);
		box-shadow: var(--shadow);
	}
	li.off .name strong {
		color: var(--muted);
		text-decoration: line-through;
	}
	.line {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.handle {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--tap);
		height: var(--tap);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
		color: var(--muted);
		cursor: grab;
		touch-action: none;
	}
	.handle:disabled {
		cursor: default;
		opacity: 0.4;
	}
	.name {
		flex: 1;
		min-width: 0;
		display: grid;
	}
	.moves {
		display: flex;
		gap: var(--space-1);
	}
	.icon {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--text);
		cursor: pointer;
	}
	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		padding-inline-start: calc(var(--tap) + var(--space-2));
	}
	.check {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: 36px;
	}
	select {
		min-height: 36px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
		padding: 0 var(--space-2);
	}
	.btn.small {
		min-height: 36px;
		padding: 0 var(--space-3);
	}
	.texts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		gap: var(--space-3);
	}
	fieldset {
		display: grid;
		gap: var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		padding: var(--space-2) var(--space-3);
	}
	fieldset label {
		display: grid;
		gap: var(--space-1);
		font-size: 0.85rem;
		font-weight: 600;
	}
	fieldset input,
	fieldset textarea {
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg);
		padding: var(--space-1) var(--space-2);
		font: inherit;
		font-weight: 400;
	}
	@media (max-width: 600px) {
		.controls {
			padding-inline-start: 0;
		}
	}
</style>
