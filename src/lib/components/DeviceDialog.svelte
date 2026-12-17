<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import Icon from './Icon.svelte';
	import network from '#lib/assets/network.png';
	import compute from '#lib/assets/compute.png';
	import {
		devices,
		deviceName,
		duration,
		type Peer,
		type DeviceAction
	} from '#lib/state/devices.svelte.ts';
	import type { Device } from '#lib/types.ts';

	let {
		action,
		selected,
		account,
		peers,
		pending,
		onclose,
		onconfirm,
		oninvite,
		onshare,
		onview
	}: {
		action: DeviceAction;
		selected?: Device;
		account: string;
		peers: Peer[];
		pending: string[];
		onclose: () => void;
		onconfirm: () => void;
		oninvite: (id: string) => void;
		onshare: () => Promise<void>;
		onview: (id: string) => void;
	} = $props();

	let dialog: HTMLDialogElement;
	const peer = $derived(action === 'peer');
	const revokingPeer = $derived(selected && 'expires_at' in selected);
	let step = $state<'did' | 'token' | 'name' | 'confirm'>(
		untrack(() => {
			if (action === 'stop' || action === 'revoke') return 'confirm';
			return selected ? 'name' : 'did';
		})
	);
	let did = $state(untrack(() => selected?.user_id ?? ''));
	let nickname = $state(untrack(() => selected?.username ?? ''));
	let token = $state('');
	let pasted = $state(false);
	let copied = $state(false);
	let busy = $state(false);
	let error = $state('');
	let duplicate = $state('');
	let limit = $state('1 day');
	let days = $state<number | undefined>(0);
	let hours = $state<number | undefined>(0);
	let touched = $state(false);
	const custom = $derived(limit === 'Custom');
	const total = $derived(custom ? (days ?? 0) * 24 + (hours ?? 0) : limit === '1 hour' ? 1 : 24);
	const invalidTime = $derived(
		custom &&
			(!Number.isInteger(days ?? 0) ||
				!Number.isInteger(hours ?? 0) ||
				(days ?? 0) < 0 ||
				(hours ?? 0) < 0 ||
				total <= 0 ||
				!Number.isSafeInteger(total * 3600000) ||
				!Number.isSafeInteger(Date.now() + total * 3600000))
	);
	const name = $derived(nickname.trim());
	const conflict = $derived(
		[...devices.list, ...peers].some(
			(d) => d.user_id !== did && d.username?.toLowerCase() === name.toLowerCase()
		)
	);
	const duplicateName = 'Nickname already in use. Choose another.';

	onMount(() => dialog.showModal());
	$effect(() => {
		if (step === 'name' || step === 'did') dialog.querySelector('input')?.focus();
	});

	async function paste() {
		try {
			did = (await navigator.clipboard.readText()).trim();
			pasted = !!did;
			error = duplicate = '';
		} catch {
			error = 'Couldn’t read the clipboard. Paste the DID manually.';
		}
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(token);
			copied = true;
			error = '';
		} catch {
			error = 'Couldn’t copy the token. Try again.';
		}
	}

	function checkDid() {
		did = did.trim();
		if (did === account) return 'That’s this device’s DID. Use the other device’s DID.';
		if (!/^did:key:z6Mk[1-9A-HJ-NP-Za-km-z]{44}$/.test(did))
			return 'Invalid Tiles DID. Use the DID under Tiles account.';
		if (devices.list.some((d) => d.user_id === did) || pending.includes(did)) {
			duplicate = 'View device';
			return 'This device is already paired.';
		}
		const existing = peers.find((p) => p.user_id === did);
		if (peers.some((p) => p.user_id === did && p.expires_at * 1000 > Date.now())) {
			duplicate = 'View device';
			return 'This device is already paired.';
		}
		if (existing && peer) nickname = existing.username ?? '';
		return '';
	}

	async function submit() {
		if (busy) return;
		if (step === 'confirm') return onconfirm();
		if (step === 'token') return copied && onclose();
		if (duplicate) return onview(did);
		busy = true;
		error = '';
		try {
			if (step === 'did') {
				error = checkDid();
				if (error) return;
				if (peer) step = 'name';
				else {
					token = await devices.invite(did);
					oninvite(did);
					step = 'token';
				}
			} else if (step === 'name') {
				if (!name || conflict) return;
				if (peer) {
					touched = true;
					if (invalidTime) return;
					token = await devices.grant(did, total, name);
					step = 'token';
					await onshare();
				} else {
					await devices.rename(did, name);
					if (revokingPeer) await onshare();
					onclose();
				}
			}
		} catch (err) {
			if (peer && step === 'name') error = 'Couldn’t generate a token. Try again.';
			else if (step === 'did')
				error = 'Couldn’t create a token. Check the Tiles DID and try again.';
			else
				error =
					err instanceof Error && /unique|nickname|already/i.test(err.message)
						? duplicateName
						: 'Couldn’t save the nickname. Try again.';
		} finally {
			busy = false;
		}
	}
