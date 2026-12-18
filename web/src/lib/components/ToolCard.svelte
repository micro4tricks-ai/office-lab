<script lang="ts">
	import { resolve } from '$app/paths';
	import { minutes, t } from '../i18n';
	import { formatList } from '../registry/tools';
	import type { Category, Lang, Tool } from '../registry/types';
	import Icon from './Icon.svelte';

	let {
		tool,
		lang,
		available,
		name,
		desc,
		deleteMin = 10,
		idPrefix = '',
		category,
		runsOn,
		onpick
	}: {
		tool: Tool;
		lang: Lang;
		available: boolean;
		/** Shown name and description (the homepage takes them from the site config). */
		name?: string;
		desc?: string;
		/** Server tools: minutes after which the server deletes the file at the latest. */
		deleteMin?: number;
		/** Keeps the tooltip's id unique when a tool is shown twice (the "Most used" row). */
		idPrefix?: string;
		/** From the site config (the admin can move a tool); defaults: the registry's. */
		category?: Category;
		runsOn?: 'device' | 'server';
		/** Runs before the link is followed. */
		onpick?: () => void;
	} = $props();

	const server = $derived((runsOn ?? (tool.runtime === 'server' ? 'server' : 'device')) === 'server');
	const tipId = $derived(`tip-${idPrefix}${tool.id}`);
	const fmt = (list: string[]) => formatList(list, 4).join(' · ');
	const serverNote = $derived(
		available ? t(lang, 'badge.serverAuto', { min: minutes(lang, deleteMin) }) : t(lang, 'badge.server')
	);
</script>

<!-- Compact card (roadmap Stage 1.3): icon and name; the description shows on hover and focus. -->
<a
	class="card"
	class:off={server && !available}
	href={resolve('/[lang]/[tool]', { lang, tool: tool.id }) + '/'}
	onclick={onpick}
	aria-describedby={tipId}
>
	<span class="icon"><Icon name={category ?? tool.category} size={18} /></span>
	<h3>{name ?? tool.i18n[lang].title}</h3>
	{#if server}
		<span class="server" title={serverNote}><Icon name="server" size={14} /></span>
	{/if}
	<span class="tip" role="tooltip" id={tipId}>
		{desc ?? tool.i18n[lang].desc}
		<span class="formats" dir="ltr">
			{fmt(tool.from)}{#if tool.to.length}<span class="arrow" aria-hidden="true">→</span>{fmt(tool.to)}{/if}
		</span>
		{#if server}<span class="note">{serverNote}</span>{/if}
	</span>
</a>

<style>
	.card {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		height: 100%;
		min-height: 56px;
		padding: var(--space-2) var(--space-3);
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		color: var(--text);
		text-decoration: none;
		transition: border-color 0.15s;
	}
	.card:hover,
	.card:focus-visible {
		border-color: var(--accent);
		z-index: 2;
	}
	.card.off {
		color: var(--muted);
	}
	.icon {
		flex: none;
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		border-radius: 9px;
		background: var(--accent-soft);
		color: var(--accent-strong);
	}
	h3 {
		flex: 1;
		min-width: 0;
		font-size: 0.9rem;
		font-weight: 700;
		line-height: 1.3;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.server {
		flex: none;
		display: flex;
		color: var(--muted);
	}
	/* The description: hidden until the card is hovered or focused (it stays on the tool's page). */
	.tip {
		display: none;
		position: absolute;
		top: calc(100% + 6px);
		left: 50%;
		translate: -50% 0;
		width: max(100%, 15rem);
		max-width: calc(100vw - 2rem);
		padding: var(--space-2) var(--space-3);
		background: var(--text);
		color: var(--bg);
		border-radius: var(--radius-sm);
		box-shadow: var(--shadow);
		font-size: 0.85rem;
		line-height: 1.5;
		pointer-events: none;
	}
	.card:focus-visible .tip {
		display: grid;
		gap: var(--space-1);
	}
	@media (hover: hover) {
		.card:hover .tip {
			display: grid;
			gap: var(--space-1);
		}
	}
	/* Phones: the tooltip stays inside the card's own width, so it never leaves the screen. */
	@media (max-width: 600px) {
		.tip {
			left: 0;
			translate: none;
			width: 100%;
		}
	}
	.formats {
		font-size: 0.75rem;
		font-weight: 600;
		opacity: 0.8;
		letter-spacing: 0.02em;
	}
	.note {
		font-size: 0.75rem;
		font-weight: 600;
	}
	.arrow {
		margin-inline: 0.4em;
	}
</style>
