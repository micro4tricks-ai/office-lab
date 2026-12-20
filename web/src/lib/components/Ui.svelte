<script lang="ts" module>
	import icons from '../ui-icons.json';
	/** Interface icons (Phosphor, MIT). A new name needs `node scripts/ui-icons.mjs`. */
	type Keys = keyof typeof icons;
	export type IconName = Keys extends `${infer N}:${string}` ? N : never;
</script>

<script lang="ts">
	let { name, w = 'regular' }: { name: IconName; w?: 'regular' | 'bold' | 'fill' | 'duotone' } = $props();
	const body = $derived(icons[`${name}:${w}` as Keys]);
</script>

<!-- eslint-disable-next-line svelte/no-at-html-tags -- our own bundled icon paths -->
<svg class="ui" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false">{@html body}</svg>
