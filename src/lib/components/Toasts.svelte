<script lang="ts">
	import { toasts } from '#lib/state/toasts.svelte.ts';
</script>

<ol role="status" aria-live="polite">
	{#each toasts.list as toast (toast.id)}
		<li class="tile">
			<span>{toast.text}</span>
			{#if toast.action}
				<button
					class="plate"
					onclick={() => {
						toast.action?.run();
						toasts.dismiss(toast.id);
					}}>{toast.action.label}</button
				>
			{/if}
		</li>
	{/each}
</ol>

<style>
	ol {
		position: fixed;
		right: 18px;
		bottom: 18px;
		z-index: 50;
		display: grid;
		gap: 8px;
		list-style: none;
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--space-12);
		max-width: min(360px, calc(100vw - 36px));
		padding: var(--space-12) var(--space-16);
		border: 0;
		background: linear-gradient(-45deg, transparent calc(var(--chamfer) * 0.707), var(--steel) 0);
		box-shadow: var(--shadow-float);
		font-size: var(--fs-body);
		line-height: var(--lh-small);
	}

	.plate {
		padding: 4px 10px;
		font-size: var(--fs-label);
	}
</style>
