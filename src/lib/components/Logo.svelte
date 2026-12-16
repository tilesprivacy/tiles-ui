<script lang="ts">
	import mark from '#lib/assets/logo.svg?raw';

	let { size = 24 }: { size?: number } = $props();
</script>

<span style:width="{size}px" style:height="{size}px" aria-hidden="true">
	{@html mark}
</span>

<style>
	span {
		display: grid;
		place-items: center;
		flex: none;
		color: var(--bone);
	}

	span :global(svg) {
		display: block;
		width: calc(100% * 20 / 24);
		height: calc(100% * 20 / 24);
	}
</style>
