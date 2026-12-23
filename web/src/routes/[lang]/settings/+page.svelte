<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Logo from '#lib/components/Logo.svelte';
	import Ui from '#lib/components/Ui.svelte';
	import { REPO_URL } from '#lib/config.ts';
	import { formatSize, t } from '#lib/i18n/index.ts';
	import { forgetAll, loadRecent, recent } from '#lib/recent.svelte.ts';
	import { rememberLang, setKeepFiles, settings, setTheme } from '#lib/settings.svelte.ts';
	import { VERSION } from '#lib/version.ts';
	import { dropModel, getModel, loadModels, models } from '#lib/ai-models.svelte.ts';
	import { dropPack, getPack, loadPacks, packs } from '#lib/packs.svelte.ts';
	import { menuState, setMenu } from '#lib/platform/desktop.ts';
	import { platform } from '#lib/platform/index.ts';
	import { say } from '#lib/toast.svelte.ts';
	import { askUpdate, loadUpdate, update } from '#lib/updates.svelte.ts';
	import { facts, line } from '#lib/scan/facts.ts';
	import CopyButton from '#lib/widgets/CopyButton.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);
	/** How fast the scanner was here last time, to copy into a message. */
	let scanner = $state('');
	let menu = $state({ possible: false, on: false });
	async function toggleMenu() {
		const { ok } = await setMenu(!menu.on, lang);
		if (!ok) say(t(lang, 'set.menuFail'));
		menu = await menuState();
	}
	onMount(() => {
		loadRecent();
		loadPacks();
		loadModels();
		if (platform() === 'desktop') menuState().then((m) => (menu = m));
		loadUpdate();
		scanner = line(facts());
	});

	const THEMES = [
		{ id: 'light', a: '#eceff3', b: '#eceff3', c: '#fff' },
		{ id: 'dark', a: '#0b1115', b: '#0b1115', c: '#1b262e' },
		{ id: 'system', a: '#eceff3', b: '#0b1115', c: '#8a97a3' }
	] as const;
	const total = $derived(recent.list.reduce((n, r) => n + r.size, 0));
	const inLang = (l: string) => page.url.pathname.replace(/\/(ar|en)(\/|$)/, `/${l}$2`);
	/** A new issue that already says the app's version and the kind of system: nothing else, never a file's name or content. */
	let reportLink = $state(`${REPO_URL}/issues/new/choose`);
	onMount(() => {
		const where = platform();
		const system = where === 'android' ? 'Android' : where === 'web' ? 'Website' : /Windows/i.test(navigator.userAgent) ? 'Windows' : 'Linux';
		reportLink = `${REPO_URL}/issues/new?template=bug_report.yml&device=${encodeURIComponent(`Rozma ${VERSION}, ${system}`)}`;
	});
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
			{#if menu.possible}
				<section class="card setcard">
					<button class="sw" class:on={menu.on} role="switch" aria-checked={menu.on} type="button" onclick={toggleMenu}>
						<span class="stx"><strong>{t(lang, 'set.menu')}</strong><small>{t(lang, 'set.menuHint')}</small></span><span class="track"></span>
					</button>
				</section>
			{/if}
			{#if packs.list.length}
				<section class="card setcard" aria-labelledby="s-packs">
					<h2 class="h2" id="s-packs"><Ui name="package" />{t(lang, 'set.packs')}</h2>
					<p class="muted">{t(lang, 'set.packsHint')}</p>
					{#each packs.list as p (p.id)}
						{@const name = t(lang, `pack.${p.id}`)}
						{@const working = p.state === 'downloading' || p.state === 'unpacking'}
						<div class="srow" data-testid="pack-{p.id}" data-state={p.state}>
							<div class="stx">
								<strong>{name}</strong>
								<small>{t(lang, `pack.${p.id}.why`)}</small>
								<small>
									{#if p.state === 'ready'}{p.source === 'system' ? t(lang, 'set.packSystem') : t(lang, 'set.packHere', { size: formatSize(lang, p.unpacked) })}
									{:else if p.state === 'downloading'}{t(lang, 'pack.progress', { done: formatSize(lang, p.done), size: formatSize(lang, p.size) })}
									{:else if p.state === 'unpacking'}{t(lang, 'pack.unpacking')}
									{:else if p.state === 'failed'}{t(lang, `pack.error.${p.error ?? 'unpack'}`)}
									{:else if p.state === 'unsupported'}{t(lang, 'pack.unsupported')}
									{:else}{t(lang, 'set.packSize', { size: formatSize(lang, p.size) })}{/if}
								</small>
								{#if working}<div class="bar" style="--p:{p.state === 'unpacking' ? 100 : Math.max(2, (100 * p.done) / p.size)}%"><i></i></div>{/if}
							</div>
							{#if working}<button class="iconbtn" type="button" aria-label={t(lang, 'set.packStop', { name })} onclick={() => dropPack(p.id)}><Ui name="x" /></button>
							{:else if p.state === 'ready' && p.source === 'pack'}<button class="iconbtn" type="button" aria-label={t(lang, 'set.packDelete', { name })} onclick={() => dropPack(p.id)}><Ui name="trash" /></button>
							{:else if p.state === 'ready'}<span class="here"><Ui name="check-circle" w="fill" /></span>
							{:else if p.state !== 'unsupported'}<button class="iconbtn" type="button" aria-label={t(lang, 'set.packGet', { name })} onclick={() => getPack(p.id)}><Ui name="download-simple" /></button>{/if}
						</div>
					{/each}
				</section>
			{/if}
			{#if models.list.length}
				<section class="card setcard" aria-labelledby="s-models">
					<h2 class="h2" id="s-models"><Ui name="sparkle" />{t(lang, 'set.models')}</h2>
					<p class="muted">{t(lang, 'set.modelsHint')}</p>
					{#each models.list as m (m.id)}
						{@const name = t(lang, `model.${m.id}`)}
						<div class="srow" data-testid="model-{m.id}" data-state={m.state}>
							<div class="stx">
								<strong>{name}</strong>
								<small>
									{#if m.state === 'ready'}{t(lang, 'set.packHere', { size: formatSize(lang, m.size) })}
									{:else if m.state === 'downloading'}{t(lang, 'pack.progress', { done: formatSize(lang, m.done), size: formatSize(lang, m.size) })}
									{:else if m.state === 'failed'}{t(lang, `pack.error.${m.error ?? 'network'}`)}
									{:else}{t(lang, 'set.packSize', { size: formatSize(lang, m.size) })}{/if}
								</small>
								{#if m.state === 'downloading'}<div class="bar" style="--p:{Math.max(2, (100 * m.done) / m.size)}%"><i></i></div>{/if}
							</div>
							{#if m.state === 'downloading'}<button class="iconbtn" type="button" aria-label={t(lang, 'set.packStop', { name })} onclick={() => dropModel(m.id)}><Ui name="x" /></button>
							{:else if m.state === 'ready'}<button class="iconbtn" type="button" aria-label={t(lang, 'set.packDelete', { name })} onclick={() => dropModel(m.id)}><Ui name="trash" /></button>
							{:else}<button class="iconbtn" type="button" aria-label={t(lang, 'set.packGet', { name })} onclick={() => getModel(m.id)}><Ui name="download-simple" /></button>{/if}
						</div>
					{/each}
				</section>
			{/if}
			{#if update.now}
				{@const u = update.now}
				<section class="card setcard" aria-labelledby="s-update" data-testid="update" data-state={u.state}>
					<h2 class="h2" id="s-update"><Ui name="arrows-clockwise" />{t(lang, 'set.update')}</h2>
					<button class="sw" class:on={u.auto} role="switch" aria-checked={u.auto} type="button" onclick={() => askUpdate(`auto/${u.auto ? 'off' : 'on'}`)}>
						<span class="stx"><strong>{t(lang, 'set.updateAuto')}</strong><small>{t(lang, 'set.updateAutoHint')}</small></span><span class="track"></span>
					</button>
					<div class="srow" aria-live="polite">
						<div class="stx">
							{#if u.state === 'available'}
								<strong>{t(lang, 'set.updateFound', { v: u.version })}</strong>
								<small>{t(lang, u.can === 'install' ? 'set.updateFoundInstall' : 'set.updateFoundPage')}</small>
							{:else if u.state === 'downloading'}
								<strong>{t(lang, 'set.updateGetting', { v: u.version, done: formatSize(lang, u.done), size: formatSize(lang, u.total) })}</strong>
								<div class="bar" style="--p:{Math.max(2, u.total ? (100 * u.done) / u.total : 2)}%"><i></i></div>
							{:else if u.state === 'ready'}
								<strong>{t(lang, 'set.updateReady', { v: u.version })}</strong>
								<small>{t(lang, 'set.updateReadyHint')}</small>
							{:else if u.state === 'failed'}
								<strong>{t(lang, `set.updateError.${u.error || 'network'}`)}</strong>
							{:else}
								<strong>{t(lang, 'set.updateCurrent', { v: u.current })}</strong>
								<small>{u.state === 'checking' ? t(lang, 'set.updateChecking') : u.state === 'none' ? t(lang, 'set.updateNone') : ''}</small>
							{/if}
						</div>
						{#if u.state === 'available' && u.can === 'install'}<button class="btn" type="button" onclick={() => askUpdate('get')}><Ui name="download-simple" />{t(lang, 'set.updateGet')}</button>
						{:else if u.state === 'available'}<button class="btn" type="button" onclick={() => askUpdate('page')}>{t(lang, 'set.updatePage')}</button>
						{:else if u.state === 'downloading'}<button class="iconbtn" type="button" aria-label={t(lang, 'set.updateStop')} onclick={() => askUpdate('stop')}><Ui name="x" /></button>
						{:else if u.state === 'ready'}<button class="btn" type="button" onclick={() => askUpdate('install')}>{t(lang, 'set.updateInstall')}</button>
						{:else if u.state === 'failed'}
							<button class="btn soft" type="button" onclick={() => askUpdate('check')}>{t(lang, 'set.updateRetry')}</button>
							{#if u.error !== 'network'}<button class="btn ghost" type="button" onclick={() => askUpdate('page')}>{t(lang, 'set.updatePage')}</button>{/if}
						{:else}<button class="btn soft" type="button" disabled={u.state === 'checking'} onclick={() => askUpdate('check')}>{t(lang, 'set.updateNow')}</button>{/if}
					</div>
				</section>
			{/if}
			<section class="card setcard" aria-labelledby="s-about">
				<h2 class="h2" id="s-about"><Ui name="info" />{t(lang, 'set.about')}</h2>
				<div class="about">
					<Logo />
					<div class="grow"><strong>{t(lang, 'app.name')}</strong><div class="muted">{t(lang, 'set.version')} <span class="num">{VERSION}</span>. {t(lang, 'set.promise')}</div></div>
				</div>
				<a class="srow" href={resolve('/[lang]/privacy', { lang }) + '/'}><span class="stx"><strong>{t(lang, 'privacy.title')}</strong><small>{t(lang, 'set.privacyHint')}</small></span><Ui name={chevron} w="bold" /></a>
				<a class="srow" href={resolve('/[lang]/licenses', { lang }) + '/'}><span class="stx"><strong>{t(lang, 'lic.title')}</strong><small>{t(lang, 'lic.hint')}</small></span><Ui name={chevron} w="bold" /></a>
				<a class="srow" href={reportLink} target="_blank" data-testid="report" rel="noopener"><span class="stx"><strong>{t(lang, 'set.report')}</strong><small>{t(lang, 'set.reportHint')}</small></span><Ui name={chevron} w="bold" /></a>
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
	.here {
		width: var(--touch);
		display: grid;
		place-items: center;
		color: var(--ok);
	}
	.srow .bar {
		margin-top: 6px;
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
