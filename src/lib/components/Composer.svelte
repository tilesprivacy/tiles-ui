<script lang="ts">
	import { DropdownMenu } from 'bits-ui';
	import { devices } from '#lib/state/devices.svelte.ts';
	import Icon from './Icon.svelte';
	import ModelChip from './ModelChip.svelte';
	import { percent } from '#lib/format.ts';
	import { describe, models } from '#lib/state/models.svelte.ts';
	import { settings } from '#lib/state/settings.svelte.ts';
	import { tiles } from '#lib/state/tiles.svelte.ts';
	import { toasts } from '#lib/state/toasts.svelte.ts';

	let {
		draft: key,
		streaming = false,
		blocked = '',
		onsend,
		onstop
	}: {
		draft: string;
		streaming?: boolean;
		// why this chat can't take a message right now
		blocked?: string;
		// return false to keep the text in the box
		onsend: (text: string) => unknown;
		onstop?: () => void;
	} = $props();

	let privacyOpen = $state(false);
	let privacyWrap = $state<HTMLDivElement>();
	$effect(() => {
		if (!privacyOpen) return;
		const outside = (e: MouseEvent) => {
			if (!privacyWrap?.contains(e.target as Node)) privacyOpen = false;
		};
		const esc = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				privacyOpen = false;
			}
		};
		document.addEventListener('mousedown', outside);
		window.addEventListener('keydown', esc, true);
		return () => {
			document.removeEventListener('mousedown', outside);
			window.removeEventListener('keydown', esc, true);
		};
	});

	let box: HTMLTextAreaElement;
	let width = $state(0);
	let loadedKey: string | null = null;
	let text = $state('');

	const model = $derived(models.inUse);
	const missing = $derived(!model || !describe(model).ready);
	const active = $derived(models.active);
	const ready = $derived(tiles.server === 'on' && !missing && !blocked);
	// why a message can't go yet, shown when one is sent anyway
	const why = $derived.by(() => {
		if (ready) return '';
		if (blocked) return blocked;
		if (tiles.server === 'off') return 'The model server is off. Start it first';
		if (tiles.server === 'starting') return 'The model server is still starting';
		if (active && active === model) return 'The model is still downloading';
		if (models.list.some((m) => describe(m).ready)) return 'Select a model first';
		return 'No model yet. Download one first';
	});
	let refused = $state(false);
	// the reason, next to the button for a few seconds after a refused send
	let note = $state('');
	let noteTimer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => {
		if (!ready) return;
		refused = false;
		note = '';
	});

	function read(draftKey: string) {
		try {
			return localStorage.getItem(`tiles.draft.${draftKey}`) ?? '';
		} catch {
			return '';
		}
	}

	$effect(() => {
		if (key !== loadedKey) {
			loadedKey = key;
			text = read(key);
			return;
		}
		try {
			if (text) localStorage.setItem(`tiles.draft.${key}`, text);
			else localStorage.removeItem(`tiles.draft.${key}`);
		} catch {
			// drafts last until a reload
		}
	});

	$effect(() => {
		void width;
		void text;
		box.style.height = 'auto';
		box.style.height = `${box.scrollHeight}px`;
	});

	async function send() {
		if (!text.trim() || streaming) return;
		if (!ready) {
			refused = true;
			note = why;
			clearTimeout(noteTimer);
			noteTimer = setTimeout(() => (note = ''), 4000);
			return;
		}
		const sent = text;
		text = '';
		if ((await onsend(sent)) === false) text = sent;
	}

	function keydown(e: KeyboardEvent) {
		if (e.key !== 'Enter' || e.isComposing) return;
		if (e.shiftKey !== settings.sendOnEnter) {
			e.preventDefault();
			send();
		}
	}

	async function start() {
		try {
			await tiles.startServer();
		} catch (err) {
			toasts.show((err as Error).message);
		}
	}
</script>

