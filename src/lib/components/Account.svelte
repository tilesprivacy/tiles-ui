<script module lang="ts">
	// keep sign-in alive while switching settings pages
	let signIn = $state<AbortController | null>(null);
	let error = $state('');
</script>

<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { invoke } from '@tauri-apps/api/core';
	import { desktop } from '#lib/desktop.ts';
	import { api, ApiError } from '#lib/api.ts';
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

	let copied = $state('');
	$effect(() => {
		if (!copied) return;
		const timer = setTimeout(() => (copied = ''), 2500);
		return () => clearTimeout(timer);
	});

	async function dataPath() {
		try {
			return (await api<{ path: string }>('config/data/path')).path;
		} catch (err) {
			if (desktop()?.titlebar?.lights && err instanceof ApiError && err.status === 404)
				return invoke<string>('data_dir');
			throw err;
		}
	}

	async function reveal(path: string) {
		try {
			await invoke('reveal_path', { path });
		} catch {
			toasts.show('Couldn’t open the data folder.');
		}
	}

	async function copy(id: string) {
		try {
			await navigator.clipboard.writeText(id);
			copied = id;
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
					>{#if copied === id}<Icon name="check" /><span role="status">Copied</span>{:else}<Icon
							name="copy"
						/>{/if}</button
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
		{#if kind === 'free'}<Icon name="heart" />{/if}
		<div class="details">
			<div class="plan-name">
				<b>{title}</b>
				{#if kind === 'active'}<span class="mono-label">Active</span>{/if}
			</div>
			<p class="muted">{detail}</p>
		</div>
		{#if action}
			<button class="plate" class:mono-label={kind === 'free'} onclick={click}>{action}</button>
		{:else if kind === 'active'}
			<a
				class="plate"
				href="https://polar.sh/tilesprivacy/portal/"
				target="_blank"
				rel="noreferrer"
			>
				Manage subscription<Icon name="externalLink" />
			</a>
		{/if}
	</div>
{/snippet}

{#if (children || onpage) && account}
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
			<h2 class="mono-label muted">
				Atmosphere Account <Info
					text="You need a connected AT Protocol account to share private or public chat links."
				/>
			</h2>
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
						You’ll need to reconnect to share private or public links. Your Tiles account and chats
						will still be available.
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
			{:else if editing && error}
				<div class="card" role="alert">
					<b class="error">Couldn’t connect to Atmosphere</b>
					<div class="connect">
						<p class="muted">Check your internet connection and try again.</p>
						<button
							class="plate"
							onclick={async () => {
								error = '';
								await tick();
								field?.focus();
							}}
						>
							<Icon name="reset" />Try again
						</button>
					</div>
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
					<div class="buttons">
						<button
							class="plate ghost"
							type="button"
							onclick={() => {
								editing = false;
								error = '';
							}}>Cancel</button
						>
						<button class="plate primary" disabled={!handle.trim()}>Connect</button>
					</div>
				</form>
			{:else}
				<div class="card">
					<b>Not connected</b>
					<div class="connect">
						<p class="muted">Connect to share private or public chat links.</p>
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
						{@render plan(status, 'Tiles Plus', 'Activated with a license key.')}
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
		<section>
			<h2 class="mono-label muted">Local data folder</h2>
			{#await dataPath()}
				<p class="card muted">Locating data folder…</p>
			{:then path}
				<div class="card folder">
					<span title={path}>{path.replace(/^\/(?:Users|home)\/[^/]+(?=\/)/, '~')}</span>
					{#if desktop()}
						<button
							class="icon-button"
							aria-label="Open local data folder"
							onclick={() => reveal(path)}
						>
							<Icon name="externalLink" />
						</button>
					{/if}
				</div>
			{:catch}
				<p class="card muted">Couldn’t locate the data folder.</p>
			{/await}
		</section>
	{:else}
		{@render children?.()}
	{/if}
{/snippet}

{#if !children && !onpage && account}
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
	.plan .plate {
		background: var(--lift);
		text-decoration: none;
	}
	.plan .plate:hover {
		background: var(--edge);
	}
	.compact {
		padding-block: var(--space-12);
	}
	.compact :global(svg) {
		color: var(--signal);
	}
	.plan-name span {
		padding: 2px var(--space-8);
		border: 1px solid currentColor;
		color: var(--signal);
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
	.plan-name,
	.identity,
	.identifier,
	.pending,
	.connect,
	.buttons {
		display: flex;
		align-items: center;
		gap: var(--space-8);
	}
	.copy {
		display: flex;
		gap: var(--space-4);
		font-size: var(--fs-label);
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
	.connect {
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
	.folder {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 60px;
		font: 500 var(--fs-label)/var(--lh-label) var(--font-mono);
		overflow-wrap: anywhere;
		user-select: text;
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
