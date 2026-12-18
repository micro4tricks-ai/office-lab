<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { absolute, BASE as base } from '#lib/seo.ts';
	import HomeDrop from '#lib/components/HomeDrop.svelte';
	import ToolCard from '#lib/components/ToolCard.svelte';
	import { DELETE_AFTER_MIN, serverInfo } from '#lib/config.ts';
	import { t } from '#lib/i18n/index.ts';
	import { CATEGORIES, type Category } from '#lib/registry/types.ts';
	import { haystack, matches } from '#lib/search-text.ts';
	import { handOff } from '#lib/handoff.ts';
	import { search } from '#lib/search.svelte.ts';
	import { reportNoResult } from '#lib/stats.ts';
	import { BUNDLED, homeTools, safeLink, siteConfig, type SiteConfig } from '#lib/site-config.ts';
	import { ext, kindOf, suggest } from '#lib/suggest.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);

	let active = $state<Category | 'all'>('all');
	let caps = $state(new Set<string>());
	/** Files given on the homepage (drop, choose, paste): kept in memory only. */
	let dropped = $state<File[]>([]);
	let fromCamera = $state(false);
	let deleteMin = $state(DELETE_AFTER_MIN);

	// Everything on this page comes from the site config (names, order, categories, featured):
	// the bundled copy at first, then the one saved in the admin dashboard (server version), so a
	// change there shows here without a rebuild (roadmap Stage 3 B2).
	let cfg = $state<SiteConfig>(BUNDLED);

	onMount(async () => {
		const [s, live] = await Promise.all([serverInfo(), siteConfig()]);
		caps = s.tools;
		deleteMin = s.deleteAfterMin;
		cfg = live;
	});

	const shown = $derived(homeTools(cfg));
	const used = $derived(CATEGORIES.filter((c) => shown.some((e) => e.category === c)));
	const featured = $derived(shown.filter((e) => e.featured));

	// Roadmap Stage 2.2: tools that take the given files, most relevant first.
	const suggestions = $derived(suggest(dropped, shown, { serverTools: caps, camera: fromCamera }));
	const types = $derived([...new Set(dropped.map((f) => (ext(f.name) || f.type || '?').toUpperCase()))].join(lang === 'ar' ? '، ' : ', '));
	// Only files no tool knows (e.g. .xyz): say so, even if "any file" tools (ZIP, rename) still fit.
	const unknown = $derived(dropped.length > 0 && dropped.every((f) => kindOf(f) === 'other'));
	const counts = $derived(Object.fromEntries(used.map((c) => [c, shown.filter((e) => e.category === c).length])));

	// Search (roadmap Stage 1.6): as you type, Arabic and English names and descriptions,
	// ignoring diacritics and alef / ya / ta-marbuta spellings (lib/search-text.ts).
	const hays = $derived(new Map(shown.map((e) => [e.id, haystack(e)])));
	const visible = $derived(
		shown.filter((e) => (active === 'all' || e.category === active) && matches(hays.get(e.id)!, search.q))
	);

	// A search that finds nothing is reported (server version only), once it has settled.
	$effect(() => {
		const q = search.q;
		if (visible.length || q.trim().length < 2) return;
		const timer = setTimeout(() => reportNoResult(q), 1500);
		return () => clearTimeout(timer);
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

<!-- The search box is in the sticky header bar (Header.svelte); no hero (roadmap Stage 1.2). -->
<h1 class="visually-hidden">{t(lang, 'app.name')}</h1>

<div class="container body">
	<HomeDrop
		{lang}
		files={dropped}
		onfiles={(f, camera = false) => {
			dropped = f;
			fromCamera = camera;
		}}
		onclear={() => (dropped = [])}
	/>

	{#if dropped.length}
		<section class="group suggest" aria-labelledby="suggest-h" aria-live="polite">
			<h2 id="suggest-h"><Icon name="star" />{t(lang, 'home.suggested')}</h2>
			{#if unknown || !suggestions.length}
				<p class="none" role="status">{t(lang, 'home.noMatch', { types })}</p>
			{/if}
			{#if suggestions.length}
				<ul class="grid">
					{#each suggestions as e (e.id)}
						<li>
							<ToolCard
								tool={e.tool}
								{lang}
								name={e[lang].name}
								desc={e[lang].desc}
								category={e.category}
								runsOn={e.runsOn}
								available
								{deleteMin}
								idPrefix="suggest-"
								onpick={() => handOff(dropped)}
							/>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}

	{#if used.length > 1}
		<div class="chips" role="group" aria-label={t(lang, 'cat.filter')}>
			<button type="button" aria-pressed={active === 'all'} onclick={() => (active = 'all')}>
				{t(lang, 'cat.all')}<span class="count">{shown.length}</span>
			</button>
			{#each used as c (c)}
				<button type="button" aria-pressed={active === c} onclick={() => (active = c)}>
					<Icon name={c} size={16} />
					{t(lang, `cat.${c}`)}<span class="count">{counts[c]}</span>
				</button>
			{/each}
		</div>
	{/if}

	<!-- Roadmap Stage 1.5: the tools marked "featured" in the site config, while not searching. -->
	{#if featured.length && active === 'all' && !search.q.trim() && !dropped.length}
		<section class="group featured" aria-labelledby="featured-h">
			<h2 id="featured-h"><Icon name="star" />{t(lang, 'home.featured')}</h2>
			<ul class="grid">
				{#each featured as e (e.id)}
					<li>
						<ToolCard
							tool={e.tool}
							{lang}
							name={e[lang].name}
							desc={e[lang].desc}
							category={e.category}
							runsOn={e.runsOn}
							available={e.runsOn === 'device' || caps.has(e.id)}
							{deleteMin}
							idPrefix="featured-"
						/>
					</li>
				{/each}
			</ul>
		</section>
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
							category={e.category}
							runsOn={e.runsOn}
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

	<!-- The owner's business call to action, from the site config (roadmap Stage 3 B3). -->
	{#if cfg.cta.enabled && cfg.cta[lang].trim() && safeLink(cfg.cta.link)}
		<aside class="cta" aria-label={t(lang, 'site.cta')}>
			<p>{cfg.cta[lang]}</p>
			<a class="btn btn-primary" href={safeLink(cfg.cta.link)} rel={cfg.cta.link.startsWith('/') ? undefined : 'noopener'}>{t(lang, 'site.ctaGo')}</a>
		</aside>
	{/if}
</div>

<style>
	.cta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
		font-weight: 600;
	}
	/* The homepage may use up to ~1800px (other pages keep the usual width). */
	.body {
		max-width: 112.5rem;
		padding-block: var(--space-3) var(--space-12);
		display: grid;
		gap: var(--space-4);
	}
	/* One row right under the header bar; it scrolls sideways when it doesn't fit (roadmap Stage 1.2). */
	.chips {
		display: flex;
		gap: var(--space-2);
		overflow-x: auto;
		margin-inline: calc(-1 * clamp(var(--space-4), 3vw, 3.5rem));
		padding: var(--space-2) clamp(var(--space-4), 3vw, 3.5rem);
		scrollbar-width: thin;
	}
	.chips button {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		cursor: pointer;
		font-weight: 600;
		font-size: 0.92rem;
		white-space: nowrap;
	}
	.chips button:hover {
		border-color: var(--accent);
	}
	.chips button[aria-pressed='true'] {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}
	.count {
		min-width: 1.6em;
		padding: 0 0.4em;
		border-radius: 999px;
		background: var(--bg);
		color: var(--muted);
		font-size: 0.8rem;
		text-align: center;
	}
	[aria-pressed='true'] .count {
		background: rgb(255 255 255 / 0.2);
		color: inherit;
	}
	.group h2 {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-size: 1rem;
		margin-bottom: var(--space-2);
	}
	/* Roadmap Stage 1.4: 2 columns on phones, 4 on tablets, 6 at 1280px, 7–8 at 1920px. */
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-2);
	}
	@media (min-width: 640px) {
		.grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@media (min-width: 1280px) {
		.grid {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
	}
	@media (min-width: 1600px) {
		.grid {
			grid-template-columns: repeat(7, minmax(0, 1fr));
		}
	}
	@media (min-width: 1880px) {
		.grid {
			grid-template-columns: repeat(8, minmax(0, 1fr));
		}
	}
	.none {
		text-align: center;
		color: var(--muted);
		padding: var(--space-8) 0;
	}
</style>
