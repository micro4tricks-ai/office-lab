<script lang="ts">
	import { onDestroy } from 'svelte';
	import Ui from '../components/Ui.svelte';
	import { t } from '../i18n';
	import type { Lang } from '../registry/types';
	import { say } from '../toast.svelte';
	import type { Filter } from './enhance';
	import { clampPoint, fullFrame, isConvex, type Point, type Quad } from './geometry';
	import type { Scan } from './scan.svelte';

	/** One page: its four corners on the photo (with a magnifier), turning, straightening and its look. */
	let { lang, scan, id, n, onretake, ondone }: { lang: Lang; scan: Scan; id: string; n: number; onretake: () => void; ondone: () => void } = $props();

	const p = $derived(scan.state.pages.find((x) => x.id === id));
	let view = $state<'crop' | 'look'>('crop');
	let photoUrl = $state('');
	let imageUrl = $state('');
	let quad = $state<Quad>([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]);
	let held = $state<number | null>(null);
	let all = $state(false);
	let doing = $state('');
	let svg = $state<SVGSVGElement>();
	const busy = $derived(scan.state.busy > 0);

	const FILTERS: { id: Filter; css: string }[] = [
		{ id: 'original', css: '--fc:#e9e1cf;--fl:#8d877b;--fs:linear-gradient(120deg,transparent 40%,rgba(0,0,0,.22))' },
		{ id: 'color', css: '--fc:#fbfaf6;--fl:#6a665e' },
		{ id: 'gray', css: '--fc:#e6e6e6;--fl:#777' },
		{ id: 'bw', css: '--fc:#fff;--fl:#111' },
		{ id: 'shadow', css: '--fc:#f6f3ea;--fl:#857f73' },
		{ id: 'board', css: '--fc:#fff;--fl:#2463c9' }
	];
	const CORNERS = ['tl', 'tr', 'br', 'bl'] as const;

	const swap = (old: string, b?: Blob) => {
		if (old) URL.revokeObjectURL(old);
		return b ? URL.createObjectURL(b) : '';
	};
	$effect(() => {
		if (!p?.photo) return;
		quad = $state.snapshot(p.quad) as Quad;
		scan.photo(p).then((b) => (photoUrl = swap(photoUrl, b)));
	});
	/** The finished page, read again each time it was made again (its small picture changes then). */
	$effect(() => {
		if (!p || !scan.state.thumbs[id]) return;
		scan.image(p).then((b) => (imageUrl = swap(imageUrl, b)));
	});
	onDestroy(() => (swap(photoUrl), swap(imageUrl)));

	const toPhoto = (e: PointerEvent): Point => {
		const m = svg!.getScreenCTM()!.inverse();
		const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
		return clampPoint({ x: q.x, y: q.y }, p!.photoW, p!.photoH);
	};
	/** Where inside the dot the finger landed, so the corner does not jump under it. */
	let grip = { x: 0, y: 0 };
	function down(e: PointerEvent, i: number) {
		e.preventDefault();
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
		const at = toPhoto(e);
		grip = { x: quad[i].x - at.x, y: quad[i].y - at.y };
		held = i;
	}
	function place(i: number, to: Point) {
		const next = quad.map((q, k) => (k === i ? clampPoint(to, p!.photoW, p!.photoH) : q)) as Quad;
		if (isConvex(next)) quad = next; // crossed corners cannot be a page
	}
	const drag = (e: PointerEvent) => {
		if (held === null) return;
		const at = toPhoto(e);
		place(held, { x: at.x + grip.x, y: at.y + grip.y });
	};
	const save = (q: Quad) => run(() => scan.change(id, { quad: $state.snapshot(q) as Quad }));
	function up() {
		if (held === null) return;
		held = null;
		save(quad);
	}
	let typing: ReturnType<typeof setTimeout> | undefined;
	function key(e: KeyboardEvent, i: number) {
		const step = (e.shiftKey ? 0.02 : 0.004) * Math.max(p!.photoW, p!.photoH);
		const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
		if (!by) return;
		e.preventDefault();
		place(i, { x: quad[i].x + by[0], y: quad[i].y + by[1] });
		clearTimeout(typing);
		typing = setTimeout(() => save(quad), 500);
	}

	async function run(fn: () => Promise<unknown>) {
		try {
			await fn();
		} catch (e) {
			console.error('[office-lab] scan:', e);
			say(t(lang, 'scan.failed'));
		}
	}
	const turn = () => run(() => scan.change(id, { turns: (p!.turns + 1) % 4 }));
	const whole = () => {
		view = 'crop';
		save((quad = fullFrame(p!.photoW, p!.photoH)));
	};
	async function straighten() {
		view = 'look';
		await run(() => scan.change(id, {}, true));
		if (p && Math.abs(p.tilt) < 0.1) say(t(lang, 'scan.straight'));
	}
	let tilting: ReturnType<typeof setTimeout> | undefined;
	function tilt(v: number) {
		view = 'look';
		clearTimeout(tilting);
		tilting = setTimeout(() => run(() => scan.change(id, { tilt: v })), 250);
	}
	async function look(filter: Filter) {
		view = 'look';
		if (!all) return run(() => scan.change(id, { filter }));
		const total = scan.state.pages.length;
		await run(() => scan.lookForAll(filter, (done) => (doing = t(lang, 'tool.ofFiles', { n: done, total }))));
		doing = '';
	}

	/** Screen pixels → photo pixels, so dots keep their size on any picture. */
	let box = $state({ w: 1, h: 1 });
	const unit = $derived(p ? Math.max(p.photoW / box.w, p.photoH / box.h) : 1);
	const LOUPE = 2.4;
