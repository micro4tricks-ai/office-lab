<script lang="ts">
	import { resolve } from '$app/paths';
	import Ui from '#lib/components/Ui.svelte';
	import { t } from '#lib/i18n/index.ts';
	import list from '#lib/licenses.json';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);
</script>

<svelte:head><title>{t(lang, 'lic.title')} — {t(lang, 'app.name')}</title></svelte:head>

<div class="page">
	<header class="thead">
		<a class="iconbtn on-card" href={resolve('/[lang]/settings', { lang }) + '/'} aria-label={t(lang, 'nav.back')}><Ui name={lang === 'ar' ? 'arrow-right' : 'arrow-left'} /></a>
		<div class="ttx"><h1 class="h1">{t(lang, 'lic.title')}</h1><p class="tdesc">{t(lang, 'lic.lead')}</p></div>
	</header>
	<section class="card frows">
		{#each list as p (p.name)}
			<div class="frow">
				<div class="fi"><strong><bdi>{p.name}</bdi></strong><small><span class="num">{p.version}</span></small></div>
				<span class="io" dir="ltr">{p.license}</span>
			</div>
		{/each}
	</section>
</div>

<style>
	.page {
		gap: 14px;
	}
</style>