</script>

<dialog
	class="confirmation device-dialog"
	bind:this={dialog}
	aria-labelledby="device-heading"
	oncancel={(e) => {
		if (busy) e.preventDefault();
	}}
	{onclose}
>
	<form
		onsubmit={(e) => {
			e.preventDefault();
			void submit();
		}}
	>
		{#if step === 'confirm'}
			{#if action === 'stop'}
				<header>
					<h3 id="device-heading">Stop sharing compute?</h3>
					<p>
						This stops tasks other devices are running here. Devices stay paired until their tokens
						expire. Trusted devices can still sync chats.
					</p>
				</header>
			{:else if selected}
				<header>
					<h3 id="device-heading">Revoke access for {deviceName(selected)}?</h3>
					<p>
						{#if revokingPeer}{#if peers.filter((p) => p.user_id === selected.user_id).length > 1}This
								revokes compute access in both directions.{:else}This blocks new compute
								connections.{/if} An active task may continue until its time limit.
						{:else if devices.list.length > 1}This ends compute access and chat sync for this
							device. {devices.list.length === 2
								? 'Your other device stays paired.'
								: 'Your other devices stay paired.'}
						{:else}This ends compute access and chat sync. Pair the device again to reconnect.{/if}
					</p>
				</header>
			{/if}
		{:else if step === 'did'}
			<img src={peer ? compute : network} alt="" />
			<header>
				<h3 id="device-heading">{peer ? 'Share compute-only' : 'Link a trusted device'}</h3>
				<p>Find the other device’s DID in Settings → Account → Tiles account.</p>
			</header>
			<div class="group">
				<label class="mono-label" for="device-did">Tiles DID</label>
				<div class="device-field">
					<Icon name="device" />
					<input
						id="device-did"
						placeholder="Enter or paste the Tiles DID"
						autocomplete="off"
						spellcheck="false"
						class:mono={did}
						bind:value={did}
						disabled={busy}
						oninput={() => {
							error = duplicate = '';
							pasted = false;
						}}
					/>
					<button class="plate" type="button" onclick={paste} disabled={busy}
						><Icon name={pasted ? 'check' : 'paste'} />{pasted ? 'Pasted' : 'Paste'}</button
					>
				</div>
				{#if error}<span role="alert" class="error">{error}</span>{/if}
			</div>
		{:else if step === 'token'}
			<header>
				<h3 id="device-heading">
					{copied ? 'Token copied' : 'Send the pairing token'}
				</h3>
				<p>
					{#if peer}
						{#if copied}Send the token privately to {name}. It needs the token to verify the pairing
							and use your compute for {duration(total)}.
						{:else}Send this token privately to {name}. It must verify the token for {duration(
								total
							)} of compute-only access.{/if}
					{:else if copied}Send the token privately to the receiving device. You won’t see it here
						again after you select Done.
					{:else}Copy this token and send it privately to the receiving device. If you lose it,
						start pairing again.{/if}
				</p>
			</header>
			<div class="group">
				<label class="mono-label" for="send-token">Token</label>
				<div class="device-field">
					<Icon name="key" /><input
						id="send-token"
						class="mono"
						readonly
						value={token}
						onclick={(e) => e.currentTarget.select()}
					/>
					<button class="plate" type="button" onclick={copy}
						><Icon name={copied ? 'check' : 'copy'} />{copied ? 'Copied' : 'Copy'}</button
					>
				</div>
				{#if error}<span role="alert" class="error">{error}</span>{/if}
			</div>
			<div class="instructions">
				<div class="mono-label">On the receiving device</div>
				Open Connect a Device, paste the token and select Verify.
			</div>
		{:else if step === 'name'}
			<header>
				<h3 id="device-heading">
					{peer
						? 'Set up compute sharing'
						: action === 'host'
							? 'Name the receiving device'
							: action === 'receiver'
								? 'Name your trusted device'
								: 'Rename device'}
				</h3>
				<p>
					{action === 'receiver'
						? 'You’re connected. Choose a unique nickname for the host.'
						: action === 'host'
							? 'The device verified your token. Choose a unique nickname for it.'
							: peer
								? 'Name the device and choose how long it can use your compute. Chats stay private.'
								: 'Give the device a unique nickname.'}
				</p>
			</header>
			<div class="group">
				<label class="mono-label" for="device-name">Device nickname</label>
				<div class="device-field">
					<Icon name="edit" />
					<input
						id="device-name"
						placeholder="Enter a nickname"
						autocomplete="off"
						bind:value={nickname}
						disabled={busy}
						oninput={() => (error = '')}
					/>
				</div>
				{#if conflict || error}<span class="error" role="alert"
						>{conflict ? duplicateName : error}</span
					>{/if}
			</div>
			{#if peer}
				<div class="group">
					<div class="mono-label">Time limit</div>
					<div class="options">
						{#each ['1 hour', '1 day', 'Custom'] as option}
							<button
								class="plate"
								class:ghost={limit !== option}
								type="button"
								aria-pressed={limit === option}
								onclick={async () => {
									limit = option;
									touched = false;
									await tick();
									if (custom) dialog.querySelector<HTMLInputElement>('#days')?.focus();
								}}>{option}</button
							>
						{/each}
					</div>
					{#if custom}
						<div class="custom">
							<label
								><input
									id="days"
									type="number"
									min="0"
									bind:value={days}
									oninput={() => (touched = true)}
								/>days</label
							>
							<label
								><input
									type="number"
									min="0"
									bind:value={hours}
									oninput={() => (touched = true)}
								/>hours</label
							>
						</div>
						{#if invalidTime && touched}<span class="error" role="alert"
								>Enter a duration greater than zero.</span
							>{/if}
					{/if}
				</div>
			{/if}
		{/if}
		<footer>
			{#if step === 'did' || step === 'confirm' || (step === 'name' && (peer || action === 'rename')) || (step === 'token' && !copied)}
				<button type="button" class="plate ghost" disabled={busy} onclick={onclose}>Cancel</button>
			{/if}
			<button
				class="plate"
				type="submit"
				disabled={busy ||
					(step === 'did' && !did.trim()) ||
					(step === 'name' && (!name || conflict || invalidTime)) ||
					(step === 'token' && !copied)}
			>
				{#if step === 'confirm'}{action === 'stop' ? 'Stop sharing' : 'Revoke access'}
				{:else if step === 'did'}{duplicate || 'Verify'}
				{:else if step === 'name' && peer}{error ? 'Retry' : 'Generate token'}
				{:else}Done{/if}
			</button>
		</footer>
	</form>
</dialog>

<style>
	dialog.device-dialog {
		width: min(520px, calc(100% - 32px));
		padding: 23px;
		overflow: auto;
	}
	form,
	.group,
	.instructions {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 20px;
	}
	img {
		display: block;
		width: 100%;
	}
	.group {
		gap: 8px;
	}
	.instructions {
		gap: 4px;
	}
	.mono-label,
	.custom {
		color: var(--slate);
	}
	footer,
	.options,
	.custom,
	.custom label {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	footer {
		justify-content: flex-end;
	}
	.custom {
		gap: 24px;
		margin-top: 4px;
	}
	.custom label {
		gap: 12px;
	}
	.custom input {
		appearance: textfield;
		width: 40px;
		height: 38px;
		text-align: center;
		background: var(--panel);
		clip-path: var(--cut-right);
		border: none;
		outline: 0;
		color: var(--bone);
	}
	.custom input:focus {
		box-shadow: inset 2px 0 var(--signal);
	}
	.custom input::-webkit-inner-spin-button,
	.custom input::-webkit-outer-spin-button {
		appearance: none;
	}
	@media (max-width: 480px) {
		dialog.device-dialog {
			padding: 16px;
		}
		.options {
			gap: 0;
		}
	}
</style>
