<script lang="ts">
	import '#lib/styles/admin.css';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Logo from '#lib/components/Logo.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import { HAS_SERVER } from '#lib/config.ts';
	import { t } from '#lib/i18n/index.ts';
	import { api } from '#lib/admin/api.ts';
	import { adminLang, initAdminLang, setAdminLang } from '#lib/admin/lang.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	const lang = $derived(adminLang.lang);
	const onLogin = $derived(page.url.pathname.includes('/admin/login'));

	onMount(initAdminLang);

	// Bilingual and RTL-correct (roadmap Stage 3 B7): <html lang/dir> follow the chosen language.
	$effect(() => {
		document.documentElement.lang = lang;
		document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
	});

	async function logout() {
		await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
		goto(resolve('/admin/login') + '/');
	}
</script>

<svelte:head>
	<title>{t(lang, 'admin.title')} — {t(lang, 'app.name')}</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<header class="bar">
	<div class="container row">
		<a class="brand" href={resolve('/admin') + '/'}>
			<Logo />
			{t(lang, 'admin.title')}
		</a>
		<nav class="actions" aria-label={t(lang, 'nav.settings')}>
			<button class="btn" type="button" lang={lang === 'ar' ? 'en' : 'ar'} onclick={() => setAdminLang(lang === 'ar' ? 'en' : 'ar')}>
				<Icon name="globe" size={18} />{lang === 'ar' ? 'English' : 'العربية'}
			</button>
			{#if !onLogin && HAS_SERVER}
				<button class="btn" type="button" onclick={logout}>{t(lang, 'admin.logout')}</button>
			{/if}
		</nav>
	</div>
</header>

<main id="main" class="container">
	{#if HAS_SERVER}
		{@render children()}
	{:else}
		<p class="note" role="note">{t(lang, 'admin.noServer')}</p>
	{/if}
</main>

<style>
	.bar {
		position: sticky;
		top: 0;
		z-index: 20;
		background: var(--surface);
		border-bottom: 1px solid var(--border);
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		min-height: 56px;
	}
	.brand {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: 800;
		color: var(--text);
		text-decoration: none;
		min-height: var(--tap);
	}
	.bar :global(.logo) {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border-radius: 8px;
		background: #0f6e66;
	}
	.bar :global(.logo svg) {
		width: 24px;
		height: 24px;
	}
	.actions {
		display: flex;
		gap: var(--space-2);
	}
	.actions .btn {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		min-height: var(--tap);
	}
	main {
		padding-block: var(--space-6) var(--space-12);
	}
	.note {
		padding: var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		background: var(--surface);
	}
</style>
