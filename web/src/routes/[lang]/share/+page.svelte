<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ToolCell from '#lib/components/ToolCell.svelte';
	import { serverCapabilities } from '#lib/config.ts';
	import { handOff } from '#lib/handoff.ts';
	import { formatSize, t } from '#lib/i18n/index.ts';
	import { platform } from '#lib/platform/index.ts';
	import { readList } from '#lib/platform/desktop.ts';
	import { clearInbox, readInbox } from '#lib/share.ts';
	import { tools } from '#lib/registry/tools.ts';
	import type { Tool } from '#lib/registry/types.ts';
	import { validate } from '#lib/workers/runner.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const lang = $derived(data.lang);

	let files = $state<File[] | null>(null);
	let caps = $state(new Set<string>());

	onMount(async () => {
		const asked = new URLSearchParams(location.search);
		const token = platform() !== 'web' ? asked.get('open') : null; // the desktop's file manager, Android's "Share" and "Open with"
		[files, caps] = await Promise.all([token ? readList(`/api/opened/${token}`).catch(() => []) : readInbox(), serverCapabilities()]);
		// A right-click action names its tool: straight to it.
		const tool = tools.find((x) => x.id === asked.get('tool'));
		if (tool && files.length) {
			handOff(files);
			goto(resolve('/[lang]/[tool]', { lang, tool: tool.id }) + '/', { replaceState: true });
		}
	});

	const fits = (tool: Tool, list: File[]) =>
		!tool.widget &&
		(tool.runtime === 'browser' || caps.has(tool.id)) &&
		(list.length === 1 || tool.batch || !!tool.combine) &&
		list.every((f) => !validate(tool, f));
	const matches = $derived(files?.length ? tools.filter((tool) => fits(tool, files!)) : []);

	function pick() {
		handOff(files ?? []);
		clearInbox();
	}
</script>

<svelte:head>
	<title>{t(lang, 'share.title')} — {t(lang, 'app.name')}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page">
	<h1 class="h1">{t(lang, 'share.title')}</h1>
	{#if files === null}
		<p class="muted">…</p>
	{:else if !files.length}
		<p>{t(lang, 'share.none')}</p>
		<p><a class="btn" href={resolve('/[lang]', { lang }) + '/'}>{t(lang, 'nav.home')}</a></p>
	{:else}
		<ul class="card pad files" data-testid="shared-files">
			{#each files as f, i (i)}
				<li><span dir="auto">{f.name}</span> <span class="muted">{formatSize(lang, f.size)}</span></li>
			{/each}
		</ul>
		<h2>{t(lang, matches.length ? 'share.pick' : 'share.noTool')}</h2>
		<p><a href={resolve('/[lang]/pipelines', { lang }) + '/'} onclick={pick}>{t(lang, 'share.chain')}</a></p>
		<div class="card pad nexttools">
			{#each matches as tool (tool.id)}
				<ToolCell id={tool.id} {lang} onpick={pick} />
			{/each}
		</div>
	{/if}
</div>

<style>
	.page {
		gap: 14px;
	}
	h2 {
		font-size: var(--fs-lg);
	}
	.files {
		list-style: none;
		margin: 0;
		display: grid;
		gap: 8px;
	}
	.files li {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		overflow-wrap: anywhere;
	}
	.nexttools {
		margin: 0;
	}
	p a:not(.btn) {
		color: var(--brand-ink);
		text-decoration: underline;
	}
</style>
