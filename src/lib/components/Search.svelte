<script lang="ts">
	import { onMount } from 'svelte';
	import { Command } from 'bits-ui';
	import { goto } from '$app/navigation';
	import { api } from '#lib/api.ts';
	import { keys } from '#lib/format.ts';
	import { messageMatches, search, type Result } from '#lib/search.ts';
	import { models } from '#lib/state/models.svelte.ts';
	import { sessions } from '#lib/state/sessions.svelte.ts';
	import type { Chat } from '#lib/types.ts';
	import Icon from './Icon.svelte';

	let { onclose, onsettings }: { onclose: () => void; onsettings: () => void } = $props();
	let dialog: HTMLDialogElement;
	let input = $state<HTMLInputElement | null>(null);
	let query = $state('');
	let expanded = $state(false);
	let selected = $state('');
	let loading = $state(false);
	let incomplete = $state(false);
	let messages = $state.raw<Result[]>([]);
	const needle = $derived(query.trim().toLowerCase());
	const results = $derived(search(needle, sessions.list, messages, models.list));
	const visible = $derived(expanded || !needle ? results : results.slice(0, 4));
	const heading = $derived(
		!needle ? 'Recent chats and commands' : expanded ? 'All results' : 'Top match'
	);

	// keep chat text only while search is open
	const cache = new Map<string, Promise<string[]>>();

	function chatText(id: string) {
		const cached = cache.get(id);
		if (cached) return cached;
		const request = api<{ chats: Chat[] }>(`session/${encodeURIComponent(id)}/chats`)
			.then(({ chats }) => chats.map((chat) => chat.content))
			.catch((error) => {
				cache.delete(id);
				throw error;
			});
		cache.set(id, request);
		return request;
	}

	$effect(() => {
		const term = needle;
		const list = sessions.list;
		messages = [];
		incomplete = false;
		loading = !!term && !!list.length;
		if (!term || !list.length) return;
		let cancelled = false;
		const timer = setTimeout(async () => {
			const hits: Result[] = [];
			// read chats with matching titles first
			const ordered = [...list].sort(
				(a, b) =>
					Number(b.name.toLowerCase().includes(term)) - Number(a.name.toLowerCase().includes(term))
			);
			for (let i = 0; i < list.length; i += 4) {
				const batch = await Promise.all(
					ordered.slice(i, i + 4).map(async (session) => {
						try {
							const text = await chatText(session.id);
							return cancelled ? [] : messageMatches(term, session, text);
						} catch {
							if (!cancelled) incomplete = true;
							return [];
						}
					})
				);
				if (cancelled) return;
				const matches = batch.flat();
				if (matches.length) {
					hits.push(...matches);
					messages = hits.slice();
				}
			}
			loading = false;
		}, 160);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	});

	onMount(() => {
		dialog.showModal();
		input?.focus();
		return () => dialog.close();
	});

	function reset(showAll = false) {
		expanded = showAll;
		dialog.querySelector('[role="listbox"]')?.scrollTo(0, 0);
	}

	function choose(result: Result) {
		dialog.close();
		if (result.target === 'settings') onsettings();
		else goto(result.target);
	}
</script>

<dialog
	id="search"
	class="tile"
	bind:this={dialog}
	aria-label="Universal search"
	{onclose}
	onpointerdown={(e) => {
		if (e.target !== dialog) return;
		const r = dialog.getBoundingClientRect();
		if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
			dialog.close();
	}}
