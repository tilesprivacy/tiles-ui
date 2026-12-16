<script module lang="ts">
	// the popup and settings share one browser sign-in
	let signIn = $state<AbortController | null>(null);
	let error = $state('');
</script>

<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import Info from './Info.svelte';
	import { toasts } from '#lib/state/toasts.svelte.ts';
	import { tiles } from '#lib/state/tiles.svelte.ts';
	// shared with the menu bar panel
	import { accountInfo } from '#panel/lib/accounts.ts';

	let {
		inline = false,
		children,
		onaccount
	}: {
		inline?: boolean;
		children?: Snippet;
		onaccount?: () => void;
	} = $props();
	let handle = $state('');
	let editing = $state(false);
	let confirmSignOut = $state<HTMLDialogElement>();
	let signingOut = $state(false);
	let field = $state<HTMLInputElement>();
	const account = $derived(tiles.account);
	const initial = $derived(account?.nickname.charAt(0).toUpperCase() ?? '?');

	async function copy(id: string) {
		try {
			await navigator.clipboard.writeText(id);
			toasts.show('Account ID copied');
		} catch {
			toasts.show('Select the account ID to copy it manually.');
		}
	}

	async function connect() {
		if (signIn || !handle.trim()) return;
		const tab = window.open('', '_blank');
		signIn = new AbortController();
		error = '';
		try {
			await tiles.signIn(handle, tab, signIn.signal);
			if (tiles.atproto) {
				editing = false;
				handle = '';
				toasts.show(`Signed in as ${tiles.atproto.handle}`);
			}
		} catch (err) {
			if (!signIn.signal.aborted) error = (err as Error).message;
		}
		if (!tiles.atproto) tab?.close();
		signIn = null;
	}

	async function signOut() {
		if (signingOut) return;
		confirmSignOut?.close();
		signingOut = true;
		try {
			await tiles.signOut();
			editing = false;
			error = '';
		} catch (err) {
			toasts.show((err as Error).message);
		} finally {
			signingOut = false;
		}
	}
</script>

