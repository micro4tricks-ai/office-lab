<script lang="ts">
	import { onDestroy } from 'svelte';
	import Ui from '../components/Ui.svelte';
	import { formatSize, pageCount, t } from '../i18n';
	import type { Lang } from '../registry/types';
	import { say } from '../toast.svelte';
	import type { Filter } from './enhance';
	import { units, type Scan } from './scan.svelte';
	import type { ScanPage } from './store';

	/**
	 * All pages: their order (drag them), one page's buttons, the look of them all, and what the file
	 * will be. The pages come first. On a phone one page is shown large, the others in a strip under it.
	 */
	let {
		lang,
		scan,
		current = $bindable(),
		ocr = $bindable(),
		mb,
		onopen,
		onretake,
		onadd,
		onexport,
		ontext,
		onclear
	}: {
		lang: Lang;
		scan: Scan;
		current: string;
		ocr: boolean;
		/** Expected size at medium quality. */
		mb?: number;
		onopen: (id: string) => void;
		onretake: (id: string) => void;
		onadd: () => void;
		onexport: () => void;
		ontext: () => void;
		onclear: () => void;
	} = $props();

	const pages = $derived(scan.state.pages);
	const busy = $derived(scan.state.busy > 0);
	const out = $derived(units(pages));
	const name = (i: number) => t(lang, 'org.page', { n: i + 1 });
	let grid: HTMLElement;
	let live = $state('');
	let asking = $state('');

	// ---- dragging: at once with a mouse, after a short press with a finger (so the list still scrolls)
	let drag = $state<{ id: string; x: number; y: number } | null>(null);
	let from = { x: 0, y: 0 };
	let dropped = false;
	function down(e: PointerEvent, id: string) {
		if (e.button || (e.target as Element).closest('.pga, .dots')) return;
		from = { x: e.clientX, y: e.clientY };
		dropped = false;
		const pick = () => (drag = { id, x: 0, y: 0 });
		const press = e.pointerType === 'mouse' ? undefined : setTimeout(pick, 260);
		const onmove = (m: PointerEvent) => {
			if (!drag) {
				if (Math.hypot(m.clientX - from.x, m.clientY - from.y) < 8) return;
				if (m.pointerType !== 'mouse') return stop(); // the finger is scrolling
				pick();
			}
			drag = { id, x: m.clientX - from.x, y: m.clientY - from.y };
			over(m.clientX, m.clientY);
		};
		const hold = (m: TouchEvent) => drag && m.preventDefault();
		const stop = () => {
			clearTimeout(press);
			window.removeEventListener('pointermove', onmove);
			window.removeEventListener('pointerup', stop);
			window.removeEventListener('pointercancel', stop);
			window.removeEventListener('touchmove', hold);
			if (!drag) return;
			dropped = true;
			drag = null;
			scan.keepOrder();
			const i = pages.findIndex((p) => p.id === id);
			live = t(lang, 'org.moved', { page: name(i), pos: i + 1 });
		};
		window.addEventListener('pointermove', onmove);
		window.addEventListener('pointerup', stop);
		window.addEventListener('pointercancel', stop);
		window.addEventListener('touchmove', hold, { passive: false });
	}
	/** The held page takes the place of the page under the pointer, and stays under the pointer. */
	function over(x: number, y: number) {
		const cards = [...grid.querySelectorAll<HTMLElement>('[data-page]')];
		const i = pages.findIndex((p) => p.id === drag!.id);
		const g = grid.getBoundingClientRect();
		// offset* ignore the transform, so the grid's real places are compared.
		const px = x - g.left + grid.scrollLeft;
		const py = y - g.top + grid.scrollTop;
		const to = cards.findIndex(
			(c, k) => k !== i && px > c.offsetLeft + 12 && px < c.offsetLeft + c.offsetWidth - 12 && py > c.offsetTop + 12 && py < c.offsetTop + c.offsetHeight - 12
		);
		if (to < 0) return;
		const [a, b] = [cards[i], cards[to]];
		from = { x: from.x + b.offsetLeft - a.offsetLeft, y: from.y + b.offsetTop - a.offsetTop };
		scan.move(i, to);
		drag = { id: drag!.id, x: x - from.x, y: y - from.y };
	}
	function shift(i: number, by: number) {
		scan.move(i, i + by);
		scan.keepOrder();
		live = t(lang, 'org.moved', { page: name(i), pos: i + by + 1 });
	}
	// ---- a phone: one page large, the others in a strip
	let phone = $state(false);
	$effect(() => {
		const narrow = matchMedia('(max-width: 599.98px)');
		const set = () => (phone = narrow.matches);
		set();
		narrow.addEventListener('change', set);
		return () => narrow.removeEventListener('change', set);
	});
	/** The page shown large on a phone, and the one the looks are previewed on. */
	const shown = $derived(pages.find((p) => p.id === current) ?? pages[0]);
	const shownAt = $derived(shown ? pages.findIndex((p) => p.id === shown.id) : -1);
	let bigUrl = $state('');
	$effect(() => {
		if (!phone || !shown) return;
		void scan.state.thumbs[shown.id]; // made again: show the new picture
		let gone = false;
		scan.image(shown).then((b) => {
			if (gone || !b) return;
			const old = bigUrl;
			bigUrl = URL.createObjectURL(b);
			if (old) URL.revokeObjectURL(old);
		});
		return () => (gone = true);
	});
	onDestroy(() => bigUrl && URL.revokeObjectURL(bigUrl));

	/** A tap opens the page for editing; on a phone the first tap shows it large. */
	function tap(id: string) {
		const was = dropped;
		dropped = false;
		if (was) return;
		if (phone && shown && id !== shown.id) current = id;
		else onopen(id);
	}

	// ---- the look of all pages, each choice shown on the real page
	const hasBoard = $derived(pages.some((p) => p.mode === 'board'));
	const looks = $derived<Filter[]>(['original', 'color', 'gray', 'bw', 'shadow', ...(hasBoard ? (['board'] as const) : [])]);
	/** The look every page has, if they all have the same. */
	const shared = $derived(pages.length && pages.every((p) => p.filter === pages[0].filter) ? pages[0].filter : null);
	let previews = $state<Partial<Record<Filter, string>>>({});
	const sampled = $derived(phone ? shown : pages[0]);
	const sample = $derived(sampled ? `${sampled.id}|${sampled.turns}|${sampled.tilt}|${JSON.stringify(sampled.quad)}|${hasBoard}` : '');
	$effect(() => {
		if (!sample) return;
		const id = sample.split('|')[0];
		const list: Filter[] = ['original', 'color', 'gray', 'bw', 'shadow', ...(sample.endsWith('true') ? (['board'] as const) : [])];
		const made: string[] = [];
		let gone = false;
		previews = {};
		(async () => {
			await new Promise((r) => setTimeout(r, 400)); // let the page settle first (and read nothing the effect would follow)
			for (const f of list) {
				// Never in the way of the person's own work: wait while a page is being made.
				while (scan.state.busy && !gone) await new Promise((r) => setTimeout(r, 250));
				if (gone) return;
				const b = await scan.lookSample(id, f).catch(() => undefined);
				if (gone || !b) return;
				const url = URL.createObjectURL(b);
				made.push(url);
				previews[f] = url;
			}
		})();
		return () => {
			gone = true;
			made.forEach((u) => URL.revokeObjectURL(u));
		};
	});
	async function lookAll(f: Filter) {
		const total = pages.length;
		await scan.lookForAll(f, (done) => (live = t(lang, 'tool.ofFiles', { n: done, total }))).catch(() => say(t(lang, 'scan.failed')));
	}
	async function turn(id: string, turns: number) {
		await scan.change(id, { turns: (turns + 1) % 4 }).catch(() => say(t(lang, 'scan.failed')));
	}
	async function remove() {
		const id = asking;
		asking = '';
		await scan.remove(id);
		if (!scan.state.pages.length) onadd();
	}
	let dialog = $state<HTMLElement>();
	$effect(() => dialog?.focus());
