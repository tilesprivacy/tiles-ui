<script lang="ts">
	import { page } from '$app/state';
	import Account from './Account.svelte';
	import Devices from './Devices.svelte';
	import Icon from './Icon.svelte';
	import Logo from './Logo.svelte';
	import { keys, percent, size, timeLeft } from '#lib/format.ts';
	import { models } from '#lib/state/models.svelte.ts';
	import { sessions } from '#lib/state/sessions.svelte.ts';
	import { settings } from '#lib/state/settings.svelte.ts';

	let {
		searching = false,
		settingsOpen,
		onsettings,
		onaccount,
		onnavigate,
		collapsed,
		onsearch
	}: {
		searching?: boolean;
		settingsOpen: boolean;
		onsettings: () => void;
		onaccount: () => void;
		onnavigate: () => void;
		collapsed: boolean;
		onsearch: () => void;
	} = $props();

	const filterOptions = [
		{ value: 'all', label: 'All chats' },
		{ value: 'generating', label: 'Generating' },
		{ value: 'idle', label: 'Idle' }
	] as const;

	const sortOptions = ['A to Z', 'Z to A', 'Old to new', 'New to old'] as const;

	let filter = $state<(typeof filterOptions)[number]['value']>('all');
	let sort = $state<(typeof sortOptions)[number]>('New to old');
	let openMenu = $state<'filter' | 'sort' | null>(null);
	let filterWrap = $state<HTMLElement>();
	let sortWrap = $state<HTMLElement>();

	const groups = $derived(sessions.grouped());
	const visibleGroups = $derived.by(() => {
		const mapped = groups
			.map(([name, rows]) => {
				const filtered = rows.filter((session) => {
					if (filter === 'generating') return sessions.busy.has(session.id);
					if (filter === 'idle') return !sessions.busy.has(session.id);
					return true;
				});
				const sorted = [...filtered];
				if (sort === 'A to Z') sorted.sort((a, b) => a.name.localeCompare(b.name));
				else if (sort === 'Z to A') sorted.sort((a, b) => b.name.localeCompare(a.name));
				else if (sort === 'Old to new') sorted.reverse();
				return [name, sorted] as const;
			})
			.filter(([, rows]) => rows.length > 0);
		return sort === 'Old to new' ? [...mapped].reverse() : mapped;
	});
	const filterLabel = $derived(filterOptions.find((o) => o.value === filter)?.label ?? 'Filter');
	const modelsOpen = $derived(page.url.pathname === '/models');

	const active = $derived(models.active);
	const progress = $derived(
		active && 'done' in active.download ? percent(active.download.done, active.download.total) : 0
	);
	const tip = $derived.by(() => {
		const d = active?.download;
		if (!d || !('done' in d)) return '';
		const rate = d.state === 'downloading' ? d.bytes_per_sec : 0;
		return `Downloading ${active!.label} · ${size(d.done)} of ${size(d.total)} ${timeLeft(d.done, d.total, rate)}`;
	});

	$effect(() => {
		if (!openMenu) return;
		const wrap = openMenu === 'filter' ? filterWrap : sortWrap;
		const outside = (e: MouseEvent) => {
			if (!wrap?.contains(e.target as Node)) openMenu = null;
		};
		const esc = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				e.stopPropagation();
				openMenu = null;
			}
		};
		document.addEventListener('mousedown', outside);
		window.addEventListener('keydown', esc, true);
		return () => {
			document.removeEventListener('mousedown', outside);
			window.removeEventListener('keydown', esc, true);
		};
	});

	$effect(() => {
		if (collapsed || settingsOpen) openMenu = null;
	});
</script>

