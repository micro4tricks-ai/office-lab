<script lang="ts">
	import '@fontsource-variable/readex-pro';
	import '@fontsource-variable/cairo';
	import '#lib/styles/tokens.css';
	import '#lib/styles/global.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

{@render children()}
