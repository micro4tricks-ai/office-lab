<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '../i18n';
	import { came, closePhone, openPhone } from '../platform/desktop';
	import type { Lang } from '../registry/types';
	import Ui from './Ui.svelte';

	/** A code to scan with the phone; the pictures sent from its page arrive here over the local network. */
	let { lang, onfiles, onclose }: { lang: Lang; onfiles: (files: File[]) => void; onclose: () => void } = $props();

	let urls = $state<string[] | null>(null);
	let at = $state(0);
	let svg = $state('');
	let files = $state.raw<File[]>([]);
	let dialog: HTMLElement;

	$effect(() => {
		const url = urls?.[at];
		if (!url) return;
		import('qrcode-generator').then(({ default: qrcode }) => {
			const q = qrcode(0, 'M');
			q.addData(url);
			q.make();
			svg = q.createSvgTag({ cellSize: 6, margin: 12, scalable: true });
		});
	});
	onMount(() => {
		dialog.focus();
		let timer: ReturnType<typeof setTimeout>;
		let gone = false;
		const look = async () => {
			try {
				const fresh = await came(files.length);
				if (fresh.length && !gone) files = [...files, ...fresh];
			} catch (e) {
				console.warn('[office-lab] phone:', e); // asked again in a moment
			}
			if (!gone) timer = setTimeout(look, 1000);
		};
		openPhone().then((u) => {
			urls = u;
			look();
		}, () => (urls = []));
		return () => {
			gone = true;
			clearTimeout(timer);
			closePhone();
		};
	});
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />
<div class="scrim">
	<div class="dialog wide" role="dialog" aria-modal="true" aria-labelledby="pht" tabindex="-1" bind:this={dialog} data-testid="phone-sheet" data-url={urls?.[at]}>
		<div class="row"><h2 class="dtitle grow" id="pht">{t(lang, 'phone.title')}</h2><button class="iconbtn" type="button" onclick={onclose} aria-label={t(lang, 'nav.close')}><Ui name="x" /></button></div>
		{#if urls && !urls.length}
			<div class="note warn"><Ui name="warning" w="fill" /><p class="ntx">{t(lang, 'phone.none')}</p></div>
		{:else}
			<p>{t(lang, 'phone.text')}</p>
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- drawn by our own QR library from our own address -->
			<div class="code" aria-hidden="true">{@html svg}</div>
			<p class="state" role="status">{files.length ? t(lang, 'phone.came', { n: files.length }) : t(lang, 'phone.waiting')}</p>
			<div class="note"><Ui name="info" w="fill" /><div class="ntx"><p>{t(lang, 'phone.same')}</p><p>{t(lang, 'phone.firewall')}</p></div></div>
			{#if urls && urls.length > 1}<button class="btn ghost" type="button" onclick={() => (at = (at + 1) % urls!.length)}>{t(lang, 'phone.other')}</button>{/if}
		{/if}
		<div class="dacts"><button class="btn big wide" type="button" disabled={!files.length} onclick={() => onfiles(files)}><Ui name="check" w="bold" />{t(lang, 'phone.use')}</button></div>
	</div>
</div>

<style>
	.code {
		width: min(260px, 70%);
		margin-inline: auto;
		background: #fff;
		border-radius: var(--r-md);
		padding: 6px;
	}
	.code :global(svg) {
		display: block;
		width: 100%;
		height: auto;
	}
	.state {
		text-align: center;
		font-weight: 600;
	}
	.dialog:focus {
		outline: none;
	}
</style>