</script>

{#if p}
	<section class="cam" aria-label={t(lang, 'scan.edit')}>
		<div class="camtop">
			<button class="cbtn" type="button" aria-label={t(lang, 'nav.back')} onclick={ondone}><Ui name={lang === 'ar' ? 'arrow-right' : 'arrow-left'} /></button>
			<div class="row" role="group" aria-label={t(lang, 'scan.show')}>
				<button class="cpill" class:on={view === 'crop'} type="button" aria-pressed={view === 'crop'} onclick={() => (view = 'crop')}><Ui name="crop" />{t(lang, 'scan.edges')}</button>
				<button class="cpill" class:on={view === 'look'} type="button" aria-pressed={view === 'look'} onclick={() => (view = 'look')}><Ui name="file-text" />{t(lang, 'scan.page')}</button>
			</div>
			<div class="row">
				<button class="cbtn" type="button" aria-label={t(lang, 'scan.turn')} disabled={busy} onclick={() => ((view = 'look'), turn())}><Ui name="arrow-clockwise" /></button>
				<button class="cbtn" type="button" aria-label={t(lang, 'scan.whole')} disabled={busy} onclick={whole}><Ui name="arrows-out" /></button>
			</div>
		</div>
		<div class="view" bind:clientWidth={box.w} bind:clientHeight={box.h}>
			{#if view === 'crop'}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<svg class="crop" bind:this={svg} viewBox="0 0 {p.photoW} {p.photoH}" preserveAspectRatio="xMidYMid meet" onpointermove={drag} onpointerup={up} onpointercancel={up}>
					{#if photoUrl}<image href={photoUrl} width={p.photoW} height={p.photoH} />{/if}
					<path class="out" fill-rule="evenodd" d="M0 0H{p.photoW}V{p.photoH}H0Z M{quad.map((q) => `${q.x} ${q.y}`).join('L')}Z" />
					<polygon class="edge" points={quad.map((q) => `${q.x},${q.y}`).join(' ')} />
					{#if p.half}<line class="edge fold" x1={(quad[0].x + quad[1].x) / 2} y1={(quad[0].y + quad[1].y) / 2} x2={(quad[3].x + quad[2].x) / 2} y2={(quad[3].y + quad[2].y) / 2} />{/if}
					{#each quad as q, i (i)}
						<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
						<g class="dot" class:act={held === i} role="button" tabindex="0" aria-label={t(lang, `scan.c.${CORNERS[i]}`)} data-testid="corner-{CORNERS[i]}" onpointerdown={(e) => down(e, i)} onkeydown={(e) => key(e, i)}>
							<circle class="reach" cx={q.x} cy={q.y} r={28 * unit} /><circle cx={q.x} cy={q.y} r={(held === i ? 13 : 10) * unit} />
						</g>
					{/each}
				</svg>
				{#if held !== null}
					{@const q = quad[held]}
					{@const r = (56 / LOUPE) * unit}
					<div class="loupe" class:far={held === 0 || held === 3} aria-hidden="true">
						<svg viewBox="{q.x - r} {q.y - r} {2 * r} {2 * r}"><image href={photoUrl} width={p.photoW} height={p.photoH} /><polygon class="edge" points={quad.map((c) => `${c.x},${c.y}`).join(' ')} /></svg>
					</div>
				{/if}
				<div class="camhint low" class:hide={held !== null}><Ui name={p.sure ? 'hand-grabbing' : 'warning'} w="fill" /><span>{t(lang, p.sure ? 'scan.dragHint' : 'scan.unsure')}</span></div>
			{:else if imageUrl}
				<img class="made" src={imageUrl} alt={t(lang, 'org.page', { n })} data-testid="scan-made" />
			{/if}
			{#if busy}<div class="camhint" role="status"><span>{t(lang, 'scan.working')} {doing}</span></div>{/if}
		</div>
		<div class="camrow">
			<button class="cpill" type="button" onclick={straighten} disabled={busy}><Ui name="text-align-justify" />{t(lang, 'scan.straighten')}</button>
			<label class="tilt"><span class="visually-hidden">{t(lang, 'scan.tilt')}</span><input type="range" min="-10" max="10" step="0.2" value={p.tilt} oninput={(e) => tilt(+e.currentTarget.value)} /><span class="num" dir="ltr">{p.tilt.toFixed(1)}°</span></label>
			<button class="cpill" class:on={all} role="switch" aria-checked={all} type="button" onclick={() => (all = !all)}><Ui name="stack" />{t(lang, 'scan.all')}</button>
		</div>
		<div class="filters" role="radiogroup" aria-label={t(lang, 'scan.look')}>
			{#each FILTERS as f (f.id)}
				{#if f.id !== 'board' || p.mode === 'board'}
					<button class="flt" class:on={p.filter === f.id} role="radio" aria-checked={p.filter === f.id} type="button" disabled={busy} onclick={() => look(f.id)}><i style={f.css}></i><span>{t(lang, `scan.f.${f.id}`)}</span></button>
				{/if}
			{/each}
		</div>
		<div class="cambot">
			<button class="btn ghost" type="button" onclick={onretake}><Ui name="camera" />{t(lang, 'scan.retake')}</button>
			<button class="btn" type="button" onclick={ondone}><Ui name="check" w="bold" />{t(lang, 'scan.done')}</button>
		</div>
	</section>
{/if}

<style>
	.view {
		background: var(--cam-2);
		touch-action: none;
	}
	.crop {
		padding: 14px;
		box-sizing: border-box;
	}
	.out {
		fill: rgba(8, 14, 18, 0.5);
		pointer-events: none;
	}
	.edge {
		fill: none;
		stroke: var(--cam-accent);
		stroke-width: 3px;
		vector-effect: non-scaling-stroke;
		pointer-events: none;
	}
	.fold {
		stroke-dasharray: 8 6;
	}
	.dot {
		cursor: grab;
		outline: none;
	}
	.dot circle {
		fill: #fff;
		stroke: var(--cam-accent);
		stroke-width: 4px;
		vector-effect: non-scaling-stroke;
	}
	.dot .reach {
		fill: transparent;
		stroke: none;
	}
	.dot.act circle:not(.reach),
	.dot:focus-visible circle:not(.reach) {
		fill: var(--cam-accent);
		stroke: #fff;
	}
	.loupe {
		top: 12px;
		left: 12px;
		direction: ltr;
	}
	.loupe.far {
		left: auto;
		right: 12px;
	}
	.camhint.low {
		inset-block: auto 10px;
		pointer-events: none;
	}
	.hide {
		visibility: hidden;
	}
	.made {
		position: absolute;
		inset: 14px;
		width: calc(100% - 28px);
		height: calc(100% - 28px);
		object-fit: contain;
	}
	.tilt {
		flex: 1 1 120px;
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: var(--touch);
	}
	.tilt input {
		flex: 1;
		min-width: 60px;
		accent-color: var(--cam-accent);
	}
	.tilt .num {
		width: 3.2em;
	}
	.cbtn[disabled],
	.cpill[disabled],
	.flt[disabled] {
		opacity: 0.55;
	}
</style>