{#snippet identity(name: string, id: string, label: string)}
	<div class="card identity">
		<span class="cell">{name.replace(/^@/, '').charAt(0).toUpperCase()}</span>
		<div class="details">
			<b>{name}</b>
			<div class="identifier">
				<input
					readonly
					aria-label="{label} account ID"
					title={id}
					value={id}
					onfocus={(e) => e.currentTarget.select()}
				/>
				<button class="copy" aria-label="Copy {label} account ID" onclick={() => copy(id)}
					><Icon name="copy" /></button
				>
			</div>
		</div>
		{#if label === 'Atmosphere'}
			<button
				class="plate"
				disabled={signingOut}
				aria-label="Sign out of Atmosphere"
				onclick={(e) => {
					e.currentTarget.focus();
					confirmSignOut?.showModal();
				}}>Sign out</button
			>
		{/if}
	</div>
{/snippet}

{#snippet accounts()}
	{#if account}
		<section>
			<h2 class="mono-label muted">Tiles Account <Info text={accountInfo.tiles} /></h2>
			{@render identity(account.nickname, account.id, 'Tiles')}
		</section>
		<section>
			<h2 class="mono-label muted">Atmosphere Account <Info text={accountInfo.atmosphere} /></h2>
			{#if tiles.atproto}
				{@render identity('@' + tiles.atproto.handle, tiles.atproto.did, 'Atmosphere')}
				<dialog
					class="confirmation"
					bind:this={confirmSignOut}
					aria-labelledby="sign-out-title"
					aria-describedby="sign-out-details"
				>
					<h3 id="sign-out-title">Sign out of Atmosphere?</h3>
					<p id="sign-out-details">
						Your Tiles account and local chats will stay on this device. You’ll need to reconnect to
						share a chat.
					</p>
					<div>
						<button class="plate ghost" onclick={() => confirmSignOut?.close()}>Cancel</button>
						<button class="plate" onclick={signOut}>Sign out</button>
					</div>
				</dialog>
			{:else if signIn}
				<div class="card pending" role="status">
					<span class="spin"></span>
					{tiles.authorizing ? 'Waiting for your browser…' : 'Getting the sign-in page ready…'}
					<button class="plate" onclick={() => signIn?.abort()}>Cancel</button>
				</div>
			{:else if editing}
				<form
					class="card"
					onsubmit={(event) => {
						event.preventDefault();
						connect();
					}}
				>
					<label for={inline ? 'settings-handle' : 'popup-handle'}>Atmosphere handle</label>
					<input
						class="field mono"
						id={inline ? 'settings-handle' : 'popup-handle'}
						bind:this={field}
						bind:value={handle}
						oninput={() => (error = '')}
						placeholder="alice.bsky.social"
						spellcheck="false"
						autocapitalize="off"
					/>
					{#if error}
						<div role="alert">
							<b class="error">Couldn’t connect to Atmosphere</b>
							<p class="muted">Check your handle and internet connection, then try again.</p>
						</div>
					{/if}
					<div class="buttons">
						<button
							class="plate ghost"
							type="button"
							onclick={() => {
								editing = false;
								error = '';
							}}>Cancel</button
						>
						<button class="plate primary" disabled={!handle.trim()}
							>{error ? 'Try again' : 'Connect'}</button
						>
					</div>
				</form>
			{:else}
				<div class="card">
					<b>Not connected</b>
					<div class="connect">
						<p class="muted">Connect your Atmosphere account to publish and share chats.</p>
						<button
							class="plate"
							onclick={async () => {
								editing = true;
								await tick();
								field?.focus();
							}}
						>
							<Icon name="connect" />Connect Atmosphere
						</button>
					</div>
				</div>
			{/if}
		</section>
		<footer>
			{@render children?.()}
		</footer>
	{/if}
{/snippet}

{#if inline}
	<div class="inline">{@render accounts()}</div>
{:else if account}
	<div class="account-trigger">
		<button class="cell badge" onclick={onaccount} aria-label="Account settings">{initial}</button>
		<span class="control-tip right" aria-hidden="true">Account</span>
	</div>
{/if}

<style>
	.account-trigger {
		position: relative;
		display: flex;
		justify-content: center;
	}
	.cell {
		display: grid;
		place-items: center;
		flex: none;
		width: 40px;
		height: 36px;
		background: var(--steel);
		clip-path: var(--cut-right);
	}
	.badge {
		transition:
			background-color var(--dur-state),
			color var(--dur-state);
	}
	.badge:hover {
		background: var(--lift);
	}
	.badge:active {
		background: var(--lift);
		color: var(--signal);
	}
	.badge:focus-visible {
		outline-offset: -2px;
	}
	@media (any-hover: hover) {
		.badge:hover + .control-tip {
			visibility: visible;
			opacity: 1;
			transition-delay: 250ms;
		}
	}
	:global(:root:not([data-input='pointer'])) .badge:focus-visible + .control-tip {
		visibility: visible;
		opacity: 1;
	}
	.inline,
	section,
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-16);
	}
	.inline {
		gap: var(--space-24);
	}
	section {
		position: relative;
		gap: var(--space-8);
	}
	h2,
	.identity,
	.identifier,
	footer,
	.pending,
	.connect,
	.buttons {
		display: flex;
		align-items: center;
		gap: var(--space-8);
	}
	.copy {
		display: grid;
		place-items: center;
		color: var(--slate);
		flex: none;
		padding: var(--space-4);
		margin: -4px;
	}
	.copy:hover {
		color: var(--bone);
	}
	.card {
		padding: var(--space-12);
		background: var(--panel);
	}
	.identity {
		gap: var(--space-12);
	}
	.details {
		min-width: 0;
		flex: 1;
	}
	b,
	label {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.identifier {
		margin-top: 2px;
	}
	.identifier input {
		font: 500 var(--fs-label)/var(--lh-label) var(--font-mono);
		color: var(--slate);
		letter-spacing: var(--tracking-chip);
		border: 0;
		background: transparent;
		min-width: 0;
		flex: 1;
		text-overflow: ellipsis;
	}
	.connect,
	footer {
		justify-content: space-between;
	}
	.connect p {
		font-size: var(--fs-body);
		line-height: var(--lh-small);
		flex: 1 1 156px;
	}
	.plate {
		border: 0;
	}
	.connect,
	footer,
	.pending,
	.buttons {
		flex-wrap: wrap;
	}
	.buttons {
		justify-content: flex-end;
	}
	.pending .plate {
		margin-left: auto;
	}
	form {
		gap: var(--space-8);
	}
	.field {
		min-width: 0;
		background: var(--steel);
	}
	footer {
		padding-top: var(--space-12);
		box-shadow: inset 0 1px var(--rule);
	}
	.inline footer {
		padding-block: var(--space-24);
	}
	@media (max-width: 480px) {
		.connect {
			margin-top: var(--space-8);
		}
		.connect .plate {
			width: 100%;
			justify-content: center;
		}
	}
</style>
