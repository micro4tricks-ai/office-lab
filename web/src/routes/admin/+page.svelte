<script lang="ts">
	import { onMount, type Component } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';
	import { api } from '#lib/admin/api.ts';
	import { adminLang } from '#lib/admin/lang.svelte.ts';
	import ErrorsPanel from '#lib/admin/ErrorsPanel.svelte';
	import HealthPanel from '#lib/admin/HealthPanel.svelte';
	import SiteSettings from '#lib/admin/SiteSettings.svelte';
	import StatsPanel from '#lib/admin/StatsPanel.svelte';
	import ToolsManager from '#lib/admin/ToolsManager.svelte';
	import type { Lang } from '#lib/registry/types.ts';

	const lang = $derived(adminLang.lang);
	let ready = $state(false);

	// Caddy already refuses this page without a session; this covers `npm run dev` and stale tabs.
	onMount(async () => {
		const s = await api<{ enabled: boolean; loggedIn: boolean }>('/api/admin/session').catch(() => null);
		if (!s?.loggedIn) return goto(resolve('/admin/login') + '/');
		ready = true;
	});

	type TabId = 'tools' | 'settings' | 'stats' | 'health' | 'errors';
	const tabs: { id: TabId; panel: Component<{ lang: Lang }> }[] = [
		{ id: 'tools', panel: ToolsManager },
		{ id: 'settings', panel: SiteSettings },
		{ id: 'stats', panel: StatsPanel },
		{ id: 'health', panel: HealthPanel },
		{ id: 'errors', panel: ErrorsPanel }
	];
	let current = $state<TabId>('tools');
	const Panel = $derived(tabs.find((x) => x.id === current)!.panel);

	/** Arrow keys move between tabs (WAI-ARIA tabs pattern). */
	function tabKeys(e: KeyboardEvent) {
		const i = tabs.findIndex((x) => x.id === current);
		const rtl = lang === 'ar';
		const next = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, Home: -i, End: tabs.length - 1 - i }[e.key];
		if (next === undefined) return;
		e.preventDefault();
		current = tabs[(i + next + tabs.length) % tabs.length].id;
		requestAnimationFrame(() => document.getElementById(`tab-${current}`)?.focus());
	}
</script>

{#if ready}
	<h1 class="visually-hidden">{t(lang, 'admin.title')}</h1>
	<div class="tabs" role="tablist" aria-label={t(lang, 'admin.title')} tabindex="-1" onkeydown={tabKeys}>
		{#each tabs as tab (tab.id)}
			<button
				id="tab-{tab.id}"
				type="button"
				role="tab"
				aria-selected={current === tab.id}
				aria-controls="panel"
				tabindex={current === tab.id ? 0 : -1}
				onclick={() => (current = tab.id)}
			>
				{t(lang, `admin.tab.${tab.id}`)}
			</button>
		{/each}
	</div>
	<div id="panel" role="tabpanel" aria-labelledby="tab-{current}">
		<Panel {lang} />
	</div>
{/if}

<style>
	.tabs {
		display: flex;
		gap: var(--space-1);
		overflow-x: auto;
		border-bottom: 1px solid var(--border);
		margin-bottom: var(--space-4);
	}
	[role='tab'] {
		flex: none;
		min-height: var(--tap);
		padding: 0 var(--space-4);
		border: 0;
		border-bottom: 3px solid transparent;
		background: none;
		color: var(--muted);
		font-weight: 700;
		cursor: pointer;
	}
	[role='tab'][aria-selected='true'] {
		color: var(--accent-strong);
		border-bottom-color: var(--accent);
	}
</style>
