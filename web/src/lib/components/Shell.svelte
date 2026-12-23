<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { t } from '../i18n';
	import type { Lang } from '../registry/types';
	import { loadSettings, setTheme, settings } from '../settings.svelte';
	import { toast } from '../toast.svelte';
	import Logo from './Logo.svelte';
	import Ui, { type IconName } from './Ui.svelte';

	/** The app's frame: a rail on tablets and computers, a bottom bar on phones (DESIGN.md §6). */
	let { lang, children, focus = false }: { lang: Lang; children: Snippet; focus?: boolean } = $props();

	const at = (path: string) => `${resolve('/[lang]', { lang })}/${path}`;
	const nav: { key: 'home' | 'scan' | 'files' | 'chains' | 'settings'; path: string; icon: IconName }[] = [
		{ key: 'home', path: '', icon: 'house' },
		{ key: 'scan', path: 'scan/', icon: 'scan' },
		{ key: 'files', path: 'files/', icon: 'folder-simple' },
		{ key: 'chains', path: 'pipelines/', icon: 'flow-arrow' },
		{ key: 'settings', path: 'settings/', icon: 'gear-six' }
	];
	/** Tools belong to Home; the pages under Settings (about, privacy, licences) to Settings. */
	const here = $derived.by(() => {
		const id = page.route.id ?? '';
		return id.endsWith('/scan') ? 'scan' : id.endsWith('/files') ? 'files' : id.endsWith('/pipelines') ? 'chains' : /\/(settings|about|privacy|licenses|api)$/.test(id) ? 'settings' : 'home';
	});

	let main: HTMLElement;
	onMount(loadSettings);
	// The content scrolls inside <main>, so a new page has to start at its top.
	$effect(() => {
		page.url.pathname;
		main.scrollTop = 0;
	});
</script>

<!-- `short`: the bar at the bottom of a phone, where a long name would take two lines. -->
{#snippet items(short = false)}
	{#each nav as n (n.key)}
		<a class="navi" class:on={here === n.key} href={at(n.path)} aria-current={here === n.key ? 'page' : undefined}>
			<span class="navic"><Ui name={n.icon} w={here === n.key ? 'fill' : 'regular'} /></span>
			<span>{t(lang, short && n.key === 'scan' ? 'nav.scanShort' : `nav.${n.key}`)}</span>
		</a>
	{/each}
{/snippet}

<a class="skip" href="#main">{t(lang, 'nav.skip')}</a>
<div class="app" class:focus>
	<nav class="rail" aria-label={t(lang, 'nav.main')}>
		<a class="brand" href={at('')} aria-label={t(lang, 'app.name')}>
			<Logo /><span class="bname">{t(lang, 'app.name')}</span>
		</a>
		<div class="nav">{@render items()}</div>
		<button class="iconbtn themebtn" type="button" onclick={() => setTheme(settings.dark ? 'light' : 'dark')} aria-label={t(lang, settings.dark ? 'theme.toLight' : 'theme.toDark')}>
			<Ui name={settings.dark ? 'sun' : 'moon'} />
		</button>
	</nav>
	<main id="main" class="main" tabindex="-1" bind:this={main}>{@render children()}</main>
	<nav class="bottom" aria-label={t(lang, 'nav.main')}>{@render items(true)}</nav>
</div>
<div aria-live="polite">
	{#if toast.text}<div class="toast"><Ui name="check-circle" w="fill" /><span class="msg">{toast.text}</span></div>{/if}
</div>

<style>
	.skip {
		position: absolute;
		inset-inline-start: 16px;
		top: -5rem;
		z-index: 40;
		padding: 12px 18px;
		background: var(--brand);
		color: var(--on-brand);
		border-radius: var(--r-md);
	}
	.skip:focus {
		top: 8px;
	}
	main:focus {
		outline: none;
	}
	.msg {
		padding: 10px 0;
		padding-inline-end: 10px;
	}
</style>
