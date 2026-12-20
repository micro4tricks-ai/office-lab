<script lang="ts">
	import { resolve } from '$app/paths';
	import { toolById } from '../registry/tools';
	import type { Lang } from '../registry/types';
	import { short } from '../tools-ui';
	import Tile from './Tile.svelte';
	import Ui from './Ui.svelte';

	let {
		id,
		lang,
		label,
		big = false,
		off = false,
		onpick
	}: {
		id: string;
		lang: Lang;
		/** Shown instead of the short name. */
		label?: string;
		big?: boolean;
		/** This device can't run it: greyed with a mark; its page explains. */
		off?: boolean;
		onpick?: () => void;
	} = $props();
	const text = $derived(toolById(id)!.i18n[lang]);
</script>

<a
	class="tool"
	class:big
	class:pc={off}
	href={resolve('/[lang]/[tool]', { lang, tool: id }) + '/'}
	aria-label={text.title}
	title={text.desc}
	onclick={onpick}
	data-tool={id}
>
	<Tile {id} />
	<span class="tname">{label ?? short(id, lang)}</span>
	{#if off}<span class="pcmark"><Ui name="desktop" w="fill" /></span>{/if}
</a>
