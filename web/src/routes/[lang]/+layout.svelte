<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import Shell from '#lib/components/Shell.svelte';
	import { t } from '#lib/i18n/index.ts';
	import { keepOfflineCurrent } from '#lib/offline.ts';
	import { IS_APP } from '#lib/platform/index.ts';
	import { BUNDLED, safeLink, siteConfig, type Notice } from '#lib/site-config.ts';
	import { resolve } from '$app/paths';
	import { loadUpdate, noteSeen, seenUpdate, update } from '#lib/updates.svelte.ts';
	import '#lib/styles/components.css';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
	const lang = $derived(data.lang);

	// The announcement set in the admin dashboard (server version only).
	let banner = $state<Notice>(BUNDLED.banner);
	onMount(() => {
		keepOfflineCurrent();
		siteConfig().then((c) => (banner = c.banner));
		// The app's own look for a new version happens a little after it starts.
		loadUpdate();
		const later = setTimeout(loadUpdate, 25_000);
		return () => clearTimeout(later);
	});
	/** A new version the person has not been told about yet. */
	let told = $state(seenUpdate());
	const fresh = $derived(update.now?.state === 'available' && update.now.version !== told && page.route.id !== '/[lang]/settings' ? update.now.version : '');
	function heard() {
		if (update.now) noteSeen((told = update.now.version));
	}
	$effect(() => {
		if (page.route.id === '/[lang]/settings' && update.now?.state === 'available') heard();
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
	{#if !IS_APP && page.route.id !== '/[lang]/download'}
		<!-- The website points to the program; the apps never show this. -->
		<div class="note upnote" data-testid="get-app">
			<p>{t(lang, 'site.app')}</p>
			<a class="btn soft" href={resolve('/[lang]/download', { lang }) + '/'}>{t(lang, 'site.appGet')}</a>
		</div>
	{/if}
	{#if fresh}
		<div class="note upnote" role="status" data-testid="update-note">
			<p>{t(lang, 'update.note', { v: fresh })}</p>
			<a class="btn soft" href={resolve('/[lang]/settings', { lang }) + '/'} onclick={heard}>{t(lang, 'update.see')}</a>
			<button class="btn ghost" type="button" onclick={heard}>{t(lang, 'update.later')}</button>
		</div>
	{/if}
	{@render children()}
</Shell>
