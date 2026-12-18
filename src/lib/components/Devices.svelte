<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { compute } from '#lib/state/compute.svelte.ts';
	import { ApiError } from '#lib/api.ts';
	import DeviceDialog from './DeviceDialog.svelte';
	import Icon from './Icon.svelte';
	import {
		devices,
		deviceName,
		shortId,
		type Peer,
		type TokenPreview,
		duration,
		type DeviceAction
	} from '#lib/state/devices.svelte.ts';
	import type { Device } from '#lib/types.ts';
	import laptop from '#lib/assets/laptop.png';
	import tablet from '#lib/assets/tablet.png';

	let { account }: { account: string } = $props();
	let sharing = $state(false);
	let legacy = $state(false);
	let busy = $state(true);
	let inviting = $state('');
	let peers = $state<Peer[]>([]);
	let inventory = $state<'loading' | 'ready' | 'unsupported' | 'failed'>('loading');
	let preview = $state<TokenPreview>();
	let checking = $state(false);
	let retry = $state(0);
	let action = $state<DeviceAction>();
	let selected = $state<Device>();
	let token = $state('');
	let focused = $state(false);
	let verifying = $state(false);
	let tokenError = $state('');
	let now = $state(Date.now());
	let failedSync = $state<Record<string, boolean>>({});
	let failedRevoke = $state('');
	let failure = $state<'load' | 'start' | 'stop'>();
	let invites = $state<string[]>([]);
	let synced = $state<Record<string, number>>({});
	const trusted = $derived(devices.list);
	const pending = $derived(invites.filter((id) => !trusted.some((d) => d.user_id === id)));
	const cards = $derived([
		...trusted,
		...peers.filter((p) => !trusted.some((d) => d.user_id === p.user_id))
	]);
	const date = new Intl.DateTimeFormat('en-GB', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: 'numeric',
		minute: '2-digit',
		hour12: true
	});

	onMount(() => {
		void load();
		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});

	async function refreshPeers() {
		try {
			peers = await devices.computePeers();
			inventory = 'ready';
			now = Date.now();
		} catch (err) {
			inventory = err instanceof ApiError && err.status === 404 ? 'unsupported' : 'failed';
		}
	}

	// inspect the pasted token without accepting it
	$effect(() => {
		const value = token.trim();
		void retry;
		preview = undefined;
		checking = false;
		if (!value || inventory !== 'ready') return;
		const controller = new AbortController();
		checking = true;
		const timer = setTimeout(async () => {
			try {
				const result = await devices.preview(value, controller.signal);
				if (!controller.signal.aborted) {
					now = Date.now();
					preview = result;
				}
			} catch (err) {
				if (!controller.signal.aborted)
					tokenError =
						err instanceof ApiError && [400, 422].includes(err.status)
							? 'Invalid token. Paste the full token and try again.'
							: 'Couldn’t check the token. Try again.';
			} finally {
				if (!controller.signal.aborted) checking = false;
			}
		}, 250);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});

	async function load() {
		busy = true;
		failure = undefined;
		try {
			await refreshPeers();
			if (!(await devices.load())) throw new Error();
			const status = devices.network ? await devices.status() : { running: false, legacy: false };
			sharing = status.running;
			legacy = status.legacy;
		} catch {
			failure = 'load';
		} finally {
			busy = false;
		}
	}

	function open(next: DeviceAction, device?: Device) {
		inviting = '';
		selected = device;
		action = next;
	}

	$effect(() => {
		if (!invites.length || busy || failure === 'load') return;
		const joined = trusted.find((d) => invites.includes(d.user_id));
		if (joined && (!action || (action === 'invite' && inviting === joined.user_id))) {
			invites = invites.filter((id) => id !== joined.user_id);

			open('host', joined);
			return;
		}
		let timer: ReturnType<typeof setTimeout>;
		let active = true;
		async function poll() {
			await devices.load();
			if (active) timer = setTimeout(poll, 3000);
		}
		timer = setTimeout(poll, 3000);
		return () => {
			active = false;
			clearTimeout(timer);
		};
	});

	async function start() {
		busy = true;
		failure = undefined;
		try {
			const status = await devices.share();
			legacy = status.legacy;
			sharing = status.running;
		} catch {
			failure = 'start';
		} finally {
			busy = false;
		}
	}

	async function confirm() {
		const stop = action === 'stop';
		action = undefined;
		busy = true;
		failure = undefined;
		failedRevoke = '';
		try {
			if (stop) {
				await devices.stop();
				sharing = false;
			} else if (selected) {
				const id = selected.user_id;
				if ('expires_at' in selected) {
					await devices.refresh();
					if (trusted.some((d) => d.user_id === id)) return;
				}
				await devices.unlink(id);
				compute.revoked(id);
				peers = peers.filter((p) => p.user_id !== id);
				invites = invites.filter((d) => d !== id);
				delete synced[id];
				delete failedSync[id];
			}
		} catch {
			if (stop) failure = 'stop';
			else if (selected) failedRevoke = selected.user_id;
		} finally {
			busy = false;
		}
	}

	const previewExpired = $derived(!!preview && preview.expires_at * 1000 <= now);

	async function receive() {
		if (
			verifying ||
			busy ||
			checking ||
			previewExpired ||
			tokenError ||
			!token.trim() ||
			(inventory !== 'unsupported' && !preview)
		)
			return;
		verifying = true;
		tokenError = '';
		try {
			const did = await devices.join(token.trim(), account, preview);
			token = '';
			if (!did) {
				await refreshPeers();
				return;
			}
			open('receiver', trusted.find((d) => d.user_id === did) ?? { user_id: did, username: null });
		} catch (err) {
			tokenError =
				err instanceof Error && err.message === 'Invalid pairing token'
					? 'Invalid token. Paste the full token and try again.'
					: 'Couldn’t finish pairing. Check both devices and try again.';
		} finally {
			verifying = false;
		}
	}

	async function paste() {
		try {
			const value = (await navigator.clipboard.readText()).trim();
			if (token.trim() === value) retry++;
			token = value;
			tokenError = '';
		} catch {
			tokenError = 'Couldn’t read the clipboard. Paste the token manually.';
		}
	}

	async function sync(device: Device) {
		const id = device.user_id;
		failedSync[id] = false;
		try {
			await devices.sync(device);
			synced[id] = Date.now();
		} catch {
			failedSync[id] = true;
		}
	}

	function lastSync(time: number, synced?: number) {
		if (!synced) return 'Linked';
		const minutes = Math.floor((time - synced) / 60000);
		if (minutes < 1) return 'Last synced just now';
		const unit = minutes < 60 ? 'minute' : minutes < 1440 ? 'hour' : 'day';
		return (
			'Last synced ' +
			new Intl.RelativeTimeFormat('en').format(
				-Math.floor(minutes / (unit === 'day' ? 1440 : unit === 'hour' ? 60 : 1)),
				unit
			)
		);
	}

	function previewDuration(ms: number) {
		const minutes = Math.ceil(ms / 60000);
		const rest = minutes % 60;
		return [
			duration(Math.floor(minutes / 60)),
			rest && rest + (rest === 1 ? ' minute' : ' minutes')
		]
			.filter(Boolean)
			.join(' ');
	}

	function cardKey(device: Device) {
		return 'direction' in device ? device.user_id + '-' + device.direction : device.user_id;
	}

	function remaining(ms: number) {
		const minutes = Math.ceil(ms / 60000);
		return minutes <= 0
			? 'Expired'
			: (minutes >= 60 ? Math.floor(minutes / 60) + ' h ' : '') + (minutes % 60) + ' m left';
	}

	async function view(id: string) {
		action = undefined;

		await tick();
		const card = cards.find((d) => d.user_id === id);
		document.getElementById('device-' + (card ? cardKey(card) : id))?.focus();
	}