<nav aria-label="Tiles" class:collapsed>
	<div class="rail">
		<div class="rail-item brand-wrap">
			<a class="brand" href="/" onclick={onnavigate} aria-label="New chat"><Logo size={32} /></a>
			<span class="control-tip right" aria-hidden="true">New chat</span>
		</div>
		<div class="rail-item">
			<button
				class="icon-button"
				aria-pressed={searching}
				aria-label="Universal search"
				aria-haspopup="dialog"
				aria-keyshortcuts="Control+k Meta+k"
				onclick={onsearch}><Icon name="search" /></button
			>
			{#if !searching}<span class="control-tip right" aria-hidden="true"
					>Search <span class="mono-label"
						><kbd>{keys('K').startsWith('⌘') ? '⌘' : 'Ctrl'}</kbd> + <kbd>K</kbd></span
					></span
				>{/if}
		</div>
		<div class="rail-item">
			<a
				class="icon-button"
				href={page.params.id ? page.url.pathname : '/'}
				onclick={() => {
					settings.sidebarOpen = true;
					onnavigate();
				}}
				aria-label="Chats"
				aria-current={!modelsOpen && !settingsOpen ? 'page' : undefined}><Icon name="chat" /></a
			>
			<span class="control-tip right" aria-hidden="true">Chats</span>
		</div>
		<div class="rail-item">
			<a
				class="icon-button"
				href="/models"
				onclick={onnavigate}
				aria-current={modelsOpen && !settingsOpen ? 'page' : undefined}
				aria-label="Models"
			>
				{#if active}
					<span class="ring" style:--p="{progress}%"><Icon name="chip" size={11} /></span>
				{:else}
					<Icon name="chip" />
				{/if}
			</a>
			<span class="control-tip right" aria-hidden="true">{tip || 'Models'}</span>
		</div>
		<Devices />
		<div class="rail-item">
			<button
				class="icon-button"
				id="open-settings"
				aria-label="Settings"
				aria-pressed={settingsOpen}
				onclick={onsettings}><Icon name="sliders" /></button
			>
			<span class="control-tip right" aria-hidden="true">Settings</span>
		</div>
		<div class="foot"><Account {onaccount} /></div>
	</div>
	<div class="panel" inert={collapsed || settingsOpen}>
		<header>
			<h2>Chats</h2>
			<div class="control-wrap" bind:this={filterWrap}>
				<button
					type="button"
					class="icon-button"
					class:filtered={filter !== 'all'}
					aria-label="Filter chats"
					aria-haspopup="menu"
					aria-expanded={openMenu === 'filter'}
					onclick={() => (openMenu = openMenu === 'filter' ? null : 'filter')}
				>
					<Icon name="filter" />
				</button>
				<span class="control-tip" aria-hidden="true"
					>{filter === 'all' ? 'Filter' : filterLabel}</span
				>
				{#if openMenu === 'filter'}
					<div class="dropdown chat-popover" role="menu" aria-label="Filter chats">
						{#each filterOptions as option (option.value)}
							<button
								type="button"
								class="nav-item"
								class:on={filter === option.value}
								role="menuitemradio"
								aria-checked={filter === option.value}
								onclick={() => {
									filter = option.value;
									openMenu = null;
								}}
							>
								<span>{option.label}</span>
								{#if filter === option.value}<Icon name="check" />{/if}
							</button>
						{/each}
					</div>
				{/if}
			</div>
			<div class="control-wrap" bind:this={sortWrap}>
				<button
					type="button"
					class="icon-button"
					class:filtered={sort !== 'New to old'}
					aria-label="Sort chats"
					aria-haspopup="menu"
					aria-expanded={openMenu === 'sort'}
					onclick={() => (openMenu = openMenu === 'sort' ? null : 'sort')}
				>
					<Icon name="sort" />
				</button>
				<span class="control-tip" aria-hidden="true">{sort === 'New to old' ? 'Sort' : sort}</span>
				{#if openMenu === 'sort'}
					<div class="dropdown chat-popover" role="menu" aria-label="Sort chats">
						{#each sortOptions as option (option)}
							<button
								type="button"
								class="nav-item"
								class:on={sort === option}
								role="menuitemradio"
								aria-checked={sort === option}
								onclick={() => {
									sort = option;
									openMenu = null;
								}}
							>
								<span>{option}</span>
								{#if sort === option}<Icon name="check" />{/if}
							</button>
						{/each}
					</div>
				{/if}
			</div>
			<div class="control-wrap">
				<a class="icon-button" href="/" onclick={onnavigate} aria-label="New chat"
					><Icon name="plus" /></a
				>
				<span class="control-tip end" aria-hidden="true"
					>New chat <span class="mono-label"><kbd>{keys('O', true)}</kbd></span></span
				>
			</div>
		</header>
		<div class="list">
			{#if sessions.reason}
				<p class="muted">Couldn't load your chats.</p>
				<button class="plate" onclick={() => sessions.load()}>Try again</button>
			{/if}
			{#each visibleGroups as [groupName, rows] (groupName)}
				<section class="group" aria-label={groupName}>
					<h3 class="mono-label muted">{groupName}</h3>
					<div class="group-items">
						{#each rows as session (session.id)}
							<a
								class="chat nav-item"
								class:on={page.params.id === session.id}
								aria-current={page.params.id === session.id ? 'page' : undefined}
								href="/chat/{session.id}"
								onclick={onnavigate}
							>
								<span>{session.name}</span>
								{#if sessions.busy.has(session.id)}<span class="spin"></span>{/if}
							</a>
						{/each}
					</div>
				</section>
			{:else}
				{#if !sessions.reason && filter !== 'all'}
					<div class="empty">
						<Icon name="filter" size={20} />
						<strong>No matching chats</strong>
						<p class="muted" role="status">
							{filter === 'generating'
								? 'No chats are generating a response right now.'
								: 'No chats are idle right now.'}
						</p>
						<button class="plate" onclick={() => (filter = 'all')}
							><Icon name="close" />Clear filter</button
						>
					</div>
				{/if}
			{/each}
		</div>
	</div>
</nav>

<style>
	nav {
		display: flex;
		height: 100%;
		min-height: 0;
		padding-top: var(--titlebar, 0);
		background: var(--void);
	}
	.rail {
		flex: none;
		width: var(--rail);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-8);
		padding-bottom: var(--space-12);
		background: var(--panel);
		position: relative;
		z-index: 20;
	}
	@media (max-height: 420px) {
		.rail {
			overflow-y: auto;
			scrollbar-width: none;
		}
	}
	.rail-item {
		position: relative;
		display: flex;
		justify-content: center;
	}
	.brand-wrap {
		width: 100%;
		height: var(--header);
		margin-bottom: -1px;
	}
	.brand {
		flex: none;
		display: flex;
		justify-content: center;
		align-items: center;
		width: 100%;
		height: 100%;
	}
	.brand:hover + .control-tip,
	:global(:root:not([data-input='pointer'])) .brand:focus-visible + .control-tip {
		visibility: visible;
		opacity: 1;
	}
	.foot {
		margin-top: auto;
	}
	.panel {
		display: flex;
		flex-direction: column;
		flex: none;
		width: var(--sidebar);
		border-right: var(--hairline) solid var(--rule);
		transition:
			width var(--dur-push) var(--ease-push),
			border-color var(--dur-push) var(--ease-push);
	}
	.collapsed .panel {
		width: 0;
		border-right-color: transparent;
		overflow: clip;
		pointer-events: none;
	}
	header {
		display: flex;
		align-items: center;
		gap: var(--space-8);
		flex: none;
		height: var(--header);
		padding-inline: var(--space-12);
		border-bottom: var(--hairline) solid var(--rule);
		min-width: var(--sidebar);
	}
	h2 {
		margin-right: auto;
		font: 400 var(--fs-mono)/var(--lh-mono) var(--font-mono);
		text-transform: uppercase;
		color: var(--slate);
	}
	.control-wrap {
		position: relative;
	}
	.filtered:not([aria-expanded='true']) {
		color: var(--signal);
	}
	.dropdown {
		position: absolute;
		top: calc(100% + 12px);
		right: 0;
		z-index: 30;
		width: 208px;
		max-width: calc(var(--sidebar) - 112px);
		padding: 7px;
		display: grid;
		gap: 0;
	}
	.dropdown .nav-item {
		width: 100%;
		justify-content: space-between;
		gap: var(--space-8);
		padding: var(--space-8) var(--space-12);
	}
	.dropdown .nav-item :global(svg) {
		color: var(--slate);
		flex: none;
	}
	.dropdown .nav-item.on {
		background: var(--lift);
	}
	.dropdown .nav-item.on::before {
		inset-block: 6px;
	}
	.ring {
		width: 17px;
		height: 17px;
		margin: -1px;
		flex: none;
		display: grid;
		place-items: center;
		border-radius: 50%;
		background: conic-gradient(var(--signal) var(--p), var(--rule) 0);
		color: var(--slate);
	}

	.ring :global(svg) {
		padding: 1px;
		border-radius: 50%;
		background: var(--panel);
		box-sizing: content-box;
	}

	.list {
		flex: 1;
		min-height: 0;
		min-width: var(--sidebar);
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--space-16);
		display: grid;
		/* without the 0, a long title widens the sidebar instead of cutting off */
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--space-16);
	}

	.group {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-8);
	}

	.group h3 {
		padding-inline: var(--space-12);
	}

	.group-items {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0;
	}

	.list p {
		padding: 6px 8px;
		font-size: var(--fs-body);
	}

	.chat {
		position: relative;
	}

	.empty {
		display: grid;
		justify-items: center;
		gap: var(--space-8);
		text-align: center;
		padding: var(--space-24) var(--space-8);
	}
	.empty p {
		padding: 0;
		line-height: var(--lh-small);
	}
	.empty button {
		margin-top: var(--space-8);
	}

	.chat span:first-child {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.chat .spin {
		margin-left: auto;
	}

	@media (max-width: 767px) {
		nav {
			--sidebar: min(320px, calc(100vw - var(--rail) - 32px));
		}
		header {
			gap: 2px;
			padding-inline: 8px;
		}
	}
</style>
