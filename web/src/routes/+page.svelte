<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { IS_APP } from '#lib/platform/index.ts';
	import { absolute, BASE, SITE_ORIGIN } from '#lib/seo.ts';

	/** The apps start here: go on before the scripts load, so nobody sees this page. */
	const GO = `<script>var l=null;try{l=localStorage.getItem('lang')}catch(e){}var q=location.search;location.replace((l==='en'?'./en/':'./ar/')+(/[?&]open=/.test(q)?'share/'+q:''))</` + 'script>';

	// Arabic by default; English only if the visitor chose it before.
	onMount(() => {
		let lang: string | null = null;
		try {
			lang = localStorage.getItem('lang');
		} catch {}
		const open = new URLSearchParams(location.search).has('open'); // files from the file manager (desktop)
		location.replace(resolve('/[lang]', { lang: lang === 'en' ? 'en' : 'ar' }) + '/' + (open ? 'share/' + location.search : ''));
	});
</script>

<svelte:head>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- our own fixed line -->
	{#if IS_APP}{@html GO}{/if}
	<title>المعمل · Office Lab</title>
	{#if SITE_ORIGIN}<link rel="canonical" href={absolute(`${BASE}/ar/`)} />{/if}
	<noscript><meta http-equiv="refresh" content="0; url=./ar/" /></noscript>
</svelte:head>

{#if !IS_APP}
<main style="padding:2rem;text-align:center">
	<a href="./ar/">المعمل — اذهب إلى الموقع</a> · <a href="./en/" lang="en">Office Lab — Go to the site</a>
</main>
{/if}