</script>

<section class="devices" aria-label="Connect a Device">
	<div class="content">
		<header>
			<h1>Connect a Device</h1>
			<div class="sharing">
				<label class="row"
					>Share this device’s compute
					<input
						type="checkbox"
						role="switch"
						checked={sharing}
						disabled={busy || failure === 'load' || (legacy && !sharing)}
						onclick={(event) => {
							event.preventDefault();
							if (sharing) open('stop');
							else void start();
						}}
					/>
				</label>
				<p>
					{#if sharing}Paired devices can use this device’s compute while sharing is on.
					{:else if !busy && failure !== 'load'}Devices stay paired until their tokens expire. You
						can still sync chats.{/if}
				</p>
			</div>
		</header>
		{#if failure}
			<div class="row" role="alert">
				{{
					load: 'Couldn’t load device access. Try again.',
					start: 'Couldn’t turn on compute sharing. Try again.',
					stop: 'Couldn’t stop sharing. Compute sharing is still on.'
				}[failure]}
				<button
					class="plate"
					onclick={() =>
						failure === 'load' ? load() : failure === 'start' ? start() : open('stop')}
					>Retry</button
				>
			</div>
		{/if}
		<div class="row add">
			<div>
				<strong>Build a device network</strong>
				<p>Sync chats on demand and share compute with trusted devices.</p>
			</div>
			<button class="plate" disabled={busy || verifying} onclick={() => open('invite')}
				>Link device</button
			>
		</div>
		<div class="row add">
			<div>
				<strong>Share compute-only</strong>
				<p>Share compute for a limited time without sharing chats.</p>
			</div>
			<button
				class="plate"
				disabled={busy || verifying || inventory !== 'ready'}
				onclick={() => open('peer')}>Add device</button
			>
		</div>
		{#if inventory === 'unsupported'}<p>Update the Tiles daemon to manage compute-only devices.</p>
		{:else if inventory === 'failed'}<div class="row" role="alert">
				Couldn’t load compute-only devices.<button class="plate" onclick={refreshPeers}
					>Retry</button
				>
			</div>{/if}
		<div class="receive">
			<label for="receive-token">Receive a token</label>
			<div class="device-field">
				<Icon name="key" />
				<input
					id="receive-token"
					placeholder="Enter or paste a token"
					autocomplete="off"
					spellcheck="false"
					class:mono={token}
					bind:value={token}
					disabled={verifying}
					onfocus={() => (focused = true)}
					onblur={() => (focused = false)}
					oninput={() => (tokenError = '')}
					onkeydown={(e) => {
						if (e.key === 'Enter') void receive();
					}}
				/>
				{#if token.trim() && !tokenError}<button
						class="plate"
						disabled={verifying ||
							busy ||
							checking ||
							previewExpired ||
							(inventory !== 'unsupported' && !preview)}
						onclick={receive}>{verifying ? 'Verifying…' : 'Verify'}</button
					>
				{:else}<button class="plate" onclick={paste}
						>{#if tokenError}Paste again{:else}<Icon name="paste" />Paste{/if}</button
					>{/if}
			</div>
			{#if tokenError}<div class="row" role="alert">
					{tokenError}<button
						onclick={() => {
							token = '';
							tokenError = '';
						}}>Clear</button
					>
				</div>
			{:else if token.trim() || focused}<p>
					{#if !token.trim()}Paste a token for trusted or compute-only access.
					{:else if checking}Checking token…
					{:else if previewExpired}Token expired. Ask for a new one.
					{:else if preview?.access_type === 'compute_only'}Verify for {previewDuration(
							preview.expires_at * 1000 - now
						)} of compute-only access. Chats stay private.
					{:else if preview || inventory === 'unsupported'}Select Verify to pair this trusted
						device.{/if}
				</p>{/if}
		</div>
		<hr />
		<div class="cards">
			<h2 class="mono-label">Devices</h2>
			{#each cards as device (cardKey(device))}
				{@const id = device.user_id}
				{@const peer = 'expires_at' in device ? (device as Peer) : null}
				{@const expiry = peer ? peer.expires_at * 1000 : 0}
				{@const expired = expiry <= now}
				{@const syncing = devices.syncing.has(id)}
				{@const reciprocal =
					peer && peers.some((p) => p.user_id === id && p.direction !== peer.direction)}
				<article id={'device-' + cardKey(device)} tabindex="-1">
					<div class="identity">
						<img src={peer ? tablet : laptop} width="48" height="39" alt="" />
						<div class="details">
							<button class="name" title="Rename device" onclick={() => open('rename', device)}
								>{deviceName(device)}</button
							>
							<div class="mono-label identifier" title={id}>
								{peer ? 'Compute-only' : 'Trusted'} <span>·</span>
								{shortId(id)}
								{#if peer && reciprocal}<span>·</span>
									{peer.direction === 'incoming' ? 'Using their compute' : 'Sharing yours'}{/if}
							</div>
						</div>
						{#if peer}<span class="mono-label live" class:expired>{remaining(expiry - now)}</span
							>{/if}
					</div>
					<div class="row actions">
						{#if peer}
							<p>
								{expired ? 'Access ended' : 'Expires'}
								{date
									.format(expiry)
									.replace(', ', ' at ')
									.replace(/(am|pm)$/, (m) => m.toUpperCase())}
							</p>
						{:else}
							<p class:failed={failedSync[id]} aria-live="polite">
								{syncing
									? 'Syncing chats…'
									: failedSync[id]
										? 'Chat sync failed.'
										: lastSync(now, synced[id])}
							</p>
							<button class="plate" disabled={busy || syncing} onclick={() => sync(device)}
								><Icon name="reset" />{syncing
									? 'Syncing'
									: failedSync[id]
										? 'Retry'
										: 'Sync chats'}</button
							>
						{/if}
						{#if peer && expired && peer.direction === 'outgoing'}
							<button
								class="plate"
								disabled={busy || inventory !== 'ready'}
								onclick={() => open('peer', device)}>Pair again</button
							>
						{:else}
							<button
								class="plate"
								disabled={busy || syncing}
								onclick={() => open('revoke', device)}>Revoke access</button
							>
						{/if}
					</div>
					{#if failedRevoke === id}
						<div class="row" role="alert">
							{peer
								? 'Couldn’t revoke compute access. Try again.'
								: 'Couldn’t revoke access. The device is still linked.'}<button
								class="plate"
								onclick={() => open('revoke', device)}>Retry</button
							>
						</div>
					{/if}
				</article>
			{:else}
				{#if !busy && failure !== 'load' && inventory !== 'failed' && (!pending.length || action === 'invite')}
					<p class="empty"><Icon name="device" />No devices paired yet.</p>
				{/if}
			{/each}
			{#if action !== 'invite'}
				{#each pending as id (id)}
					<div class="row" id={'device-' + id} tabindex="-1">
						<p title={id}>
							{failedRevoke === id
								? 'Couldn’t revoke access. Try again.'
								: 'Waiting for verification'} · {shortId(id)}
						</p>
						<button
							class="plate"
							disabled={busy}
							onclick={() => open('revoke', { user_id: id, username: null })}>Revoke access</button
						>
					</div>
				{/each}
			{/if}
		</div>
	</div>
	{#if action}
		{#key action}
			<DeviceDialog
				{action}
				{selected}
				{account}
				{peers}
				{pending}
				onclose={() => (action = undefined)}
				onconfirm={confirm}
				onview={view}
				oninvite={(id) => {
					inviting = id;
					invites.push(id);
				}}
				onshare={refreshPeers}
			/>
		{/key}
	{/if}
</section>

<style>
	.devices {
		flex: 1;
		min-height: 0;
		overflow: auto;
		overscroll-behavior: contain;
		padding: 0 32px;
	}
	.content,
	header,
	.cards,
	article,
	.receive,
	.sharing,
	.details {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}
	.content {
		max-width: var(--thread);
		margin: auto;
		padding-block: 24px;
		gap: 16px;
	}
	header {
		gap: 16px;
	}
	.cards,
	article {
		gap: 12px;
	}
	h1,
	.name {
		font: 600 16px/24px var(--font-ui);
		text-align: left;
		overflow-wrap: anywhere;
	}
	label,
	strong {
		font-weight: 600;
	}
	p,
	.mono-label {
		color: var(--slate);
	}
	.row,
	.identity,
	.empty,
	.identifier {
		display: flex;
		align-items: center;
		gap: 16px;
	}
	.row {
		justify-content: space-between;
	}
	.sharing,
	.receive {
		gap: 8px;
	}
	.sharing {
		padding-bottom: 8px;
		border-bottom: 1px solid var(--rule);
	}
	.sharing label {
		min-height: 30px;
	}
	.add {
		padding-block: 4px;
	}
	.add p {
		margin-top: 4px;
	}
	.add button {
		min-width: 98px;
	}
	hr {
		border: none;
		background: var(--rule);
		height: 1px;
	}
	.empty {
		min-height: 30px;
	}
	article {
		background: var(--steel);
		padding: 16px 20px;
		clip-path: var(--cut-right);
	}
	article .plate {
		background: var(--lift);
	}
	article .plate:hover:not(:disabled) {
		background: var(--edge);
	}
	.actions {
		gap: 12px;
		border-top: 1px solid var(--rule);
		padding-top: 12px;
		flex-wrap: wrap;
		justify-content: flex-end;
	}
	.actions p {
		margin-right: auto;
	}
	.identity img {
		mix-blend-mode: lighten;
	}
	.expired {
		color: var(--warning);
	}
	.devices :global(.device-field .plate:has(svg)) {
		min-width: 90px;
	}
	.details {
		gap: 4px;
		flex: 1;
		min-width: 0;
	}
	.identifier {
		gap: 12px;
		flex-wrap: wrap;
		row-gap: 4px;
	}
	.live:not(.expired) {
		color: var(--signal);
	}
	.failed,
	[role='alert'] {
		color: var(--alert);
	}
	.receive [role='alert'] {
		font-size: 12px;
		min-height: 38px;
	}
	.receive [role='alert'] button {
		color: var(--bone);
		font-size: 14px;
		padding: 8px 12px;
	}
	.devices :global(.device-field) {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 0 16px;
		min-height: 56px;
		position: relative;
		clip-path: var(--cut-right);
		background: var(--panel);
		color: var(--slate);
	}
	.devices :global(.device-field:focus-within)::before {
		content: '';
		position: absolute;
		background: var(--signal);
		left: 0;
		top: 12px;
		bottom: 12px;
		width: 2px;
	}
	.devices :global(.device-field input) {
		background: none;
		border: 0;
		flex: 1;
		min-width: 0;
		width: 0;
		outline: 0;
		color: var(--bone);
	}
	.devices :global(.device-field input::placeholder) {
		color: var(--slate);
		opacity: 1;
	}
	.devices :global(.device-field input.mono) {
		font-size: 12px;
		letter-spacing: 0.04em;
	}
	@media (max-width: 600px) {
		.devices {
			padding-inline: 16px;
		}
		.identity,
		.actions {
			flex-wrap: wrap;
			gap: 12px;
		}
		.details {
			flex-basis: calc(100% - 60px);
		}
		article {
			padding: 16px;
		}
		.devices :global(.device-field) {
			gap: 8px;
			padding-inline: 10px;
		}
		.devices :global(.device-field .plate) {
			gap: 6px;
			padding-inline: 8px;
		}
	}
</style>
