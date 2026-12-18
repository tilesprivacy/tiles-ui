<script lang="ts">
	import { ApiError } from '#lib/api.ts';
	import { activateLicense, activationError } from '#lib/license.ts';
	import { toasts } from '#lib/state/toasts.svelte.ts';
	import Icon from './Icon.svelte';

	let {
		onback,
		activated = $bindable(false),
		narrow
	}: {
		onback: () => void;
		activated: boolean;
		narrow: boolean;
	} = $props();
	let field = $state<HTMLInputElement>();
	let key = $state('');
	let checking = $state(false);
	let failure = $state<unknown>();
	const reason = $derived(failure instanceof ApiError ? failure.reason : '');
	const replace = $derived(reason === 'license_revoked' || reason === 'activation_limit_reached');
	const invalid = $derived(
		replace || reason === 'invalid_request' || reason === 'license_not_found'
	);
	const clear = $derived(!!key && !invalid);

	async function edit(paste: boolean) {
		if (!field || checking) return;
		field.focus();
		field.select();
		try {
			const value = paste ? await navigator.clipboard.readText() : '';
			if (!field || checking || activated) return;
			key = value.trim();
			failure = undefined;
		} catch {
			toasts.show('Paste the license key directly into the field.');
		}
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!key.trim() || checking) return;
		if (replace) return edit(false);
		failure = undefined;
		checking = true;
		try {
			const result = await activateLicense(key);
			if (!field) return;
			if (result.status !== 'active') throw new ApiError(403, 'license_revoked');
			key = '';
			activated = true;
		} catch (err) {
			failure = err;
		} finally {
			checking = false;
		}
	}
</script>

{#if activated}
	<div class="success" role="status">
		<Icon name="check" />
		<div>
			<b>License activated</b>
			<p class="muted">Your Early Supporter plan is now active on this Tiles account.</p>
		</div>
	</div>
	<div class="actions">
		<button class="plate" onclick={onback}><Icon name="back" />Back to account settings</button>
	</div>
{:else}
	<form onsubmit={submit}>
		<label class="mono-label muted" for="license-key">License key</label>
		<div class="entry muted" class:invalid>
			<Icon name="key" />
			<input
				class="mono"
				id="license-key"
				bind:this={field}
				bind:value={key}
				oninput={() => (failure = undefined)}
				readonly={checking}
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				aria-describedby="key-hint"
				aria-invalid={invalid}
				placeholder={narrow ? 'ENTER OR PASTE KEY' : 'ENTER OR PASTE YOUR LICENSE KEY'}
			/>
			<button
				type="button"
				class="plate"
				class:paste={!clear}
				disabled={checking}
				onclick={() => edit(!clear)}
			>
				<Icon name={clear ? 'close' : 'paste'} />{clear ? 'Clear' : 'Paste'}
			</button>
		</div>
		<p
			id="key-hint"
			class="muted"
			class:error={invalid}
			class:warning={!!failure && !invalid}
			role="status"
		>
			{#if failure}
				{navigator.onLine
					? activationError(failure)
					: 'You’re offline. Reconnect to the internet to verify this key.'}
			{:else}
				You’ll find your license key in your Early Supporter confirmation email.
			{/if}
		</p>
		<div class="actions">
			<button class="plate ghost" type="button" onclick={onback}>Cancel</button>
			<button class="plate" disabled={!key.trim() || checking} aria-live="polite">
				{#if replace}
					<Icon name="key" />Use another key
				{:else if failure && !invalid}
					<Icon name="reset" />Retry validation
				{:else}
					{#if checking}
						<span class="spin"></span>Checking key…
					{:else}
						{failure ? 'Try again' : 'Activate license'}
					{/if}
					<Icon name="forward" />
				{/if}
			</button>
		</div>
	</form>
{/if}

<style>
	form {
		display: grid;
		gap: var(--space-8);
		grid-template-columns: minmax(0, 1fr);
	}
	.entry,
	.actions,
	.success {
		display: flex;
		align-items: center;
		gap: var(--space-12);
	}
	.entry,
	.success {
		clip-path: var(--cut-right);
		background: var(--steel);
		padding: var(--space-16);
	}
	.entry {
		background: var(--panel);
		padding: 0 12px 0 16px;
		height: 56px;
		position: relative;
	}
	.entry:focus-within::before,
	.invalid::before {
		content: '';
		position: absolute;
		inset: 12px auto 12px 0;
		width: 2px;
		background: var(--signal);
	}
	.entry.invalid::before {
		background: var(--alert);
	}
	.invalid,
	.error {
		color: var(--alert);
	}
	.warning {
		color: var(--warning);
	}
	input {
		min-width: 0;
		flex: 1;
		background: none;
		border: none;
		outline: none;
		color: var(--bone);
	}
	input::placeholder {
		color: var(--slate);
	}
	.entry .paste {
		min-width: 86px;
		justify-content: flex-start;
	}
	.entry .plate:disabled {
		opacity: 1;
	}
	.actions .spin {
		background-image: url('../assets/icons/loading.svg#Track');
	}
	.actions .plate:disabled :global(svg) {
		color: var(--bone);
	}
	.entry .plate {
		padding-block: 4px;
		gap: var(--space-8);
	}
	p {
		font-size: var(--fs-body);
		line-height: var(--lh-small);
	}
	.actions {
		justify-content: flex-end;
		flex-wrap: wrap;
		gap: var(--space-8);
	}
	form .actions {
		margin-top: var(--space-16);
	}
	form .actions button {
		padding: 12px 16px;
		gap: var(--space-8);
	}
</style>
