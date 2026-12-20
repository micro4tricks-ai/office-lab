<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Ui from '../components/Ui.svelte';
	import { pageCount, t } from '../i18n';
	import type { Lang } from '../registry/types';
	import type { Quad } from './geometry';
	import { scaled } from './geometry';
	import { MODES, type Scan } from './scan.svelte';
	import { steady } from './steady';
	import type { Mode } from './store';

	/** The live view: finds the page, and takes it by itself when it is held still. */
	let {
		lang,
		scan,
		mode = $bindable(),
		rightFirst = $bindable(),
		retake = false,
		count,
		thumb,
		said,
		onshot,
		onfiles,
		onreview
	}: {
		lang: Lang;
		scan: Scan;
		mode: Mode;
		rightFirst: boolean;
		/** One page is being taken again: the kind of page is already settled. */
		retake?: boolean;
		count: number;
		thumb?: string;
		/** A word about the last page, shown until the next one is seen. */
		said: string;
		onshot: (photo: Blob, hint?: Quad) => void;
		onfiles: (files: File[]) => void;
		onreview: () => void;
	} = $props();

	/** The live picture is searched at this width: enough to find a page, quick on a phone. */
	const SEEN = 480;
	/** The longest side asked of the camera (A4 at 300 dpi is 3508). */
	const PHOTO_MAX = 4096;

	let video: HTMLVideoElement;
	let gallery: HTMLInputElement;
	let stream: MediaStream | undefined;
	let problem = $state<'' | 'denied' | 'none'>('');
	let live = $state(false);
	let size = $state({ w: 4, h: 3 });
	let quad = $state<Quad | null>(null);
	let held = $state(0);
	let auto = $state(true);
	let torch = $state<boolean | null>(null);
	let cameras = $state<string[]>([]);
	let current = '';
	let flash = $state(false);
	let shooting = $state(false);
	const still = steady();
	const busy = $derived(shooting || scan.state.busy > 0);

	async function start(device = '') {
		stop();
		problem = '';
		try {
			stream = await navigator.mediaDevices.getUserMedia({
				audio: false,
				video: { ...(device ? { deviceId: { exact: device } } : { facingMode: { ideal: 'environment' } }), width: { ideal: 2560 }, height: { ideal: 1920 } }
			});
		} catch (e) {
			console.warn('[office-lab] camera:', e);
			problem = (e as DOMException).name === 'NotAllowedError' ? 'denied' : 'none';
			return;
		}
		if (gone) return stop();
		const track = stream.getVideoTracks()[0];
		track.onended = () => (live = false);
		current = track.getSettings().deviceId ?? '';
		const can = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
		torch = can.torch ? false : null;
		cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d) => d.deviceId);
		video.srcObject = stream;
		await video.play().catch(() => {});
		live = true;
	}
	function stop() {
		for (const tr of stream?.getTracks() ?? []) tr.stop();
		stream = undefined;
		live = false;
		quad = null;
	}
	async function light() {
		const on = !torch;
		try {
			await stream!.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
			torch = on;
		} catch {
			torch = null; // it said it could, and cannot
		}
	}

	let gone = false;
	onMount(() => {
		start();
		look();
		// Another app may need the camera while this one is in the background.
		const away = () => (document.hidden ? stop() : !problem && start(current));
		document.addEventListener('visibilitychange', away);
		return () => {
			gone = true;
			document.removeEventListener('visibilitychange', away);
			stop();
		};
	});

	const rest = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
	async function look() {
		while (!gone) {
			if (!live || busy || video.readyState < 2 || !video.videoWidth) {
				await rest(120);
				continue;
			}
			const began = performance.now();
			const { videoWidth: w, videoHeight: h } = video;
			try {
				const k = SEEN / Math.max(w, h);
				const [fw, fh] = [Math.round(w * k), Math.round(h * k)];
				const frame = await createImageBitmap(video, { resizeWidth: fw, resizeHeight: fh, resizeQuality: 'medium' });
				const seen = await scan.lab().find(frame);
				if (gone) return;
				if (live && !busy) {
					size = { w, h };
					quad = seen.quad && scaled(seen.quad, w / fw, h / fh);
					const p = still.see({ quad: seen.quad, mark: seen.mark, at: performance.now(), size: SEEN });
					held = auto ? p : 0;
					if (auto && p >= 1) await shoot();
				}
			} catch (e) {
				console.warn('[office-lab] live view:', e);
				await rest(500);
			}
			// The phone should stay cool: never more than about eight looks a second.
			await rest(Math.max(30, 125 - (performance.now() - began)));
		}
	}

	/** The camera's own still photo where there is one (much sharper), else the picture on the screen. */
	async function photo(): Promise<Blob | null> {
		type Range = { min: number; max: number };
		type Still = { takePhoto(o?: object): Promise<Blob>; getPhotoCapabilities(): Promise<{ imageWidth?: Range; imageHeight?: Range }> };
		const Capture = (globalThis as unknown as { ImageCapture?: new (t: MediaStreamTrack) => Still }).ImageCapture;
		if (Capture)
			try {
				const cam = new Capture(stream!.getVideoTracks()[0]);
				// Some phones would hand over 50 or 108 megapixels: more than a page needs, and more than they can hold.
				const can = await Promise.race([cam.getPhotoCapabilities(), rest(1500)]);
				const [w, h] = [can?.imageWidth?.max ?? 0, can?.imageHeight?.max ?? 0];
				const k = PHOTO_MAX / Math.max(w, h, 1);
				const size = w && h && k < 1 ? { imageWidth: Math.round(w * k), imageHeight: Math.round(h * k) } : undefined;
				const shot = await Promise.race([cam.takePhoto(size), rest(6000)]);
				if (shot && shot.size > 1000) return shot;
			} catch {
				/* some cameras refuse: take the frame */
			}
		if (gone) return null; // the camera was closed while it was taking the picture
		const c = new OffscreenCanvas(video.videoWidth, video.videoHeight);
		c.getContext('2d')!.drawImage(video, 0, 0);
		return c.convertToBlob({ type: 'image/jpeg', quality: 0.95 });
	}
	async function shoot() {
		if (shooting || !live) return;
		shooting = true;
		const hint = quad ? scaled($state.snapshot(quad) as Quad, 1 / video.videoWidth, 1 / video.videoHeight) : undefined;
		still.took();
		try {
			const shot = await photo();
			if (!shot || gone) return;
			flash = true;
			setTimeout(() => (flash = false), 160);
			onshot(shot, hint);
		} finally {
			shooting = false;
			held = 0;
			quad = null;
		}
	}

	const hint = $derived(
		scan.state.busy ? t(lang, 'scan.working') : said ? said : !live ? t(lang, 'scan.opening') : quad ? t(lang, auto ? 'scan.hold' : 'scan.found') : t(lang, `scan.aim.${mode}`)
	);
	function pick(el: HTMLInputElement) {
		const files = [...(el.files ?? [])];
		el.value = '';
		if (files.length) onfiles(files);
	}
