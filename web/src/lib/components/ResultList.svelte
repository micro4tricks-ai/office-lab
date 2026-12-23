<script lang="ts" module>
	import type { ErrorCode, FileData } from '../registry/types';

	export type Item = {
		id: number;
		file: File;
		status: 'waiting' | 'working' | 'done' | 'error';
		progress: number;
		error?: ErrorCode;
		outputs: FileData[];
		/** Shown instead of the file name (e.g. "3 files" for a combined job). */
		label?: string;
		/** "Before" size when it is not the file's own (combined jobs). */
		inputSize?: number;
		/** Already written into the folder the person chose, under this name; the bytes are let go. */
		savedAs?: string;
	};
	export const sizeBefore = (i: Item) => i.inputSize ?? i.file.size;
	export const sizeAfter = (i: Item) => i.outputs.reduce((s, o) => s + o.bytes.byteLength, 0);
	/** A single plain-text result (OCR, PDF → text) is shown on the page, ready to copy. */
	export function textOf(i: Item) {
		const o = i.outputs.length === 1 ? i.outputs[0] : null;
		if (!o || !o.type.startsWith('text/plain') || o.bytes.byteLength > 200_000) return null;
		return new TextDecoder().decode(o.bytes).trim();
	}
</script>

<script lang="ts">
	import { fileIcon } from '../file-icon';
	import { formatSize, t } from '../i18n';
	import type { Lang } from '../registry/types';
	import { saveOne } from '../save';
	import CopyButton from '../widgets/CopyButton.svelte';
	import FilePreview from './FilePreview.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import Ui from './Ui.svelte';

	/** One row per file: how far it got, what came out of it, or why it failed. */
	let {
		lang,
		items,
		maxMB,
		vars = {}
	}: {
		lang: Lang;
		items: Item[];
		maxMB: number;
		/** More numbers for error messages ({files}, {jobs}: the server's limits). */
		vars?: Record<string, number>;
	} = $props();

	const asFile = (o: FileData) => new File([o.bytes as Uint8Array<ArrayBuffer>], o.name, { type: o.type });
	const smaller = (i: Item) => {
		if (i.outputs.length !== 1 || !sizeBefore(i)) return null;
		const pct = Math.round((1 - sizeAfter(i) / sizeBefore(i)) * 100);
		return pct > 0 ? pct : null;
	};
</script>

<ul class="rows" aria-label={t(lang, 'result.title')}>
	{#each items as item (item.id)}
		<li class="one" class:error={item.status === 'error'} data-status={item.status}>
			<div class="frow">
				<span class="fthumb">{#if items.length > 40}<span class="ftype"><Ui name={fileIcon(item.file)} w="fill" /></span>{:else}<FilePreview file={item.outputs.length === 1 ? asFile(item.outputs[0]) : item.file} width={96} />{/if}</span>
				<div class="fi">
					<strong class="fname">{item.outputs.length === 1 ? item.outputs[0].name : (item.label ?? item.file.name)}</strong>
					{#if item.savedAs}
						<small class="less">{t(lang, 'batch.savedAs', { name: item.savedAs })}</small>
					{:else if item.status === 'done'}
						<small>
							{formatSize(lang, sizeBefore(item))} {lang === 'ar' ? '←' : '→'} {formatSize(lang, sizeAfter(item))}
							{#if smaller(item)}<b class="less">{t(lang, 'result.smaller', { pct: smaller(item)! })}</b>{/if}
							{#each item.outputs.filter((o) => o.note) as o}<span class="why">· {t(lang, `note.${o.note!}`)}</span>{/each}
						</small>
					{:else if item.status === 'error'}
						<small class="bad" role="alert">{t(lang, `err.${item.error ?? 'unknown'}`, { mb: maxMB, ...vars })}</small>
					{:else if item.status === 'waiting'}
						<small>{formatSize(lang, item.file.size)} · {t(lang, 'result.waiting')}</small>
					{:else}
						<small>{t(lang, 'tool.converting')}</small>
						<ProgressBar value={item.progress} label={item.file.name} />
					{/if}
				</div>
				{#if item.outputs.length === 1}
					<button class="btn act-soft" type="button" onclick={() => saveOne(lang, item.outputs[0])} aria-label="{t(lang, 'result.download')} {item.outputs[0].name}">
						<Ui name="floppy-disk" w="fill" /><span class="hidep">{t(lang, 'result.download')}</span>
					</button>
				{/if}
			</div>
			{#if item.status === 'done' && textOf(item)}
				{@const text = textOf(item)!}
				<div class="text-out">
					<textarea readonly dir="auto" rows={Math.min(14, Math.max(4, text.split('\n').length + 1))} aria-label={t(lang, 'result.text')} data-testid="result-text">{text}</textarea>
					<CopyButton {lang} {text} />
				</div>
			{/if}
			{#if item.outputs.length > 1}
				<div class="chips outs">
					{#each item.outputs as out (out.name)}
						<button class="chip" type="button" onclick={() => saveOne(lang, out)} aria-label="{t(lang, 'result.download')} {out.name}">
							<Ui name="download-simple" /><span class="fname">{out.name}</span><span class="muted">{formatSize(lang, out.bytes.byteLength)}</span>
						</button>
					{/each}
				</div>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.rows {
		list-style: none;
		margin: 0;
		padding: 6px;
	}
	.one + .one {
		border-top: 1px solid var(--line);
	}
	.one.error {
		background: var(--err-tint);
		border-radius: var(--r-md);
	}
	.less {
		color: var(--ok);
		margin-inline-start: 4px;
	}
	.why {
		color: var(--accent-strong);
	}
	.frow .fi .bad {
		color: var(--err);
		font-weight: 500;
	}
	.outs {
		padding: 0 12px 14px;
	}
	.outs .chip {
		font-size: var(--fs-sm);
		max-width: 100%;
	}
	.text-out {
		display: grid;
		gap: 10px;
		justify-items: start;
		padding: 0 12px 14px;
	}
	textarea {
		width: 100%;
		resize: vertical;
		padding: 14px;
		font: inherit;
		line-height: 1.8;
		color: var(--ink);
		background: var(--sunk);
		border: 0;
		border-radius: var(--r-md);
	}
</style>
