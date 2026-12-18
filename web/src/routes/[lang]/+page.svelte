<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Icon from '#lib/components/Icon.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { absolute, BASE as base } from '#lib/seo.ts';
	import ToolCard from '#lib/components/ToolCard.svelte';
	import { DELETE_AFTER_MIN, serverInfo } from '#lib/config.ts';
	import { t } from '#lib/i18n/index.ts';
	import { CATEGORIES, type Category } from '#lib/registry/types.ts';
	import { BUNDLED, homeTools } from '#lib/site-config.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);

	let query = $state('');
	let active = $state<Category | 'all'>('all');
	let caps = $state(new Set<string>());
	let deleteMin = $state(DELETE_AFTER_MIN);

	onMount(async () => {
		const s = await serverInfo();
		caps = s.tools;
		deleteMin = s.deleteAfterMin;
	});

	// Everything on this page comes from the site config (names, order, categories, featured).
	const shown = homeTools(BUNDLED);
	const used = CATEGORIES.filter((c) => shown.some((e) => e.category === c));

	const norm = (s: string) => s.toLowerCase().replace(/[ً-ْ]/g, '').trim();

	const visible = $derived.by(() => {
		const q = norm(query);
		return shown.filter((e) => {
			if (active !== 'all' && e.category !== active) return false;
			if (!q) return true;
			const { tool } = e;
			const { keywords } = tool.i18n[lang];
			const hay = norm([tool.id, e[lang].name, e[lang].desc, ...keywords, ...tool.from, ...tool.to].join(' '));
			return q.split(/\s+/).every((w) => hay.includes(w));
		});
	});

	const groups = $derived(
		used
			.map((c) => ({ c, list: visible.filter((t) => t.category === c) }))
			.filter((g) => g.list.length)
	);
</script>

<Seo
	{lang}
	title="{t(lang, 'app.name')} — {t(lang, 'app.tagline')}"
	desc={t(lang, 'app.description')}
	path=""
	data={{
		'@context': 'https://schema.org',
		'@type': 'WebSite',
		name: t(lang, 'app.name'),
		alternateName: lang === 'ar' ? 'Office Lab' : 'المعمل',
		description: t(lang, 'app.description'),
		inLanguage: lang,
		url: absolute(`${base}/${lang}/`)
	}}
/>

<section class="hero">
	<div class="container">
		<h1>{t(lang, 'app.name')}</h1>
		<p class="tagline">{t(lang, 'app.tagline')}</p>
		<div class="search">
			<label class="visually-hidden" for="q">{t(lang, 'search.label')}</label>
			<span class="search-icon"><Icon name="search" /></span>
			<input
				id="q"
				type="search"
				bind:value={query}
				placeholder={t(lang, 'search.placeholder')}
				autocomplete="off"
			/>
		</div>
		<a class="cta" href={resolve('/[lang]/pipelines', { lang }) + '/'}><Icon name="chain" size={18} />{t(lang, 'pipe.cta')}</a>
	</div>
</section>

<div class="container body">
	{#if used.length > 1}
		<div class="chips" role="group" aria-label={t(lang, 'search.label')}>
			<button type="button" aria-pressed={active === 'all'} onclick={() => (active = 'all')}>
				{t(lang, 'cat.all')}
			</button>
			{#each used as c (c)}
				<button type="button" aria-pressed={active === c} onclick={() => (active = c)}>
					<Icon name={c} size={18} />
					{t(lang, `cat.${c}`)}
				</button>
			{/each}
		</div>
	{/if}

	{#each groups as g (g.c)}
		<section class="group" aria-labelledby="cat-{g.c}">
			<h2 id="cat-{g.c}"><Icon name={g.c} />{t(lang, `cat.${g.c}`)}</h2>
			<ul class="grid">
				{#each g.list as e (e.id)}
					<li>
						<ToolCard
							tool={e.tool}
							{lang}
							name={e[lang].name}
							desc={e[lang].desc}
							available={e.runsOn === 'device' || caps.has(e.id)}
							{deleteMin}
						/>
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<p class="none" role="status">{t(lang, 'search.none')}</p>
	{/each}
</div>

<style>
	.hero {
		background: var(--surface);
		border-bottom: 1px solid var(--border);
		padding: var(--space-12) 0 var(--space-8);
		text-align: center;
	}
	h1 {
		font-size: clamp(2rem, 6vw, 3rem);
		font-weight: 800;
		color: var(--accent-strong);
	}
	.tagline {
		margin-top: var(--space-2);
		color: var(--muted);
		font-size: clamp(1rem, 2.5vw, 1.2rem);
	}
	.search {
		position: relative;
		max-width: 36rem;
		margin: var(--space-6) auto 0;
	}
	.search-icon {
		position: absolute;
		inset-inline-start: var(--space-4);
		top: 50%;
		transform: translateY(-50%);
		color: var(--muted);
		display: flex;
		pointer-events: none;
	}
	.search input {
		width: 100%;
		min-height: 52px;
		padding-inline: calc(var(--space-4) * 2 + 20px) var(--space-4);
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--bg);
		font-size: 1.05rem;
	}
	.search input:focus-visible {
		border-color: var(--accent);
	}
	.body {
		padding-block: var(--space-8) var(--space-12);
		display: grid;
		gap: var(--space-8);
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.chips button {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
		padding: 0 var(--space-4);
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		cursor: pointer;
		font-weight: 600;
	}
	/* Phones: one swipeable row instead of four rows of chips before the first tool. */
	@media (max-width: 600px) {
		.chips {
			flex-wrap: nowrap;
			overflow-x: auto;
			margin-inline: calc(-1 * var(--space-4));
			padding: 2px var(--space-4) var(--space-2);
			scrollbar-width: none;
		}
		.chips button {
			flex: none;
		}
	}
	.chips button[aria-pressed='true'] {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}
	.group h2 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-size: 1.2rem;
		margin-bottom: var(--space-4);
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
		gap: var(--space-4);
	}
	.none {
		text-align: center;
		color: var(--muted);
		padding: var(--space-8) 0;
	}
	.cta {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		margin-top: var(--space-4);
		padding-block: var(--space-2);
		font-weight: 600;
	}
</style>
