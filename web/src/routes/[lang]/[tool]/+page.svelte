<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import ModelCard from '#lib/components/ModelCard.svelte';
	import PackCard from '#lib/components/PackCard.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import Tile from '#lib/components/Tile.svelte';
	import ToolRunner from '#lib/components/ToolRunner.svelte';
	import Ui from '#lib/components/Ui.svelte';
	import { DELETE_AFTER_MIN, serverInfo } from '#lib/config.ts';
	import { minutes, t } from '#lib/i18n/index.ts';
	import { IS_APP, platform } from '#lib/platform/index.ts';
	import { loadModels, MODEL_OF, models } from '#lib/ai-models.svelte.ts';
	import { modelHere } from '#lib/models.ts';
	import { noteTool } from '#lib/recent-tools.ts';
	import { loadPacks, packs, type PackId } from '#lib/packs.svelte.ts';
	import { toolById } from '#lib/registry/tools.ts';
	import { absolute, BASE as base } from '#lib/seo.ts';
	import { siteConfig } from '#lib/site-config.ts';
	import { hue } from '#lib/tools-ui.ts';
	import { widgets } from '#lib/widgets/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);
	const tool = $derived(toolById(data.toolId)!);
	const text = $derived(tool.i18n[lang]);

	let serverOk = $state(false);
	/** The helper program this tool needs, while it is not on the computer. */
	let packOf = $state<Record<string, string>>({});
	/** The other tool that does the work for the choices made (e.g. the strongest compression). */
	let doing = $state<string | null>(null);
	const pack = $derived((packOf[doing ?? tool.id] as PackId | undefined) ?? null);
	const packMissing = $derived(!!pack && packs.list.find((p) => p.id === pack)?.state !== 'ready');
	let deleteMin = $state(DELETE_AFTER_MIN);
	let android = $state(false);
	/** Switched off in the admin dashboard (server version). The page stays: links keep working. */
	let off = $state(false);
	/** The runner has its main button on screen (phones pin it to the bottom edge). */
	let cta = $state(false);
	/** A result is on screen: the arrow at the top goes back to the work, not to Home. */
	let back = $state.raw<(() => void) | null>(null);
	/** The app has no copy of the AI model this tool needs. */
	let missing = $state(false);
	/** In the desktop app it can be downloaded from here. */
	const model = $derived(models.list.find((m) => m.id === MODEL_OF[tool.id]));
	const noModel = $derived(missing && model?.state !== 'ready'); // (a test app carries the models inside itself)
	onMount(async () => {
		if (IS_APP) modelHere(tool.id).then((ok) => (missing = !ok));
		if (MODEL_OF[tool.id]) loadModels();
		android = platform() === 'android';
		noteTool(tool.mergedInto ?? tool.id);
		const [s, cfg] = await Promise.all([serverInfo(), siteConfig()]);
		if (s.packs[tool.id] || (tool.via && s.packs[tool.via.tool])) {
			await loadPacks();
			packOf = s.packs;
		}
		serverOk = s.tools.has(tool.id);
		deleteMin = s.deleteAfterMin;
		off = cfg.tools.some((e) => e.id === tool.id && !e.enabled);
	});
	const usable = $derived(tool.runtime === 'browser' || serverOk);
	const tall = $derived(!noModel && !packMissing && !off && usable && !tool.widget);
</script>

<Seo
	{lang}
	title="{text.title} — {t(lang, 'app.name')}"
	desc={text.desc}
	path="{tool.id}/"
	image={tool.category}
	data={[
		{
			'@context': 'https://schema.org',
			'@type': 'WebApplication',
			name: text.title,
			description: text.desc,
			url: absolute(`${base}/${lang}/${tool.id}/`),
			inLanguage: lang,
			applicationCategory: 'UtilitiesApplication',
			operatingSystem: 'Any (web browser)',
			isAccessibleForFree: true,
			offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
		},
		{
			'@context': 'https://schema.org',
			'@type': 'BreadcrumbList',
			itemListElement: [
				{ '@type': 'ListItem', position: 1, name: t(lang, 'nav.home'), item: absolute(`${base}/${lang}/`) },
				{ '@type': 'ListItem', position: 2, name: text.title, item: absolute(`${base}/${lang}/${tool.id}/`) }
			]
		}
	]}
