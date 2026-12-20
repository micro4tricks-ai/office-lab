<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { t } from '../i18n';
	import type { Lang } from '../registry/types';
	import Ui from './Ui.svelte';

	/** A file input that looks like the app and speaks its language: a button and the chosen file's name. */
	let { lang, onchange, ...rest }: { lang: Lang; onchange?: (e: Event & { currentTarget: HTMLInputElement }) => void } & Omit<HTMLInputAttributes, 'onchange' | 'type' | 'class'> = $props();
	let name = $state('');

	function changed(e: Event & { currentTarget: HTMLInputElement }) {
		name = e.currentTarget.files?.[0]?.name ?? '';
		onchange?.(e);
	}
</script>

<label class="fpick">
	<input class="visually-hidden" type="file" {...rest} onchange={changed} />
	<span class="fbtn"><Ui name="upload-simple" />{t(lang, 'file.choose')}</span>
	<span class="fname" class:none={!name}>{name || t(lang, 'file.none')}</span>
</label>

<style>
	.fpick {
		position: relative;
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
		min-height: var(--touch);
		padding: 5px;
		padding-inline-end: 14px;
		border: 1.5px dashed var(--h-line, var(--brand-line));
		border-radius: var(--r-md);
		background: var(--h-tint, var(--brand-wash));
		cursor: pointer;
	}
	.fpick:hover {
		border-color: var(--accent);
	}
	.fpick:focus-within {
		outline: 2.5px solid var(--accent);
		outline-offset: 2px;
	}
	.fbtn {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 7px;
		min-height: 36px;
		padding: 4px 14px;
		border-radius: var(--r-pill);
		background: var(--accent-soft);
		color: var(--accent-strong);
		font-size: var(--fs-sm);
		font-weight: 600;
	}
	.fbtn :global(.ui) {
		width: 18px;
		height: 18px;
	}
	.fname {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--fs-sm);
		font-weight: 500;
		color: var(--ink);
		unicode-bidi: plaintext;
	}
	.fname.none {
		color: var(--muted);
		font-weight: 400;
	}
</style>
