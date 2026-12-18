<script lang="ts">
	import { DropdownMenu } from 'bits-ui';
	import { computeHosts } from '#lib/state/compute.svelte.ts';
	import { deviceName, devices, type Peer } from '#lib/state/devices.svelte.ts';
	import type { Device } from '#lib/types.ts';
	import Icon from './Icon.svelte';

	let {
		selected,
		disabled,
		onchoose
	}: {
		selected: Device | null;
		disabled: boolean;
		onchoose: (device: Device | null) => void;
	} = $props();

	let grants = $state<Peer[]>([]);
	let loading = $state(false);
	let failed = $state(false);
	const hosts = $derived(computeHosts(devices.list, grants));
	const label = $derived(selected ? deviceName(selected) : 'This device');

	async function refresh(open: boolean) {
		if (!open || loading) return;
		loading = true;
		const [loaded, peers] = await Promise.all([
			devices.load(),
			devices.computePeers().catch(() => null)
		]);
		grants = peers ?? [];
		failed = !loaded || !peers;
		loading = false;
	}
</script>

<DropdownMenu.Root onOpenChange={refresh}>
	<DropdownMenu.Trigger
		class="plate ghost device-picker"
		aria-label="Compute device: {label}"
		{disabled}
		title={label}
	>
		<Icon name="device" /><span class:local={!selected}>{label}</span><Icon name="chevron" />
	</DropdownMenu.Trigger>
	<DropdownMenu.Portal>
		<DropdownMenu.Content
			class="chat-popover compute-menu"
			side="top"
			align="end"
			sideOffset={8}
			preventScroll={false}
		>
			<DropdownMenu.RadioGroup value={selected?.user_id ?? 'local'}>
				<DropdownMenu.RadioItem
					value="local"
					class={selected ? 'nav-item' : 'nav-item on'}
					onSelect={() => onchoose(null)}
				>
					This device {#if !selected}<Icon name="check" />{/if}
				</DropdownMenu.RadioItem>
				{#each hosts as host (host.user_id)}
					{@const current = selected?.user_id === host.user_id}
					<DropdownMenu.RadioItem
						value={host.user_id}
						class={current ? 'nav-item on' : 'nav-item'}
						onSelect={() => onchoose(host)}
					>
						<span title={deviceName(host)}>{deviceName(host)}</span>
						{#if current}<Icon name="check" />{/if}
					</DropdownMenu.RadioItem>
				{/each}
			</DropdownMenu.RadioGroup>
			{#if loading}
				<p class="muted" role="status">Checking devices…</p>
			{:else if failed}
				<p class="muted" role="status">Couldn’t refresh all devices.</p>
			{:else if hosts.length}
				<p class="muted">
					The selected device receives prompts and history for any chat you use until you switch or
					quit.
				</p>
			{:else}
				<p class="muted">Connect a device to use its compute.</p>
			{/if}
		</DropdownMenu.Content>
	</DropdownMenu.Portal>
</DropdownMenu.Root>

<style>
	:global(.device-picker) {
		min-width: 0;
		max-width: 45%;
	}
	span {
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	:global(.device-picker[aria-expanded='false'] svg:last-child) {
		rotate: 180deg;
	}
	:global(.compute-menu) {
		width: min(250px, 90vw);
		max-height: var(--bits-dropdown-menu-content-available-height);
		overflow-y: auto;
		padding: var(--space-8);
		z-index: 40;
	}
	:global(.compute-menu .nav-item) {
		cursor: pointer;
		justify-content: space-between;
	}
	p {
		padding: var(--space-8);
		font-size: var(--fs-body);
		line-height: var(--lh-read);
	}
	@container (width < 500px) {
		span.local,
		:global(.device-picker svg:last-child) {
			display: none;
		}
		:global(.device-picker) {
			padding-inline: var(--space-8);
		}
	}
</style>
