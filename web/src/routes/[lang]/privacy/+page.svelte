<script lang="ts">
	import { onMount } from 'svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { DELETE_AFTER_MIN, REPO_URL, serverInfo } from '#lib/config.ts';
	import { minutes, t } from '#lib/i18n/index.ts';
	import { IS_APP } from '#lib/platform/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);
	const sections = ['browser', 'server', 'logs', 'limits', 'stats', 'translate', 'storage', 'offline'] as const;

	// The minutes the server is set to (the dashboard can change them), 10 when there is no server.
	let deleteMin = $state(DELETE_AFTER_MIN);
	onMount(async () => {
		deleteMin = (await serverInfo()).deleteAfterMin;
	});
	const vars = $derived({ min: minutes(lang, deleteMin) });
</script>

<Seo {lang} title="{t(lang, 'privacy.title')} — {t(lang, 'app.name')}" desc={t(lang, 'privacy.desc', { min: minutes(lang, DELETE_AFTER_MIN) })} path="privacy/" />

<article class="page textpage prose">
	<h1>{t(lang, 'privacy.title')}</h1>
	{#if IS_APP}
		<p class="lead">{t(lang, 'privacy.app.lead')}</p>
		{#each ['files', 'kept', 'net'] as const as s (s)}
			<h2>{t(lang, `privacy.app.${s}.h`)}</h2>
			<p>{t(lang, `privacy.app.${s}.p`)}</p>
		{/each}
	{:else}
		<p class="lead">{t(lang, 'privacy.lead')}</p>
		{#each sections as s (s)}
			<h2>{t(lang, `privacy.${s}.h`)}</h2>
			<p>{t(lang, `privacy.${s}.p`, vars)}</p>
		{/each}
		<h2>{t(lang, 'privacy.app.kept.h')}</h2>
		<p>{t(lang, 'privacy.app.kept.p')}</p>
	{/if}
	<h2>{t(lang, 'privacy.source.h')}</h2>
	<p>{t(lang, 'privacy.source.p')} <a href={REPO_URL} rel="noopener">{t(lang, 'about.source')}</a></p>
</article>
