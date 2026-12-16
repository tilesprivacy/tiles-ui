<script lang="ts">
	import Icon from './Icon.svelte';
	import { vram } from '#lib/format.ts';
	import type { Gpu } from '#lib/types.ts';

	// apple: a Mac, its GPU runs models with Metal, which comes with Tiles
	let {
		gpu,
		driver = null,
		apple = false
	}: { gpu?: Gpu; driver?: string | null; apple?: boolean } = $props();

	const details = $derived(
		[
			gpu?.compute_capability ? `Compute ${gpu.compute_capability}` : '',
			gpu?.vendor === 'nvidia' && driver ? `Driver ${driver}` : ''
		]
			.filter(Boolean)
			.join(' · ')
	);
</script>

<div class="gpu">
	<Icon name="chip" />
	{#if gpu?.vendor === 'apple' && gpu.name}
		<span class="name">{gpu.name}</span>
		<span class="muted">{gpu.vram ? `${vram(gpu.vram)} unified memory` : 'Unified memory'}</span>
	{:else if apple}
		<span class="name">This Mac's GPU</span>
		<span class="muted">Runs models with Metal, which comes with Tiles</span>
	{:else if gpu?.name}
		<span class="name">{gpu.name}</span>
		{#if gpu.vram}<span class="memory mono-label muted">{vram(gpu.vram)} VRAM</span>{/if}
		{#if details}<span class="muted">{details}</span>{/if}
	{:else}
		<span class="name">No GPU found</span>
		<span class="muted">Models run on the CPU</span>
	{/if}
</div>

<style>
	.gpu {
		clip-path: var(--cut-right);
		overflow-wrap: anywhere;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		column-gap: var(--space-12);
		padding: var(--space-16);
		background-color: var(--steel);
		text-align: left;
	}

	.gpu :global(svg) {
		grid-row: span 2;
		color: var(--signal);
	}

	.name {
		font-weight: 600;
	}

	.memory {
		grid-column: 3;
		grid-row: 1 / 3;
	}

	.muted:not(.memory) {
		grid-column: 2;
		font-size: var(--fs-body);
		line-height: var(--lh-small);
	}

	@media (max-width: 480px) {
		.memory {
			grid-column: 2;
			grid-row: 3;
		}
	}
</style>
