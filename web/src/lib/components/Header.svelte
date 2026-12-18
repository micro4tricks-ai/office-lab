<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { t } from '../i18n';
	import { install, promptInstall } from '../install.svelte';
	import { search } from '../search.svelte';
	import type { Lang } from '../registry/types';
	import Icon from './Icon.svelte';

	let { lang }: { lang: Lang } = $props();

	const other = $derived<Lang>(lang === 'ar' ? 'en' : 'ar');
	const otherHref = $derived(page.url.pathname.replace(/\/(ar|en)(\/|$)/, `/${other}$2`));
	const home = $derived(resolve('/[lang]', { lang }) + '/');

	/** Typing on another page takes you to the homepage, where the results are (focus stays here). */
	function typed() {
		if (page.url.pathname !== home) goto(home, { reset: false });
	}

	let dark = $state(false);

	onMount(() => {
		let saved: string | null = null;
		try {
			saved = localStorage.getItem('theme');
		} catch {}
		dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
		if (saved) document.documentElement.dataset.theme = saved;
	});

	function toggleTheme() {
		dark = !dark;
		const theme = dark ? 'dark' : 'light';
		document.documentElement.dataset.theme = theme;
		try {
			localStorage.setItem('theme', theme);
		} catch {}
	}

	/** "/" jumps to the search box (unless you are typing somewhere already). */
	function slash(e: KeyboardEvent) {
		if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
		const el = e.target as HTMLElement | null;
		if (el?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
		e.preventDefault();
		const box = document.getElementById('q') as HTMLInputElement | null;
		box?.focus();
		box?.select();
	}

	function rememberLang() {
		try {
			localStorage.setItem('lang', other);
		} catch {}
	}
</script>

<svelte:window onkeydown={slash} />

<a class="skip" href="#main">{t(lang, 'nav.skip')}</a>
<header>
	<div class="container bar">
		<a class="brand" href={home} aria-label={t(lang, 'nav.home')}>
			<span class="logo"><Icon name="flask" size={20} /></span>
			<span class="name">{t(lang, 'app.name')}</span>
		</a>
		<div class="search" role="search">
			<label class="visually-hidden" for="q">{t(lang, 'search.label')}</label>
			<span class="search-icon"><Icon name="search" size={18} /></span>
			<input
				id="q"
				type="search"
				bind:value={search.q}
				oninput={typed}
				placeholder={t(lang, 'search.placeholder')}
				autocomplete="off"
				enterkeyhint="search"
				aria-keyshortcuts="/"
			/>
		</div>
		<nav class="actions" aria-label={t(lang, 'nav.settings')}>
			<a
				class="icon-btn lang"
				href={otherHref}
				hreflang={other}
				lang={other}
				aria-label={t(lang, 'nav.langLabel')}
				onclick={rememberLang}
				data-sveltekit-noscroll
			>
				<Icon name="globe" />
				<span>{t(lang, 'nav.lang')}</span>
			</a>
			{#if install.offer}
				<button class="icon-btn lang" type="button" onclick={promptInstall} aria-label={t(lang, 'install.label')}>
					<Icon name="download" />
					<span>{t(lang, 'install.btn')}</span>
				</button>
			{/if}
			<button
				class="icon-btn"
				type="button"
				onclick={toggleTheme}
				aria-label={t(lang, dark ? 'theme.toLight' : 'theme.toDark')}
				title={t(lang, dark ? 'theme.toLight' : 'theme.toDark')}
			>
				<Icon name={dark ? 'sun' : 'moon'} />
			</button>
		</nav>
	</div>
</header>

<style>
	.skip {
		position: absolute;
		inset-inline-start: var(--space-4);
		top: -4rem;
		z-index: 10;
		padding: var(--space-2) var(--space-4);
		background: var(--accent);
		color: var(--on-accent);
		border-radius: var(--radius-sm);
	}
	.skip:focus {
		top: var(--space-2);
	}
	/* One sticky bar on every page: logo, search, language, theme (roadmap Stage 1.2). */
	header {
		position: sticky;
		top: 0;
		z-index: 20;
		border-bottom: 1px solid var(--border);
		background: var(--surface);
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 60px;
	}
	.search {
		position: relative;
		flex: 1;
		max-width: 40rem;
		margin-inline: auto;
	}
	.search-icon {
		position: absolute;
		inset-inline-start: var(--space-3);
		top: 50%;
		transform: translateY(-50%);
		color: var(--muted);
		display: flex;
		pointer-events: none;
	}
	.search input {
		width: 100%;
		min-height: var(--tap);
		padding-inline: calc(var(--space-3) + 26px) var(--space-3);
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--bg);
		font-size: 1rem;
	}
	.search input:focus-visible {
		border-color: var(--accent);
	}
	.brand {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: 800;
		font-size: 1.25rem;
		color: var(--text);
		text-decoration: none;
		min-height: var(--tap);
	}
	.logo {
		display: grid;
		place-items: center;
		flex: none;
		width: 34px;
		height: 34px;
		border-radius: 10px;
		background: var(--accent);
		color: var(--on-accent);
	}
	.actions {
		display: flex;
		flex: none;
		gap: var(--space-2);
	}
	.icon-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-width: var(--tap);
		min-height: var(--tap);
		padding: 0 var(--space-3);
		border-radius: 999px;
		border: 1px solid var(--border);
		background: transparent;
		color: var(--text);
		text-decoration: none;
		cursor: pointer;
		font-weight: 600;
		font-size: 0.95rem;
	}
	.icon-btn:hover {
		border-color: var(--accent);
	}
	/* Tablets and phones: the logo without the name, icon-only buttons, so the search box fits. */
	@media (max-width: 760px) {
		.name,
		.lang span {
			display: none;
		}
		.bar {
			gap: var(--space-2);
		}
		.icon-btn {
			padding: 0;
		}
	}
</style>