</script>

<section class="cam" aria-label={t(lang, 'scan.view')}>
	<div class="camtop">
		<a class="cbtn" href={resolve('/[lang]', { lang }) + '/'} aria-label={t(lang, 'scan.close')}><Ui name="x" w="bold" /></a>
		<div class="row">
			<button class="cpill" class:on={auto} type="button" aria-pressed={auto} onclick={() => (auto = !auto)}><Ui name="timer" />{t(lang, 'scan.auto')}</button>
			{#if torch !== null}
				<button class="cbtn" class:on={torch} type="button" aria-pressed={torch} aria-label={t(lang, 'scan.torch')} onclick={light}><Ui name={torch ? 'lightning' : 'lightning-slash'} /></button>
			{/if}
			{#if cameras.length > 1}
				<button class="cbtn" type="button" aria-label={t(lang, 'scan.flip')} onclick={() => start(cameras[(cameras.indexOf(current) + 1) % cameras.length])}><Ui name="camera-rotate" /></button>
			{/if}
		</div>
	</div>
	<div class="view" class:flash>
		<!-- svelte-ignore a11y_media_has_caption -->
		<video bind:this={video} playsinline muted data-testid="scan-video" data-live={live}></video>
		{#if problem}
			<div class="nocam" role="alert">
				<Ui name="camera" w="duotone" />
				<strong>{t(lang, problem === 'denied' ? 'scan.denied' : 'scan.nocam')}</strong>
				<p>{t(lang, problem === 'denied' ? 'scan.deniedHint' : 'scan.nocamHint')}</p>
				<div class="row"><button class="btn" type="button" onclick={() => gallery.click()}><Ui name="images" />{t(lang, 'scan.gallery')}</button><button class="btn ghost" type="button" onclick={() => start()}>{t(lang, 'scan.retry')}</button></div>
			</div>
		{:else}
			<svg viewBox="0 0 {size.w} {size.h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
				{#if quad}
					<polygon points={quad.map((p) => `${p.x},${p.y}`).join(' ')} class:near={held > 0.3} data-testid="scan-edges" />
				{/if}
			</svg>
			<div class="camhint" role="status">{#if quad || said}<Ui name="check-circle" w="fill" />{/if}<span>{hint}</span></div>
		{/if}
	</div>
	{#if !retake}
		<div class="modes" role="radiogroup" aria-label={t(lang, 'scan.kind')}>
			{#each MODES as m (m.id)}
				<button class="cpill" class:on={mode === m.id} type="button" role="radio" aria-checked={mode === m.id} onclick={() => (mode = m.id)}><Ui name={m.icon} />{t(lang, `scan.m.${m.id}`)}</button>
			{/each}
		</div>
		{#if mode === 'book'}
			<div class="camrow"><span>{t(lang, 'scan.bookOrder')}</span><button class="cpill" type="button" onclick={() => (rightFirst = !rightFirst)}><Ui name="arrows-left-right" />{t(lang, rightFirst ? 'scan.rightFirst' : 'scan.leftFirst')}</button></div>
		{/if}
	{/if}
	<div class="cambot">
		<button class="ctool" type="button" onclick={() => gallery.click()}><Ui name="images" /><span>{t(lang, 'scan.fromGallery')}</span></button>
		<button class="shutter" type="button" aria-label={t(lang, 'scan.shoot')} disabled={!live || busy} onclick={shoot} style="--turn:{held}turn" class:busy></button>
		{#if count}
			<button class="pcount" type="button" onclick={onreview} aria-label={t(lang, 'scan.toReview', { pages: pageCount(lang, count) })} data-testid="scan-count">
				{#if thumb}<img src={thumb} alt="" />{/if}<b class="num">{count}</b>
			</button>
		{:else}<span class="pcount" aria-hidden="true"></span>{/if}
	</div>
	<input bind:this={gallery} class="visually-hidden" type="file" accept="image/*,.heic,.heif" multiple={!retake} tabindex="-1" aria-hidden="true" onchange={(e) => pick(e.currentTarget)} data-testid="scan-input" />
</section>

<style>
	.view {
		background: #000;
	}
	.view::after {
		content: '';
		position: absolute;
		inset: 0;
		background: #fff;
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.16s;
	}
	.view.flash::after {
		opacity: 0.8;
		transition: none;
	}
	video {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	polygon {
		fill: color-mix(in srgb, var(--cam-accent) 22%, transparent);
		stroke: var(--cam-accent);
		stroke-width: 3px;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}
	polygon.near {
		stroke-width: 6px;
	}
	.nocam {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 10px;
		padding: 20px;
		text-align: center;
	}
	.nocam > :global(.ui) {
		width: 56px;
		height: 56px;
		color: var(--cam-accent);
	}
	.nocam p {
		color: var(--cam-muted);
		max-width: 44ch;
	}
	.nocam .row {
		flex-wrap: wrap;
		justify-content: center;
	}
	.shutter[disabled] {
		opacity: 0.5;
	}
	.shutter::after {
		transform: rotate(calc(20deg + var(--turn, 0turn)));
	}
	.shutter.busy::after {
		animation: spin 0.9s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(380deg);
		}
	}
	.pcount img {
		width: 44px;
		max-height: 60px;
		object-fit: cover;
		border-radius: 4px;
	}
	.camrow {
		padding-bottom: 8px;
	}
</style>