/>
<svelte:head>
	<meta name="keywords" content={text.keywords.join(', ')} />
</svelte:head>

<div class="page hue {hue(tool.id)}" class:tpage={tall} class:calcpage={!tall} class:nocta={!cta}>
	<header class="thead">
		<a class="iconbtn on-card" href={resolve('/[lang]', { lang }) + '/'} onclick={(e) => back && (e.preventDefault(), back())} aria-label={t(lang, 'nav.back')}><Ui name={lang === 'ar' ? 'arrow-right' : 'arrow-left'} /></a>
		<Tile id={tool.id} />
		<div class="ttx">
			<h1 class="h1">{text.title}</h1>
			<p class="tdesc">{text.desc}</p>
		</div>
		{#if IS_APP && tool.widget === 'web-capture'}
			{#if usable}<span class="local"><Ui name="globe" w="fill" /><span>{t(lang, 'badge.online')}</span></span>{/if}
		{:else if tool.runtime === 'browser' || IS_APP}
			<span class="local" title={t(lang, 'tool.private')}><Ui name="shield-check" w="fill" /><span>{t(lang, 'tool.privacy')}</span></span>
		{:else if usable}
			<span class="local" title={t(lang, 'tool.serverDelete', { min: minutes(lang, deleteMin) })}><Ui name="hard-drives" w="fill" /><span>{t(lang, 'badge.serverAuto', { min: minutes(lang, deleteMin) })}</span></span>
		{/if}
	</header>

	{#if noModel && model}
		<ModelCard {lang} id={model.id} />
	{:else if noModel}
		<section class="card problem" role="note">
			<span class="badge warn"><Ui name="cloud-arrow-down" w="fill" /></span>
			<h2 class="h1">{t(lang, 'tool.modelTitle')}</h2>
			<p>{t(lang, 'tool.model')}</p>
			<a class="btn big" href={resolve('/[lang]', { lang }) + '/'}>{t(lang, 'nav.home')}</a>
		</section>
	{:else if usable && packMissing && pack && tool.widget}
		<PackCard {lang} id={pack} />
	{:else if off || !usable}
		<section class="card problem" role="note">
			<span class="badge warn"><Ui name="desktop" w="fill" /></span>
			<h2 class="h1">{t(lang, off ? 'tool.disabledTitle' : android ? 'tool.pcTitle' : 'tool.laterTitle')}</h2>
			<p>{t(lang, off ? 'tool.disabled' : android ? 'home.pcNote' : IS_APP ? 'home.laterNote' : 'tool.serverOnly')}</p>
			<a class="btn big" href={resolve('/[lang]', { lang }) + '/'}>{t(lang, 'nav.home')}</a>
		</section>
	{:else if tool.widget && widgets[tool.widget]}
		{#key tool.id}
			{#await widgets[tool.widget]!() then mod}
				<mod.default {lang} {tool} />
			{/await}
		{/key}
	{:else}
		<!-- The file can be chosen while the helper program downloads. -->
		{#if usable && packMissing && pack}<PackCard {lang} id={pack} slim />{/if}
		{#key tool.id}
			<ToolRunner {tool} {lang} bind:cta bind:doing bind:back blocked={usable && packMissing} />
		{/key}
	{/if}
</div>

<style>
	.calcpage {
		gap: 14px;
	}
	@media (min-width: 600px) and (min-height: 501px) {
		.ttx p {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		}
	}
	.problem {
		flex: none;
		padding-block: 48px;
	}
</style>
