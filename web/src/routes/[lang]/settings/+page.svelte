<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Ui from '#lib/components/Ui.svelte';
	import { REPO_URL } from '#lib/config.ts';
	import { formatSize, t } from '#lib/i18n/index.ts';
	import { forgetAll, loadRecent, recent } from '#lib/recent.svelte.ts';
	import { rememberLang, setKeepFiles, settings, setTheme } from '#lib/settings.svelte.ts';
	import { VERSION } from '#lib/version.ts';
	import { facts, line } from '#lib/scan/facts.ts';
	import CopyButton from '#lib/widgets/CopyButton.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);
	/** How fast the scanner was here last time, to copy into a message. */
	let scanner = $state('');
	onMount(() => {
		loadRecent();
		scanner = line(facts());
	});

	const THEMES = [
		{ id: 'light', a: '#eceff3', b: '#eceff3', c: '#fff' },
		{ id: 'dark', a: '#0b1115', b: '#0b1115', c: '#1b262e' },
		{ id: 'system', a: '#eceff3', b: '#0b1115', c: '#8a97a3' }
	] as const;
	const total = $derived(recent.list.reduce((n, r) => n + r.size, 0));
	const inLang = (l: string) => page.url.pathname.replace(/\/(ar|en)(\/|$)/, `/${l}$2`);
	let asking = $state(false);
	const chevron = $derived(lang === 'ar' ? 'caret-left' : 'caret-right');
</script>

<svelte:head><title>{t(lang, 'nav.settings')} — {t(lang, 'app.name')}</title></svelte:head>

<div class="page">
	<header class="phead"><h1 class="h1">{t(lang, 'nav.settings')}</h1></header>
	<div class="setgrid">
		<div class="stack">
			<section class="card setcard" aria-labelledby="s-lang">
				<h2 class="h2" id="s-lang"><Ui name="translate" />{t(lang, 'set.lang')}</h2>
				<nav class="seg" aria-labelledby="s-lang">
					{#each [['ar', 'العربية'], ['en', 'English']] as [l, name] (l)}
						<a class:on={lang === l} href={inLang(l)} hreflang={l} lang={l} aria-current={lang === l ? 'true' : undefined} onclick={() => rememberLang(l)}>{name}</a>
					{/each}
				</nav>
			</section>
			<section class="card setcard" aria-labelledby="s-theme">
				<h2 class="h2" id="s-theme"><Ui name="palette" />{t(lang, 'set.theme')}</h2>
				<div class="themes" role="radiogroup" aria-labelledby="s-theme">
					{#each THEMES as x (x.id)}
						<button class="theme" class:on={settings.theme === x.id} role="radio" aria-checked={settings.theme === x.id} type="button" style="--a:{x.a};--b:{x.b};--c:{x.c}" onclick={() => setTheme(x.id)}><i></i>{t(lang, `set.theme.${x.id}`)}</button>
					{/each}
				</div>
			</section>
			<section class="card setcard" aria-labelledby="s-files">
				<h2 class="h2" id="s-files"><Ui name="folder-simple" />{t(lang, 'nav.files')}</h2>
				<button class="sw" class:on={settings.keepFiles} role="switch" aria-checked={settings.keepFiles} type="button" onclick={() => setKeepFiles(!settings.keepFiles)}>
					<span class="stx"><strong>{t(lang, 'set.keep')}</strong><small>{t(lang, 'set.keepHint')}</small></span><span class="track"></span>
				</button>
				<div class="srow">
					<div class="stx"><strong>{t(lang, 'set.used')}</strong><small>{t(lang, 'set.usedNow', { n: recent.list.length, size: formatSize(lang, total) })}</small></div>
					{#if asking}
						<button class="btn danger" type="button" onclick={() => (forgetAll(), (asking = false))}>{t(lang, 'set.clearYes')}</button>
						<button class="btn ghost" type="button" onclick={() => (asking = false)}>{t(lang, 'set.no')}</button>
					{:else}
						<button class="btn soft" type="button" disabled={!recent.list.length} onclick={() => (asking = true)}><Ui name="trash" />{t(lang, 'set.clear')}</button>
					{/if}
				</div>
			</section>
		</div>
		<div class="stack">
			<section class="card setcard" aria-labelledby="s-about">
				<h2 class="h2" id="s-about"><Ui name="info" />{t(lang, 'set.about')}</h2>
				<div class="about">
					<span class="logo"><Ui name="flask" w="fill" /></span>
					<div class="grow"><strong>{t(lang, 'app.name')}</strong><div class="muted">{t(lang, 'set.version')} <span class="num">{VERSION}</span>. {t(lang, 'set.promise')}</div></div>
				</div>
				<a class="srow" href={resolve('/[lang]/privacy', { lang }) + '/'}><span class="stx"><strong>{t(lang, 'privacy.title')}</strong><small>{t(lang, 'set.privacyHint')}</small></span><Ui name={chevron} w="bold" /></a>
				<a class="srow" href={resolve('/[lang]/licenses', { lang }) + '/'}><span class="stx"><strong>{t(lang, 'lic.title')}</strong><small>{t(lang, 'lic.hint')}</small></span><Ui name={chevron} w="bold" /></a>
				<a class="srow" href="{REPO_URL}/issues/new/choose" target="_blank" rel="noopener"><span class="stx"><strong>{t(lang, 'set.report')}</strong><small>{t(lang, 'set.reportHint')}</small></span><Ui name={chevron} w="bold" /></a>
				{#if scanner}
					<div class="srow"><span class="stx"><strong>{t(lang, 'set.scanner')}</strong><small>{t(lang, 'set.scannerHint')}</small><small class="facts" dir="ltr">{scanner}</small></span><CopyButton {lang} text={scanner} /></div>
				{/if}
				<a class="srow" href={REPO_URL} target="_blank" rel="noopener"><span class="stx"><strong>{t(lang, 'footer.source')}</strong><small>AGPL-3.0</small></span><Ui name={chevron} w="bold" /></a>
			</section>
		</div>
	</div>
</div>

<style>
	.seg a {
		display: grid;
		place-items: center;
		min-height: 48px;
		border-radius: var(--r-pill);
		font-weight: 500;
		color: var(--ink2);
	}
	.seg a.on {
		background: var(--card);
		color: var(--ink);
		font-weight: 600;
		box-shadow: 0 1px 3px rgb(11 26 42 / 0.18);
	}
	.facts {
		font-family: ui-monospace, monospace;
		text-align: start;
		overflow-wrap: anywhere;
	}
	.srow {
		flex-wrap: wrap;
	}
</style>
