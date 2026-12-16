<script lang="ts">
	import { tick } from 'svelte';
	import Icon from './Icon.svelte';
	import { describe, fit } from '#lib/state/models.svelte.ts';
	import type { Model } from '#lib/types.ts';

	let {
		options,
		value = $bindable(),
		vram = null,
		gpuLabel,
		disabled = false
	}: {
		options: Model[];
		value: string | null;
		vram?: number | null;
		gpuLabel: string;
		disabled?: boolean;
	} = $props();

	let open = $state(false);
	let wrap = $state<HTMLDivElement>();
	let trigger = $state<HTMLButtonElement>();

	const chosen = $derived(options.find((m) => m.model === value));
	const info = $derived(chosen && describe(chosen));
	const compatibility = $derived(chosen && fit(chosen, vram, gpuLabel));

	$effect(() => {
		if (!open) return;
		const outside = (e: MouseEvent) => {
			if (!wrap?.contains(e.target as Node)) open = false;
		};
		const esc = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				e.stopPropagation();
				open = false;
				trigger?.focus();
			}
		};
		document.addEventListener('mousedown', outside);
		window.addEventListener('keydown', esc, true);
		return () => {
			document.removeEventListener('mousedown', outside);
			window.removeEventListener('keydown', esc, true);
		};
	});

	async function onKeydown(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		e.preventDefault();
		if (!open) {
			open = true;
			await tick();
		}
		const items = Array.from(
			wrap?.querySelectorAll<HTMLButtonElement>('[role="option"]:not(:disabled)') ?? []
		);
		if (!items.length) return;
		const idx = items.indexOf(document.activeElement as HTMLButtonElement);
		const next = e.key === 'ArrowDown' ? idx + 1 : Math.max(idx, 0) - 1;
		items.at(next % items.length)?.focus();
	}

	function pick(model: Model) {
		value = model.model;
		open = false;
		trigger?.focus();
	}
</script>

<div class="picker" bind:this={wrap}>
	<button
		type="button"
		class="trigger"
		bind:this={trigger}
		disabled={disabled || !options.length}
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-label="Choose model"
		onclick={() => (open = !open)}
		onkeydown={onKeydown}
	>
		<span class="heading">
			<strong>{chosen?.label ?? 'Pick a model'}</strong>
			<span class="mono-label">
				{info?.note || compatibility || ''}
			</span>
		</span>
		<span class="meta mono-label muted">
			{#if chosen?.default}<span class="recommended">Recommended</span>{/if}
			<span class="size-row">{info?.size ?? ''}<Icon name="chevron" size={14} /></span>
		</span>
	</button>

	{#if open}
		<div class="menu chat-popover" role="listbox" aria-label="Models">
			{#each options as model (model.id)}
				{@const details = describe(model)}
				{@const note = details.note || fit(model, vram, gpuLabel)}
				{@const selected = model.model === value}
				<button
					type="button"
					class="item nav-item"
					class:on={selected}
					role="option"
					aria-selected={selected}
					disabled={details.blocked}
					title={details.hint || undefined}
					onclick={() => pick(model)}
					onkeydown={onKeydown}
				>
					<span class="item-info">
						<span class="item-name">
							<strong>{model.label}</strong>
							{#if model.default}<span class="mono-label default">Default</span>{/if}
						</span>
						{#if note}<span class="mono-label muted">{note}</span>{/if}
					</span>
					<span class="mono-label muted">{details.size}</span>
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	.picker {
		position: relative;
		width: 100%;
	}
	.trigger {
		position: relative;
		width: 100%;
		min-height: 83px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-12);
		padding: var(--space-12) var(--space-16) var(--space-12) var(--space-24);
		clip-path: var(--cut-right);
		background: var(--steel);
		text-align: left;
		transition: background-color var(--dur-state);
	}
	.trigger::before {
		content: '';
		position: absolute;
		inset: 12px auto 12px 0;
		width: 2px;
		background: var(--signal);
	}
	.trigger:hover:not(:disabled),
	.trigger[aria-expanded='true'] {
		background: var(--lift);
	}
	.trigger:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.heading {
		display: grid;
		gap: var(--space-4);
		min-width: 0;
	}
	strong {
		display: block;
		font-weight: 600;
	}
	.meta {
		display: grid;
		align-self: stretch;
		justify-items: end;
		align-content: space-between;
		gap: var(--space-8);
		flex: none;
	}
	.size-row {
		display: inline-flex;
		align-items: center;
		gap: var(--space-8);
	}
	.size-row :global(svg) {
		color: var(--slate);
		transition: rotate var(--dur-state) var(--ease-push);
	}
	.trigger[aria-expanded='true'] .size-row :global(svg) {
		rotate: 180deg;
	}
	.menu {
		position: absolute;
		top: calc(100% + 8px);
		left: 0;
		right: 0;
		z-index: 25;
		max-height: min(280px, 45dvh);
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--space-8);
		display: grid;
		gap: 2px;
	}
	.item {
		width: 100%;
		justify-content: space-between;
		padding: var(--space-8) var(--space-12);
		color: var(--bone);
	}
	.item.on {
		background: var(--lift);
	}
	.item-info {
		display: grid;
		gap: 2px;
		min-width: 0;
	}
	.item-name {
		display: flex;
		align-items: baseline;
		gap: var(--space-8);
		flex-wrap: wrap;
	}
	.default {
		color: var(--signal);
	}
	@media (max-width: 420px) {
		.trigger {
			flex-wrap: wrap;
			padding-left: var(--space-16);
		}
		.meta {
			width: 100%;
			display: flex;
			align-items: center;
			justify-content: space-between;
		}
	}
</style>
