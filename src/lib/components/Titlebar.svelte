<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getCurrentWindow } from '@tauri-apps/api/window';
	import Controls from './Controls.svelte';
	import Icon from './Icon.svelte';
	import { desktop, type WindowButton } from '#lib/desktop.ts';
	import { dragsWindow } from '#lib/drag.ts';
	import { tiles } from '#lib/state/tiles.svelte.ts';

	type Edge = Parameters<ReturnType<typeof getCurrentWindow>['startResizeDragging']>[0];

	let {
		children,
		title,
		onback,
		webClose
	}: { children?: Snippet; title?: string; onback?: () => void; webClose?: Snippet } = $props();
	const bar = desktop()?.titlebar;
	const { left = [], right = [], lights = 0 } = bar ?? {};
	const mac = lights > 0;
	const win = bar && getCurrentWindow();
	let maximized = $state(false);
	let fullscreen = $state(false);

	$effect(() => {
		if (!win) return;
		const check = async () => {
			maximized = await win.isMaximized();
			// no traffic lights in full screen
			if (mac) fullscreen = await win.isFullscreen();
		};
		void check();
		const stop = win.onResized(check);
		return () => void stop.then((unlisten) => unlisten());
	});

	// where history can go. without the Navigation API both stay on
	type Nav = EventTarget & { canGoBack: boolean; canGoForward: boolean };
	const nav = (globalThis as { navigation?: Nav }).navigation;
	let back = $state(true);
	let forward = $state(true);

	$effect(() => {
		if (!nav) return;
		const sync = () => {
			back = nav.canGoBack;
			forward = nav.canGoForward;
		};
		sync();
		nav.addEventListener('currententrychange', sync);
		return () => nav.removeEventListener('currententrychange', sync);
	});

	const ready = $derived(tiles.phase === 'ready');
	const labels: Record<WindowButton, string> = {
		minimize: 'Minimize',
		maximize: 'Maximize',
		close: 'Close'
	};

	// an undecorated window has no borders of its own to resize by
	const edges: Edge[] = [
		'North',
		'South',
		'West',
		'East',
		'NorthWest',
		'NorthEast',
		'SouthWest',
		'SouthEast'
	];

	function press(button: WindowButton) {
		if (!win) return;
		if (button === 'minimize') void win.minimize();
		else if (button === 'maximize') void win.toggleMaximize();
		else void win.close();
	}
</script>

{#snippet buttons(names: WindowButton[])}
	{#each names as name (name)}
		<button
			class="icon-button"
			class:close={name === 'close'}
			aria-label={name === 'maximize' && maximized ? 'Restore' : labels[name]}
			onclick={() => press(name)}
		>
			<Icon name={name === 'maximize' && maximized ? 'restore' : name} />
		</button>
	{/each}
{/snippet}

<header class:frame={ready} style:--lights="{fullscreen ? 0 : lights}px" use:dragsWindow>
	{@render buttons(left)}
	{#if ready}
		<button
			class="icon-button"
			aria-label="Back"
			title="Back"
			disabled={!onback && !back}
			onclick={() => (onback ? onback() : history.back())}><Icon name="back" /></button
		>
		<button
			class="icon-button"
			aria-label="Forward"
			title="Forward"
			disabled={!!onback || !forward}
			onclick={() => history.forward()}><Icon name="forward" /></button
		>
		{@render children?.()}
		{#if title}<span class="mono-label">{title}</span>{/if}
	{/if}
	<div class="grip" use:dragsWindow></div>
	{#if bar && !mac}
		<Controls />
		{#if right.length}<span class="rule"></span>{/if}
	{/if}
	{@render buttons(right)}
	{#if !bar}{@render webClose?.()}{/if}
</header>

{#if win && !maximized && !mac}
	{#each edges as edge (edge)}
		<div
			class="edge {edge.toLowerCase()}"
			aria-hidden="true"
			onpointerdown={(e) => e.button === 0 && void win.startResizeDragging(edge)}
		></div>
	{/each}
{/if}

<style>
	header {
		display: flex;
		align-items: center;
		position: absolute;
		inset: 0 0 auto;
		z-index: 30;
		height: var(--titlebar);
		gap: 2px;
		padding-inline: max(6px, calc(var(--lights) / var(--zoom))) 6px;
		user-select: none;
		color: var(--slate);
	}
	header:not(.frame) button {
		width: 34px;
		height: 26px;
	}
	.frame {
		--titlebar: var(--header);
		position: relative;
		z-index: 5;
		flex: none;
		min-width: 0;
		gap: var(--space-8);
		padding-inline: var(--space-12);
		border-bottom: var(--hairline) solid var(--rule);
	}
	.mono-label {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		pointer-events: none;
	}
	.grip {
		flex: 1;
		align-self: stretch;
	}
	.rule {
		width: var(--hairline);
		height: 16px;
		background: var(--rule);
	}
	@media (max-width: 900px) {
		.frame {
			gap: var(--space-4);
			padding-inline: var(--space-8);
		}
	}
	button.close:hover {
		color: var(--alert);
		background-color: color-mix(in srgb, var(--alert) 14%, transparent);
	}

	.edge {
		position: fixed;
		z-index: 100;
	}

	.north,
	.south {
		left: 8px;
		right: 8px;
		height: 4px;
		cursor: ns-resize;
	}

	.north {
		top: 0;
	}

	.south {
		bottom: 0;
	}

	.west,
	.east {
		top: 8px;
		bottom: 8px;
		width: 4px;
		cursor: ew-resize;
	}

	.west {
		left: 0;
	}

	.east {
		right: 0;
	}

	.northwest,
	.northeast,
	.southwest,
	.southeast {
		width: 8px;
		height: 8px;
	}

	.northwest {
		top: 0;
		left: 0;
		cursor: nwse-resize;
	}

	.northeast {
		top: 0;
		right: 0;
		cursor: nesw-resize;
	}

	.southwest {
		bottom: 0;
		left: 0;
		cursor: nesw-resize;
	}

	.southeast {
		bottom: 0;
		right: 0;
		cursor: nwse-resize;
	}
</style>
