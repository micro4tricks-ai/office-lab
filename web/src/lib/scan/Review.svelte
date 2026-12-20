<script lang="ts">
	import Ui from '../components/Ui.svelte';
	import { formatSize, pageCount, t } from '../i18n';
	import type { Lang } from '../registry/types';
	import { say } from '../toast.svelte';
	import { units, type Scan } from './scan.svelte';

	/** All pages: their order (drag them), one page's buttons, and what the file will be. */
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
	/** A tap opens the page, large; the dots show its buttons here. */
	function tap(id: string) {
		if (!dropped) onopen(id);
		dropped = false;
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

<svelte:window onkeydown={(e) => e.key === 'Escape' && (asking = '')} />
<p class="visually-hidden" aria-live="polite">{live}</p>
<div class="work">
	<section class="stage card">
		<div class="filebar">
			<div class="grow"><strong>{t(lang, 'scan.check')}</strong><div class="fmeta">{t(lang, 'scan.checkHint')}</div></div>
		</div>
		<div class="pgrid" bind:this={grid}>
			{#each pages as p, i (p.id)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					class="pg"
					class:on={current === p.id}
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
						<span class="pn">{name(i)}</span>
						{#if p.card}<small class="muted">{t(lang, pages.find((x) => x.card === p.card)?.id === p.id ? 'scan.front' : 'scan.back')}</small>{/if}
						{#if !p.sure}<small class="look"><Ui name="warning" w="fill" />{t(lang, 'scan.lookAt')}</small>{/if}
					</button>
					<button class="iconbtn sm dots" type="button" aria-expanded={current === p.id} aria-label={t(lang, 'scan.more', { page: name(i) })} onclick={() => (current = current === p.id ? '' : p.id)}><Ui name="dots-three-vertical" w="bold" /></button>
					{#if current === p.id}
						<div class="pga">
							<button class="iconbtn sm" type="button" aria-label={t(lang, 'scan.edit')} title={t(lang, 'scan.edit')} onclick={() => onopen(p.id)}><Ui name="crop" /></button>
							<button class="iconbtn sm" type="button" aria-label={t(lang, 'scan.retake')} title={t(lang, 'scan.retake')} onclick={() => onretake(p.id)}><Ui name="camera" /></button>
							<button class="iconbtn sm" type="button" aria-label={t(lang, 'scan.turn')} title={t(lang, 'scan.turn')} disabled={busy} onclick={() => turn(p.id, p.turns)}><Ui name="arrow-clockwise" /></button>
							<button class="iconbtn sm" type="button" aria-label={t(lang, 'org.delete', { page: name(i) })} title={t(lang, 'scan.delete')} onclick={() => (asking = p.id)}><Ui name="trash" /></button>
							<button class="iconbtn sm" type="button" aria-label={t(lang, 'org.earlier', { page: name(i) })} disabled={i === 0} onclick={() => shift(i, -1)}><Ui name={lang === 'ar' ? 'caret-right' : 'caret-left'} /></button>
							<button class="iconbtn sm" type="button" aria-label={t(lang, 'org.later', { page: name(i) })} disabled={i === pages.length - 1} onclick={() => shift(i, 1)}><Ui name={lang === 'ar' ? 'caret-left' : 'caret-right'} /></button>
						</div>
					{/if}
				</div>
			{/each}
			<button class="pg add" type="button" onclick={onadd}><Ui name="camera" /><span>{t(lang, 'scan.addPage')}</span></button>
		</div>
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
	.dots {
		position: absolute;
		inset-block-start: 6px;
		inset-inline-end: 6px;
		background: var(--card);
		box-shadow: var(--sh-card);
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
	.dialog:focus {
		outline: none;
	}
</style>
