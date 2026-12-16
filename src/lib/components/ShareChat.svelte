<script lang="ts">
	import { tick } from 'svelte';
	import Icon from './Icon.svelte';
	import { api, ApiError } from '#lib/api.ts';
	import { sessions } from '#lib/state/sessions.svelte.ts';
	import { tiles } from '#lib/state/tiles.svelte.ts';
	import { toasts } from '#lib/state/toasts.svelte.ts';

	let { id, onaccount }: { id?: string; onaccount?: () => void } = $props();
	const kinds = ['Private', 'Public'] as const;
	type Kind = (typeof kinds)[number];
	let open = $state(false);
	let wrap = $state<HTMLDivElement>();
	let fallback = $state('');
	let field = $state<HTMLInputElement>();
	let pending = $state<Kind | null>(null);
	let error = $state('');
	const busy = $derived(!!id && sessions.busy.has(id));

	$effect(() => {
		if (!open) return;
		const outside = (e: MouseEvent) => {
			if (!wrap?.contains(e.target as Node)) open = false;
		};
		const esc = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				open = false;
			}
		};
		document.addEventListener('mousedown', outside);
		window.addEventListener('keydown', esc);
		return () => {
			document.removeEventListener('mousedown', outside);
			window.removeEventListener('keydown', esc);
		};
	});

	async function copy(kind: Kind) {
		if (!id || !tiles.atproto || busy || pending) return;
		error = '';
		fallback = '';
		pending = kind;
		try {
			const link = api<{ url: string }>(`atproto/share-session/${encodeURIComponent(id)}`, 'POST', {
				is_private: kind === 'Private'
			}).then((result) => result.url);

			// webkit needs the clipboard request during the click
			try {
				if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
					const text = link.then((url) => new Blob([url], { type: 'text/plain' }));
					await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })]);
				} else {
					await navigator.clipboard.writeText(await link);
				}
				toasts.show(kind + ' link copied');
			} catch {
				fallback = await link;
				error = 'Couldn’t copy the link. Copy the selected text instead.';
				await tick();
				field?.select();
			}
		} catch (err) {
			if (err instanceof ApiError && err.status === 403) await tiles.loadAtproto();
			error = (err as Error).message;
		} finally {
			pending = null;
		}
	}
</script>

<div class="share" bind:this={wrap}>
	<button
		type="button"
		class="icon-button"
		aria-label="Share chat"
		aria-expanded={open}
		aria-controls="share-options"
		onclick={() => (open = !open)}
	>
		<Icon name="share" />
	</button>
	{#if !open}<span class="control-tip end" aria-hidden="true">Share link</span>{/if}
	{#if open}
		<div id="share-options" class="panel chat-popover" role="group" aria-label="Share links">
			{#if !id}
				<p>Send a message to share this chat.</p>
			{:else if !tiles.atproto}
				<p>Connect your Atmosphere account to share this chat.</p>
				<button
					type="button"
					class="plate primary"
					onclick={() => {
						open = false;
						onaccount?.();
					}}>Connect account</button
				>
			{:else if busy}
				<p>Wait for the reply to finish before sharing this chat.</p>
			{:else}
				{#each kinds as kind (kind)}
					<section>
						<div>
							<h2>{kind} link</h2>
							<p class="muted">
								{kind === 'Private'
									? 'Encrypted. Anyone with the link can read it.'
									: 'Anyone can read it on your Atmosphere profile.'}
							</p>
						</div>
						<button class="plate create" onclick={() => copy(kind)} disabled={!!pending}>
							{#if pending === kind}<span class="spin"></span>Creating…
							{:else}<Icon name="copy" />{kind === 'Private' ? 'Copy link' : 'Publish & copy'}{/if}
						</button>
					</section>
				{/each}
				<p class="muted note">
					Each copy creates a new link to the chat as it is now. Later messages won’t appear in
					links you’ve already shared.
				</p>
				{#if fallback}
					<input
						bind:this={field}
						value={fallback}
						readonly
						aria-label="Shared link"
						onfocus={(e) => e.currentTarget.select()}
					/>
				{/if}
			{/if}
			{#if error}<p role="alert" class="error">{error}</p>{/if}
		</div>
	{/if}
</div>

<style>
	.share {
		position: relative;
	}
	.panel {
		position: absolute;
		top: calc(100% + 10px);
		right: 0;
		z-index: 20;
		width: min(480px, calc(100vw - 24px));
		max-height: calc(100dvh - 140px);
		overflow-y: auto;
		padding: var(--space-16);
		overflow-wrap: anywhere;
		display: grid;
		gap: var(--space-16);
		grid-template-columns: minmax(0, 1fr);
	}
	h2 {
		font-size: var(--fs-read);
		font-weight: 600;
	}
	.muted {
		font-size: var(--fs-body);
		line-height: var(--lh-small);
		margin-top: var(--space-4);
	}
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 152px;
		align-items: center;
		gap: var(--space-12);
	}
	.create {
		background: var(--panel);
	}
	.note {
		margin: 0;
		border-top: var(--hairline) solid var(--rule);
		padding-top: var(--space-12);
	}
	input {
		width: 100%;
		padding: var(--space-8);
		font: 500 var(--fs-label)/var(--lh-label) var(--font-mono);
		background: var(--panel);
		border: 0;
	}
	.primary {
		justify-self: start;
	}
	@media (max-width: 520px) {
		section {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--space-8);
		}
		.create {
			justify-self: start;
		}
	}
</style>
