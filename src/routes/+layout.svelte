<script lang="ts">
	import '#lib/styles/base.css';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import { getCurrentWindow } from '@tauri-apps/api/window';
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
	let sidebarMotion = $state<'slide' | 'push'>();
	const lights = desktop()?.titlebar?.lights;
	let fullscreen = $state(false);
	const lightsWidth = $derived(fullscreen ? 0 : lights);

	$effect(() => {
		if (!lights) return;
		const win = getCurrentWindow();
		const check = async () => {
			fullscreen = await win.isFullscreen();
		};
		const resized = win.onResized(check);
		void check();
		return () => {
			void resized.then((unlisten) => unlisten());
		};
	});

	const mobile = new MediaQuery('(max-width: 767px)');
	const sectionTitle = $derived(
		page.url.pathname === '/models'
			? 'Models'
			: page.url.pathname === '/devices'
				? 'Connect a Device'
				: undefined
	);
	const collapsed = $derived(mobile.current ? !menuOpen : !!sectionTitle || !settings.sidebarOpen);

	$effect(() => {
		if (!mobile.current) menuOpen = false;
		sidebarMotion = undefined;
	});

	function openAccount() {
		menuOpen = false;
		settingsDialog?.openAccount();
	}

	function closeOverlays() {
		settingsOpen = false;
		menuOpen = false;
	}

	function toggleSettings() {
		menuOpen = false;
		settingsOpen = !settingsOpen;
	}

	function toggleSidebar() {
		sidebarMotion = mobile.current ? 'slide' : 'push';
		if (settingsOpen) return settingsDialog?.toggleNav();
		if (mobile.current) menuOpen = !menuOpen;
		else settings.sidebarOpen = collapsed;
		searching = false;
	}

	function openChats(e: MouseEvent) {
		if (!sectionTitle) e.preventDefault();
		settingsOpen = false;
		if (mobile.current || collapsed) toggleSidebar();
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

	// the tray can start the window before the account has loaded
	let pendingView = $state<string | null>(null);
	$effect(() => {
		if (!pendingView || tiles.phase !== 'ready' || !settingsDialog) return;
		const view = pendingView;
		pendingView = null;
		if (view === 'account') openAccount();
		if (view === 'chats') {
			if (mobile.current) menuOpen = true;
			else settings.sidebarOpen = true;
		}
	});

	// the menu bar app routes the page without a reload
	$effect(() => {
		const open = (e: Event) => {
			const path = (e as CustomEvent<string>).detail;
			if (typeof path !== 'string' || !path.startsWith('/')) return;
			e.preventDefault();
			if (path === '/?view=account' && tiles.phase === 'ready') {
				openAccount();
				return;
			}
			goto(path);
		};
		window.addEventListener('tiles:open', open);
		return () => window.removeEventListener('tiles:open', open);
	});

	$effect(() => installSmoothScroll());

	afterNavigate(() => {
		pendingView = desktop() ? page.url.searchParams.get('view') : null;
		menuOpen = false;
		searching = false;
		settingsOpen = false;
	});

	// newest first, up goes to a newer chat
	function step(by: number) {
		const at = sessions.list.findIndex((s) => s.id === page.params.id);
		const next = sessions.list[at === -1 ? 0 : at + by];
		if (next) goto(`/chat/${next.id}`);
	}

	function shortcut(e: KeyboardEvent) {
		// dialogs and popovers handle escape first
		if (
			e.key === 'Escape' &&
			!e.defaultPrevented &&
			!document.querySelector('dialog:modal, :popover-open, [data-dropdown-menu-content]')
		) {
			if (searching) searching = false;
			else if (settingsOpen) settingsDialog?.back();
			else if (menuOpen) menuOpen = false;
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
	class:mac={!!lightsWidth}
	style:--lights-width={lightsWidth ? lightsWidth + 'px' : undefined}
>
	{#if desktop()?.titlebar && tiles.phase !== 'ready'}
		<Titlebar />
	{/if}
	<div class="view" data-motion={sidebarMotion}>
		{#if tiles.phase === 'ready'}
			<div class="shell">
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
					onchats={openChats}
					onnavigate={closeOverlays}
				/>
				{#if menuOpen}
					<button
						class="sidebar-scrim"
						aria-label="Close the menu"
						onclick={() => (menuOpen = false)}
					></button>
				{/if}
				<main class:chat={!sectionTitle} inert={settingsOpen || menuOpen}>
					{#if settingsOpen}
						<div class="header-space"></div>
					{:else}
						<Titlebar title={sectionTitle}>
							{#if mobile.current || !sectionTitle}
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
								{#if sectionTitle}
									<a
										href="/"
										class="icon-button"
										aria-label="Close {sectionTitle.toLowerCase()}"
										title="Close {sectionTitle.toLowerCase()}"><Icon name="close" /></a
									>
								{/if}
							{/snippet}
						</Titlebar>
					{/if}
					{#if !sectionTitle}
						<div class="actions">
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
			<Settings bind:this={settingsDialog} bind:open={settingsOpen} {toggleSidebar} />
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
	.mac {
		--lights-gap: max(0px, calc(var(--lights-width) / var(--zoom) - var(--rail)));
	}
	.mac :global(.rail) {
		margin-top: var(--header);
		box-shadow: 0 calc(-1 * var(--hairline)) var(--rule);
	}
	.mac :global(.brand-wrap) {
		height: 36px;
		margin-bottom: var(--space-4);
	}
	.mac :global(.brand) {
		justify-content: flex-end;
	}
	.mac :global(.sidebar-panel header),
	.mac :global(.sidebar-panel h2.mono-label),
	.mac .shell:has(:global(.sidebar-panel.collapsed)) main :global(header.frame),
	.mac :global(dialog:has(.sidebar-panel.collapsed) header.frame) {
		padding-left: calc(var(--lights-gap) + var(--space-12));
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
</style>
