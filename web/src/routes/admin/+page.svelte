<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t } from '#lib/i18n/index.ts';
	import { api } from '#lib/admin/api.ts';
	import { adminLang } from '#lib/admin/lang.svelte.ts';

	const lang = $derived(adminLang.lang);
	let ready = $state(false);

	// Caddy already refuses this page without a session; this covers `npm run dev` and stale tabs.
	onMount(async () => {
		const s = await api<{ enabled: boolean; loggedIn: boolean }>('/api/admin/session').catch(() => null);
		if (!s?.loggedIn) return goto(resolve('/admin/login') + '/');
		ready = true;
	});
</script>

{#if ready}
	<h1 class="visually-hidden">{t(lang, 'admin.title')}</h1>
	<p>{t(lang, 'admin.welcome')}</p>
{/if}
