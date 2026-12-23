<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { IS_APP } from '#lib/platform/index.ts';
	import { absolute, BASE, SITE_ORIGIN } from '#lib/seo.ts';

	/** The apps start here: go on before the scripts load, so nobody sees this page. */
	const GO = `<script>var l=null;try{l=localStorage.getItem('lang')}catch(e){}var q=location.search;var g=/[?&]go=([a-z0-9-]{2,40})(&|$)/.exec(q);location.replace((l==='en'?'./en/':'./ar/')+(/[?&]open=/.test(q)?'share/'+q:g?g[1]+'/':''))</` + 'script>';

	// Arabic by default; English only if the visitor chose it before.
	onMount(() => {
		let lang: string | null = null;
		try {
			lang = localStorage.getItem('lang');
		} catch {}
		const asked = new URLSearchParams(location.search);
		const open = asked.has('open'); // files from the file manager (desktop) or from "Share" (Android)
		const go = /^[a-z0-9-]{2,40}$/.test(asked.get('go') ?? '') ? asked.get('go') : ''; // a home-screen shortcut (Android)
		location.replace(resolve('/[lang]', { lang: lang === 'en' ? 'en' : 'ar' }) + '/' + (open ? 'share/' + location.search : go ? go + '/' : ''));
	});
</script>

<svelte:head>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- our own fixed line -->
	{#if IS_APP}{@html GO}{/if}
	<title>روزمة · Rozma</title>
	{#if SITE_ORIGIN}<link rel="canonical" href={absolute(`${BASE}/ar/`)} />{/if}
	<noscript><meta http-equiv="refresh" content="0; url=./ar/" /></noscript>
</svelte:head>

{#if !IS_APP}
<main style="padding:2rem;text-align:center">
	<a href="./ar/">روزمة — اذهب إلى الموقع</a> · <a href="./en/" lang="en">Rozma — Go to the site</a>
</main>
{/if}
