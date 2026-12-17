<script lang="ts">
	import '#lib/styles/base.css';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { MediaQuery } from 'svelte/reactivity';
	import ShareChat from '#lib/components/ShareChat.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Onboarding from '#lib/components/Onboarding.svelte';
	import Settings from '#lib/components/Settings.svelte';
	import Sidebar from '#lib/components/Sidebar.svelte';
	import Splash from '#lib/components/Splash.svelte';
	import Titlebar from '#lib/components/Titlebar.svelte';
	import Toasts from '#lib/components/Toasts.svelte';
	import { devices } from '#lib/state/devices.svelte.ts';
	import { engine } from '#lib/state/engine.svelte.ts';
	import { models } from '#lib/state/models.svelte.ts';
	import { sessions } from '#lib/state/sessions.svelte.ts';
	import { settings } from '#lib/state/settings.svelte.ts';
	import { tiles } from '#lib/state/tiles.svelte.ts';
	import { desktop } from '#lib/desktop.ts';
	import { installSmoothScroll } from '#lib/smooth-scroll.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	let searching = $state(false);
	let settingsOpen = $state(false);
	let settingsDialog = $state<ReturnType<typeof Settings>>();
	let menuOpen = $state(false);
	let privacyOpen = $state(false);
	let privacyWrap = $state<HTMLDivElement>();
	const mobile = new MediaQuery('(max-width: 767px)');
	const modelsOpen = $derived(page.url.pathname === '/models');
	const collapsed = $derived(!mobile.current && (modelsOpen || !settings.sidebarOpen));

	function openAccount() {
		menuOpen = false;
		privacyOpen = false;
		settingsDialog?.openAccount();
	}

	function closeOverlays() {
		settingsOpen = false;
		menuOpen = false;
		privacyOpen = false;
	}

	function toggleSettings() {
		menuOpen = false;
		privacyOpen = false;
		settingsOpen = !settingsOpen;
	}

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
		window.addEventListener('keydown', esc);
		return () => {
			document.removeEventListener('mousedown', outside);
			window.removeEventListener('keydown', esc);
		};
	});

	function toggleSidebar() {
		if (mobile.current) menuOpen = !menuOpen;
		else settings.sidebarOpen = collapsed;
		searching = false;
	}

	function toggleSearch() {
		if (document.querySelector('dialog:modal:not(#search)')) return;
		menuOpen = false;
		searching = !searching;
	}

	tiles.boot();

	$effect(() => {
		if (tiles.phase !== 'ready') return;
		sessions.load();
		devices.load();
		models.load();
		models.watch();
		engine.load();
		// keeps the model chip and the reconnect bar current
		const timer = setInterval(async () => {
			const wasOffline = tiles.offline;
			await tiles.ping();
			if (wasOffline && !tiles.offline) sessions.load();
		}, 4000);
		// the menu bar or the cli may have signed in or out. the daemon reports
		// signed out during this window's own sign-in, so that one is left alone
		const reload = () => {
			if (!tiles.authorizing) tiles.loadAtproto();
		};
		window.addEventListener('focus', reload);
		return () => {
			clearInterval(timer);
			window.removeEventListener('focus', reload);
		};
	});

	// the menu bar app routes the page without a reload
	$effect(() => {
		const open = (e: Event) => {
			const path = (e as CustomEvent<string>).detail;
			if (typeof path !== 'string' || !path.startsWith('/')) return;
			e.preventDefault();
			goto(path);
		};
		window.addEventListener('tiles:open', open);
		return () => window.removeEventListener('tiles:open', open);
	});

	$effect(() => installSmoothScroll());

	afterNavigate(() => {
		menuOpen = false;
		searching = false;
		settingsOpen = false;
		privacyOpen = false;
	});

	// newest first, up goes to a newer chat
	function step(by: number) {
		const at = sessions.list.findIndex((s) => s.id === page.params.id);
		const next = sessions.list[at === -1 ? 0 : at + by];
		if (next) goto(`/chat/${next.id}`);
	}

	function shortcut(e: KeyboardEvent) {
		// dialogs and popovers handle escape first
		if (e.key === 'Escape' && !document.querySelector('dialog:modal, :popover-open')) {
			if (searching) searching = false;
			else if (settingsOpen) settingsDialog?.back();
			else if (mobile.current && menuOpen) menuOpen = false;
			else return;
			e.preventDefault();
			return;
		}
		if (!(e.metaKey || e.ctrlKey) || tiles.phase !== 'ready') return;
		const key = e.key.toLowerCase();
		if (key === 'k') toggleSearch();
		else if (searching || settingsOpen) return;
		else if (key === 'b') toggleSidebar();
		else if (key === 'o' && e.shiftKey) goto('/');
		else if (e.shiftKey && (key === 'arrowup' || key === 'arrowdown'))
			step(key === 'arrowup' ? -1 : 1);
		else return;
		e.preventDefault();
	}
