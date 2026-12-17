<script lang="ts">
	import { tick } from 'svelte';
	import Icon from './Icon.svelte';
	import { describe, models } from '#lib/state/models.svelte.ts';
	import { tiles } from '#lib/state/tiles.svelte.ts';
	import { toasts } from '#lib/state/toasts.svelte.ts';

	// no switching while a reply runs on it
	let { disabled = false }: { disabled?: boolean } = $props();

	let open = $state(false);
	let picker = $state<HTMLDivElement>();
	let trigger = $state<HTMLButtonElement>();

	const model = $derived(models.inUse && describe(models.inUse).ready ? models.inUse : null);
	const load = $derived(tiles.model?.state);
	const onDisk = $derived(models.list.filter((m) => describe(m).ready));
	// repo:quant, the quant is what tells two downloads of a model apart
	const quant = (id: string | null) => id?.split(':')[1] ?? '';

	// webkit doesn't always focus a button on click
	$effect(() => {
		if (!open || !picker) return;
		const outside = (event: MouseEvent) => {
			if (!picker?.contains(event.target as Node)) open = false;
		};
		document.addEventListener('mousedown', outside);
		return () => document.removeEventListener('mousedown', outside);
	});

	function close() {
		open = false;
		trigger?.focus();
	}

	async function navigate(event: KeyboardEvent) {
		if (event.key === 'Escape' && open) {
			event.preventDefault();
			close();
			return;
		}
		if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
		event.preventDefault();
		open = true;
		await tick();
		if (!picker) return;
		const items = Array.from(picker.querySelectorAll<HTMLElement>('.menu button, .more'));
		const current = items.findIndex((item) => item === document.activeElement);
		const next = event.key === 'ArrowDown' ? current + 1 : Math.max(current, 0) - 1;
		items.at(next % items.length)?.focus();
	}

	async function use(id: string) {
		close();
		if (id === model?.model) return;
		try {
			await models.use(id);
		} catch (err) {
			toasts.show((err as Error).message);
		}
	}
</script>

<div
	class="picker"
	bind:this={picker}
	onfocusout={(e) => {
		if (!e.currentTarget.contains(e.relatedTarget as Node)) open = false;
	}}
>
	<button
		type="button"
		class="chip"
		bind:this={trigger}
		aria-haspopup={onDisk.length ? 'listbox' : undefined}
		aria-label={model ? model.label : 'Select a model'}
		aria-expanded={open}
		title={model && load === 'loaded' ? `${model.label} is loaded` : model?.label}
		{disabled}
		onclick={() => (open = !open)}
		onkeydown={navigate}
	>
		{#if load === 'loading'}<span class="spin"></span>{:else}<Icon name="chip" />{/if}
		<span>{model?.label ?? 'Select a model'}</span>
		{#if model}
			<span class="muted mono-label">{load === 'loading' ? 'Loading…' : quant(model.model)}</span
			>{/if}
		<Icon name="chevron" />
	</button>

	{#if open}
		<div class="menu chat-popover">
			{#if onDisk.length}
				<ul role="listbox" aria-label="Models on this computer">
					{#each onDisk as m (m.id)}
						<li role="option" aria-selected={m === model}>
							<button
								type="button"
								class="tile row-tile"
								class:on={m === model}
								onclick={() => use(m.model!)}
								onkeydown={navigate}
							>
								<span>{m.label}</span>
								<span class="muted mono-label">{quant(m.model)}</span>
								{#if m === model}<Icon name="check" />{/if}
							</button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="muted">No models downloaded</p>
			{/if}
			<a href="/models" class="more" onkeydown={navigate} onclick={() => (open = false)}
				>{#if onDisk.length}All models{:else}Browse models <Icon name="forward" />{/if}</a
			>
		</div>
	{/if}
</div>

<style>
	.picker {
		position: relative;
		min-width: 0;
		max-width: 204px;
	}

	.chip {
		max-width: 100%;
		padding: var(--space-8) var(--space-12);
		gap: var(--space-8);
		border: 0;
		font: 600 var(--fs-read) / var(--lh-read) var(--font-ui);
		color: var(--bone);
		cursor: pointer;
	}

	.chip:disabled {
		opacity: 0.45;
		cursor: default;
	}

	:global(:root:not([data-input='pointer'])) .chip:focus-visible {
		outline: 1px solid var(--signal);
		outline-offset: -2px;
	}

	.chip :global(svg:last-child) {
		margin-left: var(--space-8);
		rotate: 180deg;
		transition: rotate var(--dur-state) var(--ease-push);
	}

	.chip[aria-expanded='true'] :global(svg:last-child) {
		rotate: 0deg;
	}

	.chip .mono-label {
		flex: none;
	}
	.chip span:not(.spin) {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.chip :global(svg) {
		flex: none;
		color: var(--slate);
	}

	.chip:hover:not(:disabled),
	.chip[aria-expanded='true'] {
		background-color: var(--lift);
	}

	@container (width < 300px) {
		.chip :global(svg:first-child) {
			display: none;
		}
		.chip :global(svg:last-child) {
			margin-left: 0;
		}
	}
	@container (width < 420px) {
		.chip {
			padding-inline: var(--space-4);
		}
		.chip .mono-label {
			display: none;
		}
	}

	.menu {
		position: absolute;
		right: 0;
		bottom: calc(100% + 8px);
		z-index: 10;
		width: min(264px, calc(100cqi - 48px));
		max-height: min(45vh, 360px);
		overflow-y: auto;
		display: grid;
		gap: 2px;
		padding: var(--space-8);
		font-size: var(--fs-read);
	}

	ul {
		display: grid;
		gap: 1px;
		list-style: none;
	}

	li button {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: var(--space-4) var(--space-12);
		clip-path: var(--cut-right);
		overflow-wrap: anywhere;
		text-align: left;
	}

	li button:is(:hover, :focus-visible),
	li[aria-selected='true'] button {
		background-color: var(--lift);
	}

	li button span:first-child {
		flex: 1;
		min-width: 0;
		font-weight: 600;
	}

	li button :global(svg) {
		flex: none;
		margin-left: auto;
		color: var(--bone);
	}

	.menu p {
		padding: var(--space-12);
	}
	.menu:has(p) {
		width: min(227px, calc(100cqi - 48px));
		gap: 0;
		padding: 7px;
	}
	.menu:has(p) .more {
		color: var(--bone);
		padding-block: var(--space-8);
	}
	.more {
		display: flex;
		align-items: center;
		gap: var(--space-12);
		padding: var(--space-12);
		border-top: var(--hairline) solid var(--rule);
		color: var(--slate);
		text-decoration: none;
	}

	.more:is(:hover, :focus-visible) {
		color: var(--bone);
	}
</style>
