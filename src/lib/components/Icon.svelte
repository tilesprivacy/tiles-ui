<script lang="ts">
	import { icons, type IconName } from '#lib/icons.ts';

	let { name, size = 16 }: { name: IconName; size?: number } = $props();
	const icon = $derived(icons[name]);
</script>

{#if typeof icon === 'string'}
	<svg
		width={size}
		height={size}
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true">{@html icon}</svg
	>
{:else}
	<!-- use the button colour for the icon -->
	<svg
		width={size}
		height={size}
		aria-hidden="true"
		style:mask={`url(${icon.src}) center / contain no-repeat`}
		style:-webkit-mask={`url(${icon.src}) center / contain no-repeat`}
	>
		<rect width="100%" height="100%" fill="currentColor" />
	</svg>
{/if}
