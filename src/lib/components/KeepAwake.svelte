<script lang="ts">
	import { invoke } from '@tauri-apps/api/core';
	import { listen } from '@tauri-apps/api/event';
	import { DropdownMenu } from 'bits-ui';
	import { onMount } from 'svelte';
	import { desktop } from '#lib/desktop.ts';
	import { toasts } from '#lib/state/toasts.svelte.ts';
	import Icon from './Icon.svelte';

	const durations = [
		[15, '15 minutes'],
		[30, '30 minutes'],
		[60, '1 hour'],
		[120, '2 hours'],
		[240, '4 hours'],
		[null, 'Indefinitely']
	] as const;
	const mac = !!desktop()?.titlebar?.lights;
	type Awake = { active: boolean; available: boolean; paused?: boolean; until: number | null };
	let session = $state<Awake>();
	let busy = $state(false);
	let now = $state(Date.now());
	const minutes = $derived(
		session?.until ? Math.max(1, Math.ceil((session.until - now) / 60000)) : null
	);
	const label = $derived(
		session?.paused
			? 'Paused'
			: !session?.active
				? 'Off'
				: (durations.find(([value]) => value === minutes)?.[1] ??
					(minutes === 1 ? '1 minute' : minutes + ' minutes'))
	);

	async function refresh() {
		try {
			if (mac) session = await invoke<Awake>('awake_state');
			else {
				const { awake, until } = await invoke<{ awake: boolean | null; until: number | null }>(
					'controls'
				);
				session = { active: !!awake, until, available: awake !== null };
			}
			now = Date.now();
		} catch {
			session = undefined;
		}
	}

	onMount(() => {
		const stop = mac
			? listen<Awake>('awake://state', (e) => {
					session = e.payload;
					now = Date.now();
				})
			: null;
		void refresh();
		window.addEventListener('focus', refresh);
		return () => {
			window.removeEventListener('focus', refresh);
			void stop?.then((unlisten) => unlisten());
		};
	});

	$effect(() => {
		if (!session?.until || !session.active) return;
		const left = session.until - now;
		const timer = setTimeout(
			() => {
				if (Date.now() >= (session?.until ?? 0)) void refresh();
				else now = Date.now();
			},
			Math.max(1000, Math.min(left + 100, 60000))
		);
		return () => clearTimeout(timer);
	});

	export async function pick(value: number | null) {
		if (busy) return;
		busy = true;
		const seconds = value === null ? null : value * 60;
		try {
			if (mac) {
				if (value === 0) await invoke('awake_stop');
				else await invoke('awake_start', { seconds });
			} else {
				await invoke('keep_awake', { on: value !== 0, seconds });
				// an unavailable inhibitor exits right after launch
				await new Promise((done) => setTimeout(done, 150));
				await refresh();
				if (value !== 0 && !session?.active) throw new Error();
			}
		} catch (err) {
			toasts.show(typeof err === 'string' ? err : 'Couldn’t change the keep-awake setting.');
		} finally {
			busy = false;
		}
	}
</script>

<div class="awake">
	<div>
		<strong>Keep device awake</strong>
		<p class="muted">
			{session?.available === false
				? mac
					? 'Connect a charger or charge above 10% to keep this Mac awake.'
					: 'Keep awake requires systemd-inhibit.'
				: 'Prevent this device from sleeping for the selected duration.'}
		</p>
	</div>
	<DropdownMenu.Root>
		<DropdownMenu.Trigger
			class="plate awake-trigger"
			disabled={busy || !session || (!session.available && !session.paused && !session.active)}
			aria-label={'Keep device awake: ' + label}
		>
			{label}
			<Icon name="chevron" />
		</DropdownMenu.Trigger>
		<DropdownMenu.Portal>
			<DropdownMenu.Content
				class="chat-popover awake-menu"
				align="end"
				sideOffset={8}
				preventScroll={false}
			>
				<div class="heading muted">
					Keep awake for
					<span title="Quitting Tiles stops the timer."><Icon name="info" size={12} /></span>
				</div>
				<DropdownMenu.RadioGroup value={label}>
					{#each durations as [value, title]}
						<DropdownMenu.RadioItem
							value={title}
							disabled={!session?.available}
							onSelect={() => pick(value)}
						>
							<span
								>{#if label === title}<Icon name="check" size={12} />{/if}</span
							>{title}
						</DropdownMenu.RadioItem>
					{/each}
				</DropdownMenu.RadioGroup>
				{#if session?.active || session?.paused}
					<DropdownMenu.Item onSelect={() => pick(0)}>Stop keeping awake</DropdownMenu.Item>
				{/if}
			</DropdownMenu.Content>
		</DropdownMenu.Portal>
	</DropdownMenu.Root>
</div>

<style>
	.awake,
	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-12);
	}
	.awake {
		padding-block: var(--space-16);
		box-shadow: inset 0 -1px var(--rule);
		flex-wrap: wrap;
	}
	strong {
		font-weight: 600;
	}
	p {
		font: 400 var(--fs-body)/var(--lh-small) var(--font-ui);
	}
	.awake :global(.awake-trigger[aria-expanded='true'] svg) {
		rotate: 180deg;
	}
	:global(.awake-menu) {
		z-index: 50;
		width: 184px;
		padding: var(--space-4);
		max-height: var(--bits-dropdown-menu-content-available-height);
		overflow-y: auto;
	}
	.heading span {
		display: grid;
	}
	.heading {
		padding: 4px 8px 8px;
		border-bottom: 1px solid var(--rule);
		margin-bottom: var(--space-4);
	}
	:global(.awake-menu [role='menuitemradio']),
	:global(.awake-menu [role='menuitem']) {
		display: flex;
		gap: var(--space-8);
		align-items: center;
		padding: 2px 6px;
		cursor: pointer;
		outline: none;
	}
	:global(.awake-menu [role='menuitemradio'] span) {
		display: grid;
		width: 12px;
	}
	:global(.awake-menu [role='menuitem']) {
		margin-top: var(--space-4);
		border-top: 1px solid var(--rule);
		padding-block: var(--space-8);
	}
	:global(.awake-menu [data-highlighted]) {
		background: var(--lift);
	}
</style>
