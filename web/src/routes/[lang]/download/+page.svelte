<script lang="ts">
	import { onMount } from 'svelte';
	import Logo from '#lib/components/Logo.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import Ui from '#lib/components/Ui.svelte';
	import { REPO_URL } from '#lib/config.ts';
	import { t } from '#lib/i18n/index.ts';
	import { VERSION } from '#lib/version.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);

	/** The program's page on the website: what it is, what it does, and the file for the visitor's device. */
	const file = (end: string) => `${REPO_URL}/releases/latest/download/rozma-${VERSION}-${end}`;
	const PACKAGES = [
		{ id: 'windows', icon: 'windows-logo', files: [['setup', file('windows-setup.exe')], ['portable', file('windows-portable.exe')]] },
		{ id: 'android', icon: 'android-logo', files: [['apk', file('android.apk')]] },
		{ id: 'linux', icon: 'linux-logo', files: [['deb', file('linux-amd64.deb')], ['appimage', file('linux-x86_64.AppImage')]] }
	] as const;
	const FEATURES = ['private', 'scan', 'pdf', 'ocr', 'images', 'docs', 'media', 'office', 'arabic'] as const;
	const ICONS = { private: 'shield-check', scan: 'scan', pdf: 'file-pdf', ocr: 'text-aa', images: 'image', docs: 'file-doc', media: 'film-strip', office: 'calculator', arabic: 'translate' } as const;

	/** The visitor's own system first. */
	let mine = $state<string>('');
	onMount(() => {
		const ua = navigator.userAgent;
		mine = /Android/i.test(ua) ? 'android' : /Windows/i.test(ua) ? 'windows' : /Linux/i.test(ua) ? 'linux' : '';
	});
	const ordered = $derived([...PACKAGES].sort((a, b) => Number(b.id === mine) - Number(a.id === mine)));
</script>

<Seo {lang} title="{t(lang, 'dl.title')} — {t(lang, 'app.name')}" desc={t(lang, 'dl.lead')} path="download/" />

<article class="page dl">
	<header class="hero">
		<Logo />
		<h1 class="h1">{t(lang, 'dl.title')}</h1>
		<p class="lead">{t(lang, 'dl.lead')}</p>
		<p class="muted">{t(lang, 'dl.version', { v: VERSION })}</p>
	</header>

	<section class="packs" aria-label={t(lang, 'dl.title')}>
		{#each ordered as p (p.id)}
			<div class="card pack" class:mine={p.id === mine} data-testid="dl-{p.id}">
				<h2 class="h2"><Ui name={p.icon} w="fill" />{t(lang, `dl.${p.id}`)}{#if p.id === mine}<span class="badge">{t(lang, 'dl.yours')}</span>{/if}</h2>
				<p class="muted">{t(lang, `dl.${p.id}.needs`)}</p>
				<div class="btns">
					{#each p.files as [kind, href], i (kind)}
						<a class="btn {i === 0 ? 'big' : 'line'}" {href} rel="noopener"><Ui name="download-simple" />{t(lang, `dl.file.${kind}`)}</a>
					{/each}
				</div>
				<ol class="steps">
					{#each [1, 2, 3] as const as n (n)}<li>{t(lang, `dl.${p.id}.step${n}`)}</li>{/each}
				</ol>
			</div>
		{/each}
	</section>
	<p class="muted center">{t(lang, 'dl.check')} <a href="{REPO_URL}/releases/latest" rel="noopener"><u>{t(lang, 'dl.all')}</u></a></p>

	<section aria-labelledby="dl-f">
		<h2 class="h1" id="dl-f">{t(lang, 'dl.features')}</h2>
		<div class="feats">
			{#each FEATURES as f (f)}
				<div class="card feat"><Ui name={ICONS[f]} w="duotone" /><div><strong>{t(lang, `dl.f.${f}`)}</strong><p>{t(lang, `dl.f.${f}.p`)}</p></div></div>
			{/each}
		</div>
	</section>
</article>

<style>
	.dl {
		display: grid;
		gap: 28px;
	}
	.hero {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: 8px;
		padding-block: 12px;
	}
	.lead {
		max-width: 60ch;
		font-size: var(--fs-lg, 1.15rem);
		color: var(--ink2);
	}
	.packs {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr));
		gap: 16px;
		align-items: start;
	}
	.pack {
		padding: 20px;
		display: grid;
		gap: 12px;
	}
	.pack.mine {
		outline: 2px solid var(--brand);
	}
	.pack .h2 {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.badge {
		font-size: var(--fs-sm);
		font-weight: 600;
		padding: 2px 10px;
		border-radius: var(--r-pill);
		background: var(--brand-tint);
		color: var(--brand-ink);
	}
	.btns {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.steps {
		margin: 0;
		padding-inline-start: 1.3em;
		color: var(--ink2);
		font-size: var(--fs-sm);
		display: grid;
		gap: 4px;
	}
	.center {
		text-align: center;
	}
	.feats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
		gap: 12px;
		margin-top: 14px;
	}
	.feat {
		display: flex;
		gap: 12px;
		padding: 16px;
		align-items: flex-start;
	}
	.feat :global(.ui) {
		font-size: 28px;
		color: var(--brand-ink);
		flex: none;
	}
	.feat p {
		color: var(--ink2);
		font-size: var(--fs-sm);
		margin-top: 2px;
	}
</style>
