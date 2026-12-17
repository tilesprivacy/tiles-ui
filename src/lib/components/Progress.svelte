<script lang="ts">
	import { percent, size, timeLeft } from '#lib/format.ts';
	import type { Download } from '#lib/types.ts';

	let { download }: { download: Download } = $props();

	const done = $derived('done' in download ? download.done : 0);
	const total = $derived('total' in download ? download.total : 0);
	const speed = $derived(download.state === 'downloading' ? download.bytes_per_sec : 0);
</script>

<div
	class="bar"
	role="progressbar"
	aria-label="Download progress"
	aria-valuenow={percent(done, total)}
	aria-valuemin={0}
	aria-valuemax={100}
>
	<span style:width="{percent(done, total)}%"></span>
</div>
<div class="meta mono-label muted">
	<span>{size(done)} / {size(total)}</span>
	<span class:paused={download.state === 'paused'}>
		{#if download.state === 'verifying'}
			Checking…
		{:else if download.state === 'paused'}
			Paused
		{:else}
			{#if speed}{size(speed)}/s ·
			{/if}{timeLeft(done, total, speed)}
		{/if}
	</span>
</div>

<style>
	.bar {
		height: 3px;
		background: var(--lift);
		overflow: hidden;
	}

	.bar span {
		display: block;
		height: 100%;
		background: var(--signal);
		transition: width var(--dur-push) var(--ease-push);
	}

	.paused {
		color: var(--signal);
	}

	.meta {
		display: flex;
		justify-content: space-between;
		gap: var(--space-4) var(--space-12);
		flex-wrap: wrap;
		font-variant-numeric: tabular-nums;
	}
</style>