>
	<header class="mono-label">
		Universal search <span
			><kbd>{keys('K').startsWith('⌘') ? '⌘' : 'Ctrl'}</kbd> + <kbd>K</kbd></span
		>
	</header>
	<Command.Root
		label="Search chats, messages, models and commands"
		bind:value={selected}
		shouldFilter={false}
		loop
		disablePointerSelection
		vimBindings={false}
	>
		<div class="query">
			<Icon name="search" />
			<Command.Input
				bind:ref={input}
				bind:value={query}
				oninput={() => reset()}
				placeholder="Search chats, messages, models and commands"
			/>
			<button
				class="icon-button"
				onkeydown={(e) => e.key === 'Enter' && e.stopPropagation()}
				aria-label={query ? 'Clear query' : 'Close search'}
				onclick={() => {
					if (!query) return dialog.close();
					query = '';
					reset();
					input?.focus();
				}}><Icon name="close" /></button
			>
		</div>
		<Command.List id="results" aria-label="Search results">
			<Command.Viewport>
				{#each visible as result, i (result.target)}
					{#if i === 0 || (i === 1 && needle && !expanded)}
						<div class="section mono-label muted" role="presentation">
							{i === 0 ? heading : 'More results'}
						</div>
					{/if}
					<Command.Item
						value={result.target}
						class={[
							'nav-item',
							selected === result.target ? 'on' : '',
							result.context ? 'detail' : ''
						]}
						onSelect={() => choose(result)}
					>
						<Icon name={result.icon} />
						<span class="label"
							><span>{result.label}</span>{#if result.context}<span class="mono-label muted"
									>{result.context}</span
								>{/if}</span
						>
						<span class="mono-label">{result.kind}</span>
					</Command.Item>
				{:else}
					{#if loading}
						<p class="muted" role="status">Searching messages…</p>
					{:else if needle}
						<div class="empty muted" role="status">
							<Icon name="search" size={24} />
							<strong>No results for “{query.trim()}”</strong>
							<span>Check your spelling or try a different search term.</span>
						</div>
					{/if}
				{/each}
			</Command.Viewport>
		</Command.List>
	</Command.Root>
	{#if incomplete || sessions.reason || models.reason}
		<p class="muted" role="status">Some results couldn’t be loaded.</p>
	{/if}
	{#if needle && results.length}
		<button
			class="all"
			onclick={() => {
				reset(!expanded);
				input?.focus();
			}}
		>
			<Icon name="search" />
			<span>{expanded ? 'Show top matches' : 'Search all for “' + query.trim() + '”'}</span>
			<span class="mono-label muted" aria-live="polite"
				>{loading
					? 'Searching…'
					: results.length + (results.length === 1 ? ' match' : ' matches')}</span
			>
		</button>
	{/if}
</dialog>

<style>
	dialog {
		inset: 0;
		margin: auto;
		width: min(680px, calc(100% - 24px));
		max-height: calc(100dvh - 32px);
		background: var(--void);
		color: var(--bone);
		padding: var(--space-16);
		box-shadow: var(--shadow-float);
	}
	dialog[open],
	dialog :global([data-command-root]) {
		display: flex;
		min-height: 0;
		flex-direction: column;
		gap: var(--space-12);
	}
	dialog::backdrop {
		background: var(--scrim);
	}
	.empty {
		display: grid;
		gap: var(--space-4);
		justify-items: center;
		padding-block: var(--space-32);
		text-align: center;
		overflow-wrap: anywhere;
	}
	.empty strong {
		margin-top: var(--space-12);
		font: 600 16px/24px var(--font-ui);
		color: var(--bone);
	}
	header,
	.query,
	.all {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--space-12);
	}
	kbd {
		display: inline-block;
		min-width: 16px;
		padding: 2px 4px;
		background: var(--steel);
		text-align: center;
		font: inherit;
	}
	.query {
		padding: var(--space-4) var(--space-12);
		background: var(--panel);
		color: var(--slate);
	}
	.query :global(input) {
		flex: 1;
		color: var(--bone);
		min-width: 0;
		border: 0;
		background: none;
		outline: none;
	}
	dialog :global(#results) {
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	.section,
	p {
		padding-inline: var(--space-12);
		margin-bottom: var(--space-4);
	}
	.section:not(:first-child) {
		margin-top: var(--space-12);
	}
	dialog :global(.nav-item) {
		cursor: pointer;
		padding: var(--space-12) var(--space-16);
		width: 100%;
		color: var(--bone);
	}
	dialog :global(.nav-item.on::before) {
		inset-block: var(--space-12);
	}
	dialog :global(.nav-item svg),
	.all :global(svg) {
		flex: none;
	}
	.all :global(svg),
	dialog :global(.nav-item:not(.on) > .mono-label) {
		color: var(--slate);
	}
	dialog :global(.nav-item:hover) {
		background: var(--steel);
	}
	dialog :global(.nav-item:active:not(:disabled)) {
		background: var(--lift);
		color: var(--bone);
	}
	:global(.nav-item:active:not(:disabled)) .label span:first-child {
		color: var(--signal);
	}
	dialog :global([data-item-wrapper] + [data-item-wrapper] .nav-item) {
		margin-top: var(--space-4);
	}
	dialog :global(.detail) {
		padding-block: var(--space-8);
	}
	.label,
	.all span:first-of-type {
		flex: 1;
		min-width: 0;
	}
	.label {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}
	.label span,
	.all span {
		white-space: nowrap;
		text-overflow: ellipsis;
		overflow: hidden;
	}
	:global(.detail) .label span:first-child {
		margin-bottom: -2px;
	}
	.all {
		text-align: left;
		border-top: var(--hairline) solid var(--rule);
		padding: var(--space-12);
		transition: background-color var(--dur-state);
	}
	.all:hover {
		background: var(--steel);
	}
	@media (max-width: 520px) {
		dialog {
			padding: var(--space-12);
			max-height: 84dvh;
		}
		dialog :global(.nav-item),
		.all {
			gap: var(--space-8);
			padding-inline: var(--space-8);
		}
	}
</style>