</script>

{#snippet acts(p: ScanPage, i: number)}
	<button class="iconbtn sm" type="button" aria-label={t(lang, 'scan.edit')} title={t(lang, 'scan.edit')} onclick={() => onopen(p.id)}><Ui name="crop" /></button>
	<button class="iconbtn sm" type="button" aria-label={t(lang, 'scan.retake')} title={t(lang, 'scan.retake')} onclick={() => onretake(p.id)}><Ui name="camera" /></button>
	<button class="iconbtn sm" type="button" aria-label={t(lang, 'scan.turn')} title={t(lang, 'scan.turn')} disabled={busy} onclick={() => turn(p.id, p.turns)}><Ui name="arrow-clockwise" /></button>
	<button class="iconbtn sm" type="button" aria-label={t(lang, 'org.delete', { page: name(i) })} title={t(lang, 'scan.delete')} onclick={() => (asking = p.id)}><Ui name="trash" /></button>
	<!-- Beside the large page the plain arrows turn the pages, so moving a page has its own sign. -->
	<button class="iconbtn sm" type="button" aria-label={t(lang, 'org.earlier', { page: name(i) })} disabled={i === 0} onclick={() => shift(i, -1)}><Ui name={phone ? (lang === 'ar' ? 'arrow-line-right' : 'arrow-line-left') : lang === 'ar' ? 'caret-right' : 'caret-left'} /></button>
	<button class="iconbtn sm" type="button" aria-label={t(lang, 'org.later', { page: name(i) })} disabled={i === pages.length - 1} onclick={() => shift(i, 1)}><Ui name={phone ? (lang === 'ar' ? 'arrow-line-left' : 'arrow-line-right') : lang === 'ar' ? 'caret-left' : 'caret-right'} /></button>
{/snippet}

<svelte:window onkeydown={(e) => e.key === 'Escape' && (asking = '')} />
<p class="visually-hidden" aria-live="polite">{live}</p>
<div class="work">
	<section class="stage card">
		{#if phone && shown}
			<div class="big">
				<div class="bigrow">
					<button class="iconbtn" type="button" disabled={shownAt <= 0} aria-label={t(lang, 'scan.before')} onclick={() => (current = pages[shownAt - 1].id)}><Ui name={lang === 'ar' ? 'caret-right' : 'caret-left'} w="bold" /></button>
					<button class="bigpage" type="button" aria-label={t(lang, 'scan.openTaken')} onclick={() => onopen(shown.id)} data-testid="scan-big">
						{#if bigUrl || scan.state.thumbs[shown.id]}<img src={bigUrl || scan.state.thumbs[shown.id]} alt="" draggable="false" />{:else}<span class="wait"></span>{/if}
					</button>
					<button class="iconbtn" type="button" disabled={shownAt >= pages.length - 1} aria-label={t(lang, 'scan.after')} onclick={() => (current = pages[shownAt + 1].id)}><Ui name={lang === 'ar' ? 'caret-left' : 'caret-right'} w="bold" /></button>
				</div>
				<span class="which num">{shownAt + 1} / {pages.length}</span>
				<div class="pga bigacts">{@render acts(shown, shownAt)}</div>
			</div>
		{/if}
		<div class="pgrid" class:film={phone} bind:this={grid}>
			{#each pages as p, i (p.id)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					class="pg"
					class:on={phone ? shown?.id === p.id : current === p.id}
					class:held={drag?.id === p.id}
					style={drag?.id === p.id ? `transform:translate(${drag.x}px,${drag.y}px) rotate(-1.5deg)` : ''}
					data-page={p.id}
					data-testid="scan-page"
					onpointerdown={(e) => down(e, p.id)}
				>
					<button class="pagebtn" type="button" aria-label={name(i)} onclick={() => tap(p.id)}>
						<span class="scanned">
							{#if scan.state.thumbs[p.id]}<img src={scan.state.thumbs[p.id]} alt="" draggable="false" />{:else}<span class="wait"></span>{/if}
						</span>
						{#if p.card}<small class="muted">{t(lang, pages.find((x) => x.card === p.card)?.id === p.id ? 'scan.front' : 'scan.back')}</small>{/if}
						{#if !p.sure}<small class="look"><Ui name="warning" w="fill" />{t(lang, 'scan.lookAt')}</small>{/if}
					</button>
					<!-- The name and the dots sit under the page, so nothing covers the document. -->
					<div class="pgfoot">
						<span class="pn">{name(i)}</span>
						<button class="iconbtn sm dots" type="button" aria-expanded={current === p.id} aria-label={t(lang, 'scan.more', { page: name(i) })} onclick={() => (current = current === p.id ? '' : p.id)}><Ui name="dots-three-vertical" w="bold" /></button>
					</div>
					{#if current === p.id && !phone}<div class="pga">{@render acts(p, i)}</div>{/if}
				</div>
			{/each}
			<button class="pg add" type="button" onclick={onadd}><Ui name="camera" /><span>{t(lang, 'scan.addPage')}</span></button>
		</div>
		<p class="hint1">{t(lang, phone ? 'scan.checkPhone' : 'scan.checkHint')}</p>
		{#if pages.length}
			<div class="looks">
				<span class="lbl" id="lookall">{t(lang, 'scan.lookAll')}</span>
				<div class="lookrow" role="radiogroup" aria-labelledby="lookall">
				{#each looks as f (f)}
					<button class="lookc" class:on={shared === f} role="radio" aria-checked={shared === f} type="button" disabled={busy} onclick={() => lookAll(f)} data-look={f}>
						<span class="lookpic">{#if previews[f]}<img src={previews[f]} alt="" draggable="false" />{:else}<span class="wait s"></span>{/if}</span>
						<span>{t(lang, `scan.f.${f}`)}</span>
					</button>
				{/each}
				</div>
			</div>
		{/if}
	</section>
	<aside class="side card">
		<div class="sum two">
			<div><b class="num">{out.length}</b><span>{t(lang, 'scan.pagesOut')}</span></div>
			<div><b data-testid="scan-size">{mb ? `≈ ${formatSize(lang, mb)}` : '…'}</b><span>{t(lang, 'scan.sizeOut')}</span></div>
		</div>
		{#if pages.some((p) => p.card)}<div class="note"><Ui name="identification-card" w="fill" /><p class="ntx">{t(lang, 'scan.cardNote')}</p></div>{/if}
		<button class="sw" class:on={ocr} role="switch" aria-checked={ocr} type="button" onclick={() => (ocr = !ocr)}>
			<span class="stx"><strong>{t(lang, 'scan.ocr')}</strong><small>{t(lang, 'scan.ocrHint')}</small></span><span class="track"></span>
		</button>
		<button class="btn soft wide" type="button" onclick={ontext} disabled={busy}><Ui name="text-aa" />{t(lang, 'scan.text2')}</button>
		<button class="btn ghost wide" type="button" onclick={onclear}><Ui name="trash" />{t(lang, 'scan.clear')}</button>
		<div class="cta">
			<button class="btn big wide" type="button" onclick={onexport} disabled={busy || !pages.length}><Ui name="export" />{t(lang, 'scan.export')}</button>
			<span class="hint">{t(lang, 'scan.kept')}</span>
		</div>
	</aside>
</div>

{#if asking}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="scrim" onclick={(e) => e.target === e.currentTarget && (asking = '')}>
		<div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="sdel" tabindex="-1" bind:this={dialog}>
			<span class="grab"></span>
			<h2 class="dtitle" id="sdel">{t(lang, 'scan.deleteAsk', { n: pages.findIndex((p) => p.id === asking) + 1 })}</h2>
			<p>{pages.length > 1 ? t(lang, 'scan.deleteText', { pages: pageCount(lang, pages.length - 1) }) : t(lang, 'scan.deleteLast')}</p>
			<div class="dacts">
				<button class="btn ghost" type="button" onclick={() => (asking = '')}>{t(lang, 'scan.keep')}</button>
				<button class="btn danger" type="button" onclick={remove}><Ui name="trash" />{t(lang, 'scan.delete')}</button>
			</div>
		</div>
	</div>
{/if}

<style>
	.pgrid {
		position: relative;
	}
	.pg {
		cursor: grab;
		user-select: none;
		-webkit-touch-callout: none;
	}
	.pg.held {
		z-index: 5;
		cursor: grabbing;
		box-shadow: var(--sh-float);
	}
	.pagebtn {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		width: 100%;
		cursor: inherit;
	}
	.pgfoot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 4px;
		width: 100%;
		padding-inline-start: 6px;
	}
	.hint1 {
		flex: none;
		margin: 0;
		padding: 0 18px 8px;
		color: var(--muted);
		font-size: var(--fs-sm);
	}
	/* The look of all pages, each choice drawn on the real page. */
	.looks {
		flex: none;
		display: flex;
		align-items: center;
		gap: 6px 12px;
		padding: 10px 14px 12px;
		box-shadow: inset 0 1px 0 var(--line);
		min-width: 0;
	}
	.lookrow {
		display: flex;
		gap: 6px;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;
	}
	@media (max-width: 599.98px) {
		.looks {
			flex-direction: column;
			align-items: stretch;
		}
		.pgrid.film {
			scrollbar-width: none;
		}
	}
	.lbl {
		flex: none;
		font-size: var(--fs-sm);
		font-weight: 600;
		color: var(--ink2);
	}
	.lookc {
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 5px;
		min-width: 72px;
		padding: 6px 6px 5px;
		border-radius: 14px;
		font-size: var(--fs-xs);
		font-weight: 600;
		color: var(--ink2);
	}
	.lookc:hover {
		background: var(--sunk);
	}
	.lookc.on {
		box-shadow: inset 0 0 0 2.5px var(--brand);
		background: var(--brand-wash);
		color: var(--brand-ink);
	}
	.lookc[disabled] {
		opacity: 0.6;
	}
	.lookpic {
		display: grid;
		place-items: center;
		width: 54px;
		aspect-ratio: 3 / 4;
		overflow: hidden;
		border-radius: 6px;
		background: #fff;
		box-shadow: 0 0 0 1px var(--line);
	}
	.lookpic img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.wait.s {
		width: 18px;
		height: 18px;
		border-width: 3px;
	}
	/* A phone: one page large, the others in a strip under it. */
	.big {
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		padding: 12px 6px 4px;
	}
	.bigrow {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		width: 100%;
	}
	.bigpage {
		display: grid;
		place-items: center;
		flex: 1;
		min-width: 0;
		height: min(46dvh, 420px);
	}
	.bigpage img {
		max-width: 100%;
		max-height: min(46dvh, 420px);
		object-fit: contain;
		border-radius: 4px;
		box-shadow: 0 0 0 1px var(--line), var(--sh-float);
	}
	.which {
		font-size: var(--fs-sm);
		font-weight: 600;
		color: var(--ink2);
	}
	.pgrid.film {
		flex: none;
		display: flex;
		gap: 8px;
		overflow-x: auto;
		overflow-y: hidden;
		padding: 8px 10px 10px;
	}
	.pgrid.film .pg {
		flex: none;
		width: 112px;
		padding: 6px 6px 0;
	}
	.pgrid.film .pn {
		font-size: var(--fs-xs);
		white-space: nowrap;
	}
	.pgrid.film .pg.add {
		min-height: 0;
		align-self: stretch;
		padding: 6px;
		font-size: var(--fs-sm);
	}
	.scanned {
		display: grid;
		place-items: center;
		width: 100%;
		aspect-ratio: 3 / 4;
		overflow: hidden;
	}
	.scanned img {
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	.wait {
		width: 34px;
		height: 34px;
		border-radius: 50%;
		border: 4px solid var(--line);
		border-top-color: var(--brand);
		animation: spin 0.9s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(1turn);
		}
	}
	.look {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--warn);
		font-weight: 600;
	}
	.look :global(.ui) {
		width: 16px;
		height: 16px;
	}
	.sum.two {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.sum.two b {
		font-size: var(--fs-lg);
	}
	.pg .pga {
		display: grid;
		grid-template-columns: repeat(3, 40px);
	}
	.bigacts {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 2px;
	}
	.dialog:focus {
		outline: none;
	}
</style>
