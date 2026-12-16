<script lang="ts">
	import Icon from './Icon.svelte';
	import { api, ApiError } from '#lib/api.ts';
	import { sessions } from '#lib/state/sessions.svelte.ts';
	import { tiles } from '#lib/state/tiles.svelte.ts';

	let { id, onaccount }: { id?: string; onaccount?: () => void } = $props();
	const kinds = ['Private', 'Public'] as const;
	type Kind = (typeof kinds)[number];
	let open = $state(false);
	let wrap = $state<HTMLDivElement>();
	let pending = $state<Kind | null>(null);
	let copied = $state<Kind | null>(null);
	const errors = $state<Record<Kind, string>>({ Private: '', Public: '' });
	// a refused clipboard write must not publish the same snapshot twice
	const uncopied: Partial<Record<Kind, string>> = {};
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
		if (!id || (kind === 'Public' && !tiles.atproto) || busy || pending) return;
		errors[kind] = '';
		copied = null;
		pending = kind;
		const link = uncopied[kind]
			? Promise.resolve(uncopied[kind])
			: api<{ url: string }>(`atproto/share-session/${encodeURIComponent(id)}`, 'POST', {
					is_private: kind === 'Private'
				}).then((result) => result.url);
		try {
			// webkit needs the clipboard request during the click
			if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
				const text = link.then((url) => new Blob([url], { type: 'text/plain' }));
				await Promise.all([
					text,
					navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })])
				]);
			} else {
				const url = await link;
				await navigator.clipboard.writeText(url);
			}
			delete uncopied[kind];
			copied = kind;
		} catch {
			try {
				uncopied[kind] = await link;
				errors[kind] =
					kind === 'Public'
						? 'Published, but the link couldn’t be copied. Try copying again.'
						: 'Couldn’t copy the link. Check clipboard access and try again.';
			} catch (err) {
				if (err instanceof ApiError && err.status === 403) {
					await tiles.loadAtproto();
					errors[kind] = 'This version of Tiles needs an Atmosphere connection to share.';
				} else {
					errors[kind] =
						kind === 'Private'
							? 'Couldn’t create the link. Try again.'
							: 'Couldn’t publish the link. Try again.';
				}
			}
		} finally {
			pending = null;
		}
	}

	$effect(() => {
		if (!copied) return;
		const timer = setTimeout(() => (copied = null), 3000);
		return () => clearTimeout(timer);
	});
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
			{:else if busy}
				<p>Wait for the reply to finish before sharing this chat.</p>
			{:else}
				{#each kinds as kind (kind)}
					{@const connect = kind === 'Public' && !tiles.atproto}
					<section>
						<div>
							<h2>{kind} link</h2>
							<p class="muted">
								{kind === 'Private'
									? 'Encrypted. Anyone with the link can read it.'
									: connect
										? 'Connect Atmosphere to publish this chat on your profile.'
										: 'Anyone can read it on your Atmosphere profile.'}
							</p>
							{#if copied === kind}
								<p class="success" role="status">
									{kind === 'Private'
										? 'Private link copied to clipboard.'
										: 'Public link published and copied to clipboard.'}
								</p>
							{:else if errors[kind]}
								<p class="error" role="alert">{errors[kind]}</p>
							{/if}
						</div>
						{#if connect}
							<button
								class="plate"
								onclick={() => {
									open = false;
									onaccount?.();
								}}><Icon name="device" />Connect</button
							>
						{:else}
							<button class="plate" onclick={() => copy(kind)} disabled={!!pending}>
								{#if pending === kind}<span class="spin"></span>Creating…
								{:else if copied === kind}<Icon name="check" />Copied
								{:else if errors[kind]}<Icon name="reset" />Try again
								{:else}<Icon name="copy" />{kind === 'Private'
										? 'Copy link'
										: 'Publish & copy'}{/if}
							</button>
						{/if}
					</section>
				{/each}
				<p class="muted note">
					Each copy creates a new link to the chat as it is now. Later messages won’t appear in
					links you’ve already shared.
				</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	.share {
		position: relative;
	}
	.panel {
		position: absolute;
		top: calc(100% + 12px);
		right: 0;
		z-index: 20;
		width: min(480px, calc(100vw - 24px));
		max-height: calc(100dvh - 140px);
		overflow-y: auto;
		padding: 15px;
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
	.success {
		font-size: var(--fs-body);
		color: var(--success);
	}
	.note {
		margin: 0;
		border-top: var(--hairline) solid var(--rule);
		padding-top: var(--space-12);
	}
	@media (max-width: 520px) {
		section {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--space-8);
		}
		.plate {
			justify-self: start;
		}
	}
</style>
