<script module lang="ts">
	// the popup and settings share one browser sign-in
	let signIn = $state<AbortController | null>(null);
	let error = $state('');
</script>

<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { ApiError } from '#lib/api.ts';
	import { licenseStatus } from '#lib/license.ts';
	import Icon from './Icon.svelte';
	import Info from './Info.svelte';
	import { toasts } from '#lib/state/toasts.svelte.ts';
	import { tiles } from '#lib/state/tiles.svelte.ts';
	// shared with the menu bar panel
	import { accountInfo } from '#panel/lib/accounts.ts';

	let {
		onpage,
		children,
		onaccount
	}: {
		onpage?: (page: 'Plans' | 'License') => void;
		children?: Snippet;
		onaccount?: () => void;
	} = $props();
	let retry = $state(0);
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
				class="plate primary"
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

{#snippet plan(
	kind: 'free' | 'active' | 'error',
	title: string,
	detail: string,
	action?: string,
	click?: () => void
)}
	<div class="plan" class:compact={kind === 'free' || (kind === 'error' && !action)}>
		{#if kind !== 'error'}<Icon name="heart" />{/if}
		<div class="details">
			<b>{title}</b>
			<p class="muted">{detail}</p>
		</div>
		{#if action}
			<button class="plate" class:mono-label={kind === 'free'} onclick={click}>{action}</button>
		{:else if kind === 'active'}
			<span class="mono-label muted">Active</span>
		{/if}
	</div>
{/snippet}

{#if children && account}
	<div class="inline">
		<section>
			<h2 class="mono-label muted">Tiles Account <Info text={accountInfo.tiles} /></h2>
			{@render identity(account.nickname, account.id, 'Tiles')}
		</section>
		{@render settings()}
	</div>
{/if}

{#snippet settings()}
	{#if onpage}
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
					<label for="settings-handle">Atmosphere handle</label>
					<input
						class="field mono"
						id="settings-handle"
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
		{#key retry}
			{#await licenseStatus()}
				<p class="muted" role="status">Checking your plan…</p>
			{:then status}
				<section>
					<h2 class="mono-label muted">{status === 'free' ? 'Upgrade Tiles' : 'Tiles plan'}</h2>
					{#if status === 'free'}
						{@render plan(
							status,
							'Early Supporter Plans',
							'Get special pricing and support Tiles’ development.',
							'View plans',
							() => onpage('Plans')
						)}
					{:else if status === 'active'}
						{@render plan(
							status,
							'Early Supporter',
							'Your Tiles upgrade is active on this account.'
						)}
					{:else}
						{@render plan(
							'error',
							'License revoked',
							'This license is no longer active.',
							'Enter license key',
							() => onpage('License')
						)}
					{/if}
				</section>
				{#if status === 'free'}
					<div class="upgrade">
						<b>Activate Tiles Upgrade</b><button class="plate" onclick={() => onpage('License')}
							>Enter license key</button
						>
					</div>
				{/if}
			{:catch err}
				<section>
					<h2 class="mono-label muted">Tiles plan</h2>
					{#if err instanceof ApiError && err.status === 404 && err.reason !== 'device_unavailable'}
						{@render plan(
							'error',
							'Update Tiles',
							'This version of the daemon doesn’t support licensing.'
						)}
					{:else}
						{@render plan(
							'error',
							'Couldn’t check your plan',
							'Your license status is unavailable.',
							'Try again',
							() => retry++
						)}
					{/if}
				</section>
			{/await}
		{/key}
		<footer>{@render children?.()}</footer>
	{:else}
		{@render children?.()}
	{/if}
{/snippet}

{#if !children && account}
	<div class="account-trigger">
		<button class="cell badge" onclick={onaccount} aria-label="Account settings">{initial}</button>
		<span class="control-tip right" aria-hidden="true">Account</span>
	</div>
{/if}

<style>
	.plan,
	.upgrade {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--space-12);
		padding: var(--space-16);
	}
	.plan {
		background: var(--steel);
		clip-path: var(--cut-right);
	}
	.plan .details {
		flex-basis: 180px;
	}
	.plan p {
		font-size: var(--fs-body);
		line-height: var(--lh-small);
	}
	.plan button {
		background: var(--lift);
	}
	.plan button:hover {
		background: var(--edge);
	}
	.compact {
		padding-block: var(--space-12);
	}
	.compact :global(svg) {
		color: var(--signal);
	}
	.plan span {
		display: flex;
		align-items: center;
		gap: var(--space-8);
		padding: 4px 8px;
		background: var(--void);
	}
	.plan span::before {
		content: '';
		width: 8px;
		height: 8px;
		background: var(--signal);
	}
	.upgrade {
		justify-content: space-between;
		padding-inline: 0;
		border-bottom: 1px solid var(--rule);
	}
	.upgrade button {
		padding: 12px 16px;
	}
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
	.identity .cell,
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
		gap: var(--space-24);
		margin-top: 2px;
	}
	.identifier input {
		font: 500 var(--fs-label)/var(--lh-label) var(--font-mono);
		color: var(--slate);
		letter-spacing: var(--tracking-chip);
		border: 0;
		background: transparent;
		min-width: 0;
		field-sizing: content;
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
		padding-bottom: var(--space-24);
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
