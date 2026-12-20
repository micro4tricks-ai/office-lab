<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Shell from '#lib/components/Shell.svelte';
	import { t } from '#lib/i18n/index.ts';
	import { keepOfflineCurrent } from '#lib/offline.ts';
	import { BUNDLED, safeLink, siteConfig, type Notice } from '#lib/site-config.ts';
	import '#lib/styles/components.css';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const lang = $derived(data.lang);

	// The announcement set in the admin dashboard (server version only).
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

<Shell {lang} focus={page.route.id === '/[lang]/[tool]' || page.route.id === '/[lang]/scan'}>
	{#if bannerText}
		<div class="note" role="region" aria-label={t(lang, 'site.banner')}>
			<p>
				{bannerText}
				{#if bannerLink}<a href={bannerLink} rel={bannerLink.startsWith('/') ? undefined : 'noopener'}><u>{t(lang, 'site.more')}</u></a>{/if}
			</p>
		</div>
	{/if}
	{@render children()}
</Shell>