<div class="dock" class:new-chat={key === 'new'} class:no-model={missing && tiles.server === 'on'}>
	<p class="disclaimer muted">Tiles is in alpha and can make mistakes.</p>
	<form
		class="composer tile"
		onsubmit={(e) => {
			e.preventDefault();
			send();
		}}
	>
		<!-- svelte-ignore a11y_autofocus -->
		<textarea
			bind:this={box}
			bind:clientWidth={width}
			bind:value={text}
			onkeydown={keydown}
			placeholder="Ask anything"
			rows="1"
			aria-label="Message"
			autofocus></textarea>
		<div class="bar">
			<div class="privacy-wrap" bind:this={privacyWrap}>
				<button
					type="button"
					class="icon-button"
					aria-label="Chat privacy"
					aria-expanded={privacyOpen}
					aria-controls="privacy-card"
					onclick={() => (privacyOpen = !privacyOpen)}><Icon name="secure" /></button
				>
				<div
					id="privacy-card"
					class="privacy-card chat-popover"
					class:open={privacyOpen}
					role="region"
					aria-label="Chat privacy"
				>
					<h2 class="mono-label">This chat is secure</h2>
					<p>
						Tiles runs the model locally. {devices.list.length
							? 'You can share messages by link or sync them with linked devices.'
							: 'Your messages stay on this device unless you share them.'}
					</p>
				</div>
			</div>

			{#if !blocked && tiles.server === 'on'}
				<DropdownMenu.Root>
					<DropdownMenu.Trigger
						class="plate ghost device-picker"
						aria-label="Compute device: This device"
					>
						<Icon name="device" /><span>This device</span><Icon name="chevron" />
					</DropdownMenu.Trigger>
					<DropdownMenu.Portal>
						<DropdownMenu.Content
							class="chat-popover compute-menu"
							side="top"
							align="end"
							sideOffset={8}
							preventScroll={false}
						>
							<DropdownMenu.RadioGroup value="local">
								<DropdownMenu.RadioItem value="local" class="nav-item on">
									This device <Icon name="check" />
								</DropdownMenu.RadioItem>
							</DropdownMenu.RadioGroup>
						</DropdownMenu.Content>
					</DropdownMenu.Portal>
				</DropdownMenu.Root>
			{/if}
			{#if blocked}
				<span class="note muted">{blocked}</span>
			{:else if tiles.server === 'off'}
				<button type="button" class="chip alert" onclick={start}>Model server off · Start</button>
			{:else if tiles.server === 'starting'}
				<span class="chip"><span class="live-dot"></span>Starting the model server…</span>
			{:else if missing && active && active === model && 'done' in active.download}
				<a
					class="chip"
					href="/models"
					title="Downloading {active.label}. You can send once it's done"
				>
					<span class="live-dot"></span>Downloading {percent(
						active.download.done,
						active.download.total
					)}%
				</a>
			{:else}
				<ModelChip disabled={streaming} />
			{/if}
			{#if streaming}
				<button type="button" class="send stop tile" aria-label="Stop" onclick={onstop}>
					<Icon name="stop" size={16} />
				</button>
			{:else}
				<div class="send-spot">
					<p class="refusal chip alert" class:shown={note} role="status">{note}</p>
					<button
						class="send tile"
						class:refused
						aria-label="Send"
						aria-disabled={!ready || !text.trim()}
						title={why || undefined}
						disabled={!text.trim()}
					>
						<Icon name="up" size={16} />
					</button>
				</div>
			{/if}
		</div>
	</form>
</div>

<style>
	.dock {
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
		min-width: 0;
		container-type: inline-size;
	}
	.new-chat {
		flex-direction: column-reverse;
	}
	/* leave room above the picker for the empty state */
	.new-chat.no-model {
		margin-top: 34px;
	}
	.disclaimer {
		font-size: var(--fs-body);
		line-height: var(--lh-small);
		text-align: center;
	}
	.bar :global(.device-picker) {
		flex: none;
	}
	.bar :global(.device-picker[aria-expanded='false'] svg:last-child) {
		rotate: 180deg;
	}
	:global(.compute-menu) {
		padding: var(--space-8);
		z-index: 40;
	}
	:global(.compute-menu .nav-item) {
		cursor: pointer;
		justify-content: space-between;
		min-width: 148px;
	}
	@container (width < 500px) {
		.bar :global(.device-picker span),
		.bar :global(.device-picker svg:last-child) {
			display: none;
		}
		.bar :global(.device-picker) {
			padding-inline: var(--space-8);
		}
	}
	@container (width < 350px) {
		.bar {
			gap: 2px;
		}
		.bar .chip {
			white-space: normal;
		}
	}
	.privacy-wrap {
		position: relative;
		margin-right: auto;
	}
	.privacy-card {
		position: absolute;
		bottom: calc(100% + 8px);
		left: 0;
		width: min(248px, calc(100cqi - 26px));
		padding: var(--space-12);
		z-index: 20;
		visibility: hidden;
		opacity: 0;
		pointer-events: none;
		transition: opacity var(--dur-state);
	}
	.privacy-card.open {
		visibility: visible;
		opacity: 1;
		pointer-events: auto;
	}
	@media (any-hover: hover) {
		.privacy-wrap:has(> button:hover) .privacy-card:not(.open) {
			visibility: visible;
			opacity: 1;
			transition-delay: 200ms;
		}
	}
	:global(:root:not([data-input='pointer']))
		.privacy-wrap:has(> button:focus-visible)
		.privacy-card:not(.open) {
		visibility: visible;
		opacity: 1;
	}
	.privacy-card p {
		margin-top: var(--space-8);
		font-size: var(--fs-read);
		line-height: var(--lh-read);
		color: var(--slate);
	}

	.composer {
		min-width: 0;
		grid-template-columns: minmax(0, 1fr);
		background-color: var(--steel);
		box-shadow: var(--shadow-float);
		display: grid;
		gap: var(--space-16);
		padding: var(--space-12);
	}

	:global(:root[data-input='keyboard']) .composer:has(textarea:focus-visible) {
		--line: var(--edge);
	}

	textarea {
		min-width: 0;
		min-height: 24px;
		max-height: min(200px, 30dvh);
		/* it wraps, and WebKit under the root zoom still thinks it's wider than it is */
		overflow-x: hidden;
		border: 0;
		background: none;
		outline: none;
		resize: none;
		font-size: var(--fs-read);
		line-height: var(--lh-read);
	}

	textarea::placeholder {
		opacity: 1;
		color: var(--slate);
	}

	.bar {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 8px;
	}

	.note {
		margin-right: auto;
		font-size: var(--fs-body);
	}

	a.chip {
		text-decoration: none;
	}

	.send {
		width: 36px;
		height: 38px;
		margin-inline: 1px;
		border: 0;
		clip-path: var(--cut-right);
		flex: none;
		display: grid;
		place-items: center;
		background-color: var(--lift);
		color: var(--signal);
	}

	.send:disabled {
		background-color: transparent;
		color: var(--slate);
		cursor: default;
	}

	.send-spot {
		position: relative;
		flex: none;
	}

	.refusal {
		position: absolute;
		right: 0;
		bottom: calc(100% + 8px);
		margin: 0;
		width: max-content;
		max-width: min(250px, 70vw);
		background-color: var(--panel);
		opacity: 0;
		pointer-events: none;
		transition: opacity var(--dur-state);
	}

	.refusal.shown {
		opacity: 1;
	}

	/* sent while no model can take it */
	.send.refused {
		color: var(--alert);
	}

	.send:hover:not(:disabled) {
		background: color-mix(in srgb, var(--lift) 90%, var(--bone));
	}

	:global(:root:not([data-input='pointer'])) .send:focus-visible {
		outline: 1px solid var(--signal);
		outline-offset: -2px;
	}
</style>
