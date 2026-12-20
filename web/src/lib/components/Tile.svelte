<script lang="ts">
	import { asset } from '$app/paths';
	import { hue } from '../tools-ui';

	/** A tool's coloured icon. The name is always written next to it, so the picture is decorative. */
	let { id, size = '' }: { id: string; size?: '' | 'xs' | 's' | 'l' | 'xl' } = $props();
	const src = $derived(asset(`/tool-icons/${id}.svg` as Parameters<typeof asset>[0]));
</script>

<span class="tile {hue(id)} {size}"><img {src} alt="" width="48" height="48" draggable="false" /></span>
