<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import Ui from '../components/Ui.svelte';
	import { pageCount, t } from '../i18n';
	import type { Lang } from '../registry/types';
	import { note } from './facts';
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
		onopen,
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
		/** Resolves to the page that was made, so it can be shown here at once. */
		onshot: (photo: Blob | ImageBitmap, hint?: Quad) => Promise<string | undefined>;
		onopen: (id: string) => void;
		onfiles: (files: File[]) => void;
		onreview: () => void;
	} = $props();

	/** The live picture is searched at this width: enough to find a page, quick on a phone. */
	const SEEN = 320;
	/** The longest side asked of the camera; the scanner keeps no more than that. */
	const PHOTO_MAX = 3264;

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
	/** This phone cannot show the large picture smoothly: a smaller one, and a real photo at the moment of taking. */
	let smaller = false;
	let flash = $state(false);
	let shooting = $state(false);
	/** The frame that was taken stays on the screen until its page is ready; then the page itself shows for a moment. */
	let frozen = $state(false);
	let freeze = $state<HTMLCanvasElement>();
	let shown = $state('');
	let hideShown: ReturnType<typeof setTimeout> | undefined;
	const still = steady();
	const busy = $derived(shooting || scan.state.busy > 0);

	async function start(device = '') {
		stop();
		problem = '';
		try {
			// A large live picture is worth more than a separate photo: what is seen is what is taken, at once.
			const [w, h] = smaller ? [1920, 1440] : [3264, 2448];
			stream = await navigator.mediaDevices.getUserMedia({
				audio: false,
				video: { ...(device ? { deviceId: { exact: device } } : { facingMode: { ideal: 'environment' } }), width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 } }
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
		const can = (track.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] };
		if (can.focusMode?.includes('continuous')) track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => {});
		torch = can.torch ? false : null;
		cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d) => d.deviceId);
		video.srcObject = stream;
		await video.play().catch(() => {});
		live = true;
		if ((await slow()) && !smaller) {
			smaller = true;
			if (live && !gone) await start(current);
		}
	}
	/** Fewer than 14 pictures a second over the first second and a half. */
	const slow = () =>
		new Promise<boolean>((done) => {
			if (!video.requestVideoFrameCallback) return done(false);
			let n = 0;
			const count = () => (n++, live && video?.requestVideoFrameCallback(count));
			video.requestVideoFrameCallback(() => {
				n = 0;
				video.requestVideoFrameCallback(count);
				setTimeout(() => {
					if (live) note({ live: `${video.videoWidth}×${video.videoHeight}`, fps: n / 1.5 });
					done(live && !document.hidden && n < 21);
				}, 1500);
			});
		});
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

	const eye = new OffscreenCanvas(1, 1);
	const rest = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
	let looks = 0;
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
				// Drawn small by the graphics chip; asking the browser for a small copy reads the whole large frame first.
				eye.width = fw;
				eye.height = fh;
				eye.getContext('2d')!.drawImage(video, 0, 0, fw, fh);
				const frame = eye.transferToImageBitmap();
				const asked = performance.now();
				const seen = await scan.lab().find(frame);
				if (++looks % 20 === 5) note({ seek: performance.now() - asked });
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
			await rest(Math.max(20, 90 - (performance.now() - began)));
		}
	}

	/**
	 * The frame on the screen when it is large enough to read small print (2 400 pixels); otherwise the
	 * camera's own photo, which takes a moment and may be framed differently.
	 */
	async function photo(): Promise<{ shot: Blob | ImageBitmap; same: boolean } | null> {
		const { videoWidth: w, videoHeight: h } = video;
		type Range = { min: number; max: number };
		type Still = { takePhoto(o?: object): Promise<Blob>; getPhotoCapabilities(): Promise<{ imageWidth?: Range; imageHeight?: Range }> };
		const Capture = (globalThis as unknown as { ImageCapture?: new (t: MediaStreamTrack) => Still }).ImageCapture;
		if (Capture && Math.max(w, h) < 2400)
			try {
				const cam = new Capture(stream!.getVideoTracks()[0]);
				const can = await Promise.race([cam.getPhotoCapabilities(), rest(800)]);
				const [cw, ch] = [can?.imageWidth?.max ?? 0, can?.imageHeight?.max ?? 0];
				// Only where the photo is worth the wait; and never 50 or 108 megapixels.
				if (Math.max(cw, ch) > 1.3 * Math.max(w, h)) {
					const k = Math.min(1, PHOTO_MAX / Math.max(cw, ch));
					const shot = await Promise.race([cam.takePhoto({ imageWidth: Math.round(cw * k), imageHeight: Math.round(ch * k) }), rest(4000)]);
					if (shot && shot.size > 1000) return { shot, same: false };
				}
			} catch {
				/* some cameras refuse: take the frame */
			}
		if (gone || !video) return null; // the camera was closed while it was taking the picture
		return { shot: await createImageBitmap(video), same: true };
	}
	async function shoot() {
		if (shooting || !live) return;
		shooting = true;
		clearTimeout(hideShown);
		shown = '';
		const hint = quad ? scaled($state.snapshot(quad) as Quad, 1 / video.videoWidth, 1 / video.videoHeight) : undefined;
		still.took();
		// What was seen stays on the screen from this moment.
		const k = Math.min(1, 1000 / Math.max(video.videoWidth, video.videoHeight));
		if (freeze) {
			freeze.width = video.videoWidth * k;
			freeze.height = video.videoHeight * k;
			freeze.getContext('2d')!.drawImage(video, 0, 0, freeze.width, freeze.height);
		}
		frozen = true;
		flash = true;
		setTimeout(() => (flash = false), 120);
		try {
			const taken = await photo();
			if (!taken || gone) return;
			// Edges from the live picture fit only the same picture, not a photo framed differently.
			const id = await onshot(taken.shot, taken.same ? hint : undefined);
			if (id && !gone) {
				shown = id;
				hideShown = setTimeout(() => (shown = ''), 1600);
			}
		} finally {
			shooting = false;
			frozen = false;
			held = 0;
			quad = null;
		}
	}

	/** The outline glides to where the page is now instead of jumping a few times a second. */
	let outline = $state<Quad | null>(null);
	$effect(() => {
		const to = quad;
		if (!to) return void (outline = null);
		let frame = 0;
		const glide = () => {
			const from = untrack(() => outline);
			if (!from) return void (outline = to);
			const next = from.map((p, i) => ({ x: p.x + (to[i].x - p.x) * 0.35, y: p.y + (to[i].y - p.y) * 0.35 })) as Quad;
			const far = Math.max(...next.map((p, i) => Math.abs(p.x - to[i].x) + Math.abs(p.y - to[i].y)));
			outline = far < 1 ? to : next;
			if (far >= 1) frame = requestAnimationFrame(glide);
		};
		// A page somewhere else entirely is another page: no gliding across.
		const from = untrack(() => outline);
		if (from && Math.max(...from.map((p, i) => Math.hypot(p.x - to[i].x, p.y - to[i].y))) > 0.2 * Math.max(size.w, size.h)) outline = to;
		else glide();
		return () => cancelAnimationFrame(frame);
	});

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
				{#if outline}
					<polygon points={outline.map((p) => `${p.x},${p.y}`).join(' ')} class:near={held > 0.3} data-testid="scan-edges" />
				{/if}
			</svg>
			<canvas class="frozen" class:on={frozen} bind:this={freeze} aria-hidden="true"></canvas>
			{#if frozen}<div class="work-on" aria-hidden="true"><i></i></div>{/if}
			{#if shown && scan.state.thumbs[shown]}
				<button class="got" type="button" onclick={() => onopen(shown)} aria-label={t(lang, 'scan.openTaken')} data-testid="scan-taken"><img src={scan.state.thumbs[shown]} alt="" /></button>
			{/if}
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
	.frozen {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
		background: #000;
		visibility: hidden;
	}
	.frozen.on {
		visibility: visible;
	}
	.work-on {
		position: absolute;
		inset: 0;
		overflow: hidden;
	}
	.work-on i {
		position: absolute;
		inset-inline: 0;
		height: 3px;
		background: var(--cam-accent);
		box-shadow: 0 0 24px 10px color-mix(in srgb, var(--cam-accent) 45%, transparent);
		animation: sweep 1.1s ease-in-out infinite alternate;
	}
	@keyframes sweep {
		from {
			top: 6%;
		}
		to {
			top: 94%;
		}
	}
	.got {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 56px 24px 20px;
		background: rgba(8, 14, 18, 0.82);
		animation: arrive 0.18s ease-out;
	}
	.got img {
		min-height: 0;
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
		border-radius: 4px;
		background: #fff;
	}
	@keyframes arrive {
		from {
			opacity: 0;
			transform: scale(0.96);
		}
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