</script>

<!-- focus rings only once Tab moves focus. WebKit also shows them when a dialog hands
     focus back after a click or an Escape, and WebKitGTK sends no pointerdown to listen for -->
<svelte:window
	onkeydown={shortcut}
	onkeydowncapture={(e) => e.key === 'Tab' && (document.documentElement.dataset.input = 'keyboard')}
	onmousedowncapture={() => (document.documentElement.dataset.input = 'pointer')}
/>

<div
	class="window"
	class:chrome={!!desktop()?.titlebar && tiles.phase !== 'ready'}
	class:mac={!!desktop()?.titlebar?.lights}
>
	{#if desktop()?.titlebar && tiles.phase !== 'ready'}
		<Titlebar />
	{/if}
	<div class="view">
		{#if tiles.phase === 'ready'}
			<div class="shell" class:menu={mobile.current && menuOpen}>
				{#if tiles.offline}
					<p class="offline" role="alert"><span class="spin"></span>Tiles stopped. Reconnecting…</p>
				{/if}
				<Sidebar
					{searching}
					{collapsed}
					onsearch={toggleSearch}
					{settingsOpen}
					onsettings={toggleSettings}
					onaccount={openAccount}
					onnavigate={closeOverlays}
				/>
				<button class="scrim" aria-label="Close the menu" onclick={() => (menuOpen = false)}
				></button>
				<main class:chat={!modelsOpen} inert={settingsOpen || (mobile.current && menuOpen)}>
					{#if settingsOpen}
						<div class="header-space"></div>
					{:else}
						<Titlebar title={modelsOpen ? 'Models' : undefined}>
							<button
								class="menu-button icon-button"
								aria-label="Open the menu"
								onclick={toggleSidebar}
							>
								<Icon name="sidebar" />
							</button>
							{#if !modelsOpen}
								<div class="sidebar-toggle">
									<button
										class="toggle icon-button"
										aria-label={collapsed ? 'Open the sidebar' : 'Close the sidebar'}
										onclick={toggleSidebar}
									>
										<Icon name="sidebar" />
									</button>
									<span class="control-tip" aria-hidden="true"
										>{collapsed ? 'Expand' : 'Collapse'}</span
									>
								</div>
							{/if}
							{#snippet webClose()}
								{#if modelsOpen}
									<a href="/" class="icon-button" aria-label="Close models" title="Close models"
										><Icon name="close" /></a
									>
								{/if}
							{/snippet}
						</Titlebar>
					{/if}
					{#if !modelsOpen}
						<div class="actions">
							<div class="privacy-wrap" bind:this={privacyWrap}>
								<button
									type="button"
									class="icon-button secure-button"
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
							{#key [page.params.id, tiles.atproto?.did].join(':')}
								<ShareChat id={page.params.id} onaccount={openAccount} />
							{/key}
						</div>
					{/if}
					{@render children()}
				</main>
			</div>
			{#if searching}
				{#await import('#lib/components/Search.svelte') then { default: Search }}
					<Search onclose={() => (searching = false)} onsettings={() => (settingsOpen = true)} />
				{:catch}
					<p class="offline" role="alert">Search couldn’t load. Close search and try again.</p>
				{/await}
			{/if}
			<Settings bind:this={settingsDialog} bind:open={settingsOpen} />
		{:else if tiles.phase === 'welcome'}
			<Onboarding />
		{:else}
			<Splash />
		{/if}
	</div>
</div>

<Toasts />

<style>
	.window {
		position: relative;
		height: 100%;
	}

	.chrome {
		--titlebar: 36px;
	}

	.view {
		height: 100%;
	}

	.shell {
		height: 100%;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
	}

	main {
		--gutter: clamp(12px, 4vw, 32px);
		position: relative;
		min-width: 0;
		min-height: 0;
		display: flex;
		flex-direction: column;
		container-type: inline-size;
	}

	/* match the desktop reference while leaving small windows room to type */
	@media (min-width: 768px) {
		main.chat > :global(section) {
			--thread: clamp(420px, calc(100cqi * 720 / 1064), 1000px);
		}
		@supports (width: round(up, 1px, 1px)) {
			main.chat > :global(section) {
				--thread: clamp(420px, round(up, 100cqi * 720 / 1064, 1px), 1000px);
			}
		}
	}

	.header-space {
		flex: 0 0 var(--header);
	}
	.mac :global(.rail) {
		padding-top: 36px;
	}
	.actions {
		--action-top: calc(var(--header) + var(--space-24));
		--action-right: var(--space-24);
		display: flex;
		gap: var(--space-8);
		position: absolute;
		top: var(--action-top);
		right: var(--action-right);
		z-index: 6;
	}
	/* give the buttons a row when the messages would run underneath */
	@container (width < 648px) {
		.actions {
			--action-right: var(--space-12);
			position: relative;
			top: auto;
			right: auto;
			align-self: flex-end;
			margin: var(--space-8) var(--action-right) var(--space-4);
		}
	}
	.sidebar-toggle {
		position: relative;
	}
	.privacy-wrap {
		position: relative;
	}
	.secure-button:not(:hover, [aria-expanded='true']) {
		color: var(--bone);
	}
	.privacy-card {
		position: absolute;
		top: calc(100% + 12px);
		right: 0;
		width: min(370px, calc(100vw - 76px));
		padding: var(--space-16);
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
	.offline {
		position: absolute;
		inset: var(--header) 0 auto;
		z-index: 40;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 7px 14px;
		border-bottom: var(--hairline) solid color-mix(in srgb, var(--alert) 35%, transparent);
		background: color-mix(in srgb, var(--alert) 12%, var(--void));
		font-size: var(--fs-body);
	}

	.offline .spin {
		border-top-color: var(--alert);
	}

	.scrim,
	.menu-button {
		display: none;
	}

	/* px, not rem: WebKitGTK scales rem with the desktop's text size */
	@media (max-width: 767px) {
		.shell {
			grid-template-columns: 1fr;
		}

		.shell > :global(nav) {
			position: fixed;
			inset: 0 auto 0 0;
			z-index: 30;
			visibility: hidden;
			translate: -100% 0;
			transition:
				translate var(--dur-push) var(--ease-push),
				visibility 0s var(--dur-push);
		}

		.menu > :global(nav) {
			visibility: visible;
			transition-delay: 0s;
			translate: 0 0;
		}

		.menu .scrim {
			display: block;
			position: fixed;
			inset: 0;
			z-index: 20;
			background: rgb(0 0 0 / 0.5);
			backdrop-filter: blur(2px);
		}

		.menu-button {
			display: grid;
		}
		.sidebar-toggle {
			display: none;
		}
	}
</style>
