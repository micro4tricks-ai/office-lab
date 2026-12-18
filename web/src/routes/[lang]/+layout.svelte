<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Header from '#lib/components/Header.svelte';
	import { REPO_URL } from '#lib/config.ts';
	import { t } from '#lib/i18n/index.ts';
	import { keepOfflineCurrent } from '#lib/offline.ts';
	import { BUNDLED, safeLink, siteConfig, type Notice } from '#lib/site-config.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const lang = $derived(data.lang);

	// The announcement banner from the site config (set in the admin dashboard, roadmap Stage 3 B3).
	let banner = $state<Notice>(BUNDLED.banner);
	onMount(() => {
		keepOfflineCurrent();
		siteConfig().then((c) => (banner = c.banner));
	});
	const bannerText = $derived(banner.enabled ? banner[lang].trim() : '');
	const bannerLink = $derived(safeLink(banner.link));

	// Keep <html lang/dir> right after client-side language switches.
	$effect(() => {
		document.documentElement.lang = lang;
		document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
	});
</script>

<Header {lang} />
{#if bannerText}
	<div class="banner" role="region" aria-label={t(lang, 'site.banner')}>
		<p class="container">
			{bannerText}
			{#if bannerLink}<a href={bannerLink} rel={bannerLink.startsWith('/') ? undefined : 'noopener'}>{t(lang, 'site.more')}</a>{/if}
		</p>
	</div>
{/if}
<main id="main" tabindex="-1">
	{@render children()}
</main>
<footer>
	<div class="container">
		<p>
			{t(lang, 'app.name')} · {t(lang, 'footer.oss')} (AGPL-3.0) ·
			<a href={REPO_URL} rel="noopener">{t(lang, 'footer.source')}</a>
		</p>
		<p class="links">
			<a href={resolve('/[lang]/pipelines', { lang }) + '/'}>{t(lang, 'footer.pipelines')}</a>
			<a href={resolve('/[lang]/about', { lang }) + '/'}>{t(lang, 'footer.about')}</a>
			<a href={resolve('/[lang]/privacy', { lang }) + '/'}>{t(lang, 'footer.privacy')}</a>
			<a href={resolve('/[lang]/api', { lang }) + '/'}>{t(lang, 'footer.api')}</a>
		</p>
	</div>
</footer>

<style>
	.banner {
		background: var(--accent-soft);
		color: var(--accent-strong);
		border-bottom: 1px solid var(--border);
		font-weight: 600;
		font-size: 0.92rem;
	}
	.banner p {
		padding-block: var(--space-2);
		text-align: center;
	}
	.banner a {
		margin-inline-start: var(--space-2);
	}
	main {
		outline: none;
		min-height: calc(100vh - 140px);
	}
	footer {
		border-top: 1px solid var(--border);
		padding: var(--space-6) 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
	footer .container {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: var(--space-2) var(--space-6);
	}
	footer a {
		display: inline-block;
		padding-block: var(--space-2);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-6);
	}
</style>
