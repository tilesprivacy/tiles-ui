<script lang="ts">
	import { tick } from 'svelte';
	import Titlebar from './Titlebar.svelte';
	import EngineSettings from './EngineSettings.svelte';
	import Icon from './Icon.svelte';
	import InferenceSettings from './InferenceSettings.svelte';
	import Account from './Account.svelte';
	import Plans from './Plans.svelte';
	import License from './License.svelte';
	import Logo from './Logo.svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { api } from '#lib/api.ts';
	import { inference } from '#lib/state/inference.svelte.ts';
	import { defaultSettings, settings, type Settings } from '#lib/state/settings.svelte.ts';
	import { toasts } from '#lib/state/toasts.svelte.ts';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	let dialog: HTMLDialogElement;
	const tabs = ['General', 'Display', 'Engine', 'Inference', 'Account', 'About'] as const;
	const pages = ['Plans', 'License'] as const;
	let tab = $state<(typeof tabs)[number] | (typeof pages)[number]>('General');
	const nested = $derived(tab === 'Plans' || tab === 'License');

	let activated = $state(false);
	const narrow = new MediaQuery('(max-width: 767px)');
	let collapsed = $state(false);
	let menu = $state(false);
	const showNav = $derived(narrow.current ? menu : !collapsed);

	export function back() {
		if (nested) return openAccount();
		open = false;
	}

	export function openAccount() {
		open = true;
		return select('Account', true);
	}

	async function toggleNav() {
		if (!narrow.current) {
			collapsed = !collapsed;
			return;
		}
		menu = !menu;
		await tick();
		if (menu) dialog.querySelector<HTMLButtonElement>('nav .on')?.focus();
	}

	async function select(name: typeof tab, focusHeading = narrow.current) {
		if (name !== 'License') activated = false;
		tab = name;
		menu = false;
		if (focusHeading) {
			await tick();
			dialog.querySelector<HTMLElement>('h3')?.focus();
		}
	}

	$effect(() => {
		if (open && !dialog.open) dialog.show();
		if (!open && dialog.open) {
			menu = false;
			if (nested) tab = 'Account';
			activated = false;
			dialog.close();
			if (document.activeElement === document.body) {
				document.getElementById('open-settings')?.focus();
			}
		}
	});

	async function releaseVersion() {
		try {
			const { version } = await api<{ version: string }>('version');
			if (/^\d+\.\d+\.\d+\S*$/.test(version)) return 'Version ' + version;
		} catch {
			// older daemons don't expose their version through tilekit
		}
		return 'UI version ' + __UI_VERSION__;
	}

	const resetInference = () => inference.resetAll().catch((err: Error) => toasts.show(err.message));

	const links = [
		['Read the docs', 'tiles.run/book', 'https://tiles.run/book'],
		[
			'Report an issue',
			'github.com/tilesprivacy/tiles',
			'https://github.com/tilesprivacy/tiles/issues'
		]
	];

	const rows: Record<string, [keyof Settings, string, string][]> = {
		General: [
			[
				'sendOnEnter',
				'Send with Enter',
				'Press Enter to send and Shift+Enter for a new line. Turn off to swap these shortcuts.'
			],
			[
				'followReply',
				'Follow replies',
				'Scroll automatically as replies appear. Scroll up to stop.'
			]
		],
		Display: [
			[
				'openReasoning',
				'Expand reasoning automatically',
				'Show reasoning as it appears. Turn off to expand it manually.'
			],
			[
				'toolDetails',
				'Expand tool details automatically',
				'Show tool details in full. Turn off to expand them manually.'
			],
			[
				'userMarkdown',
				'Format your messages',
				'Show headings, lists, and other Markdown formatting in your messages.'
			],
			[
				'fullCode',
				'Expand code blocks',
				'Show code blocks at full height. Turn off to scroll within long blocks.'
			],
			[
				'sidebarOpen',
				'Keep the sidebar open',
				'Turn off to collapse the sidebar into a narrow bar.'
			]
		]
	};

	function reset() {
		if (tab === 'Inference') return resetInference();
		for (const [key] of rows[tab]) settings[key] = defaultSettings[key];
	}
</script>

{#snippet item(name: typeof tab)}
	<button
		class="nav-item"
		disabled={name === 'Plans' && activated}
		class:on={tab === name}
		aria-pressed={tab === name}
		onclick={() => select(name)}>{name}</button
	>
{/snippet}

{#snippet release()}
	<a
		class="release"
		href="https://tiles.run/about"
		target="_blank"
		rel="noreferrer"
		aria-label="About Tiles on the web"
	>
		<Logo size={32} />
		<span
			>{tab === 'About' ? 'Tiles' : 'Tiles release'}
			<small class="mono-label muted">
				{#await releaseVersion() then label}{label}{/await}
			</small>
		</span>
	</a>
{/snippet}

<dialog bind:this={dialog} aria-label="Settings" class:showNav onclose={() => (open = false)}>
	{#if open}
		{#if showNav}
			<nav aria-label="Settings sections">
				<h2 class="mono-label muted">Settings</h2>
				{#each tabs as name (name)}
					{@render item(name)}
					{#if name === 'Account' && (tab === 'Account' || nested)}
						<div class="pages">
							{#each pages as page}
								{@render item(page)}
							{/each}
						</div>
					{/if}
				{/each}
			</nav>
		{/if}
		<Titlebar
			title={(nested && narrow.current ? '' : 'Settings / ') + (nested ? 'Account / ' : '') + tab}
			onback={back}
		>
			<button
				class="icon-button"
				aria-label={showNav ? 'Hide settings menu' : 'Show settings menu'}
				aria-expanded={showNav}
				onclick={toggleNav}
			>
				<Icon name="sidebar" />
			</button>
			{#snippet webClose()}
				<button class="icon-button" aria-label="Close settings" onclick={() => (open = false)}
					><Icon name="close" /></button
				>
			{/snippet}
		</Titlebar>
		{#key tab}
			<div class="body" inert={narrow.current && menu}>
				<section aria-label={tab} class:plans={tab === 'Plans'}>
					{#if tab !== 'Plans'}
						<h3 tabindex="-1">{tab === 'License' ? 'Activate Tiles Upgrade' : tab}</h3>
					{/if}
					{#if tab === 'Engine'}
						<EngineSettings />
					{:else if tab === 'Account'}
						<Account onpage={(page) => select(page, true)}>
							{@render release()}
						</Account>
					{:else if tab === 'Plans'}
						<Plans onlicense={() => select('License', true)} />
					{:else if tab === 'License'}
						<Account>
							<License onback={openAccount} bind:activated narrow={narrow.current} />
						</Account>
					{:else if tab === 'About'}
						{@render release()}
						<div class="links">
							{#each links as [label, where, href] (href)}
								<a class="link" {href} target="_blank" rel="noreferrer">
									<span>{label}<small class="muted">{where}</small></span>
									<Icon name="externalLink" />
								</a>
							{/each}
						</div>
						<p class="legal muted">© 2026 Tiles Privacy Technologies Pvt. Ltd.</p>
					{:else}
						{#if tab === 'Inference'}
							<InferenceSettings />
						{:else}
							{#each rows[tab] as [key, label, hint] (key)}
								<label class="row" title={hint}>
									<span hidden id="hint-{key}">{hint}</span>
									{label}
									<input
										type="checkbox"
										role="switch"
										aria-describedby="hint-{key}"
										bind:checked={settings[key]}
									/>
								</label>
							{/each}
						{/if}
						<div class="row reset">
							<span>Reset to defaults</span>
							<button
								class="plate"
								disabled={tab === 'Inference' && !inference.changed.length}
								onclick={reset}
							>
								<Icon name="reset" />Reset to defaults
							</button>
						</div>
					{/if}
				</section>
			</div>
		{/key}
	{/if}
</dialog>

<style>
	dialog {
		position: fixed;
		inset: var(--titlebar, 0px) 0 0 var(--rail);
		width: auto;
		height: auto;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: var(--void);
		color: var(--bone);
		z-index: 15;
	}
	dialog[open] {
		display: grid;
		grid-template: var(--header) minmax(0, 1fr) / minmax(0, 1fr);
	}
	nav {
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
		overflow-y: auto;
		padding: 0 var(--space-16) var(--space-12);
		border-right: var(--hairline) solid var(--rule);
	}
	.plans {
		max-width: 848px;
	}
	.pages {
		display: grid;
		gap: 4px;
		padding-left: 36px;
		position: relative;
	}
	.pages::before,
	.pages::after {
		content: '';
		position: absolute;
		left: 16px;
		width: 20px;
		border: solid var(--rule);
		border-width: 0 0 1px 1px;
		height: 19px;
	}
	.pages::after {
		top: 19px;
		height: 42px;
	}
	nav button {
		flex: none;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: var(--space-8);
		border-bottom: var(--hairline) solid var(--rule);
		padding-inline: var(--space-12);
		flex: 0 0 var(--header);
		margin: 0 calc(-1 * var(--space-16)) var(--space-4);
	}

	.body {
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: var(--space-32);
	}
	section {
		max-width: var(--thread);
		margin-inline: auto;
	}
	h3 {
		font-size: var(--fs-read);
		font-weight: 600;
		margin-bottom: var(--space-24);
	}
	.row,
	.link,
	.release {
		display: flex;
		align-items: center;
		gap: var(--space-16);
		font-weight: 600;
		cursor: pointer;
		text-decoration: none;
	}
	.row {
		justify-content: space-between;
		padding-block: var(--space-16);
		box-shadow: inset 0 -1px var(--rule);
	}
	.reset {
		margin-top: var(--space-24);
		cursor: default;
	}
	.reset button {
		padding: var(--space-12) var(--space-16);
		min-width: 174px;
		border: 0;
	}
	.release {
		width: fit-content;
	}
	.release small {
		display: block;
		margin-top: var(--space-4);
	}
	.links {
		display: grid;
		gap: var(--space-12);
		margin-block: var(--space-24);
	}
	.link {
		justify-content: space-between;
		gap: var(--space-12);
		padding: var(--space-16);
		background: transparent;
		clip-path: var(--cut-right);
		overflow-wrap: anywhere;
		transition: background-color var(--dur-state);
	}
	.link:hover,
	.link:focus-visible {
		background-color: var(--steel);
	}
	.link:focus-visible {
		outline-offset: -2px;
	}
	.link :global(svg) {
		color: var(--slate);
		flex: none;
	}
	.link small,
	.legal {
		display: block;
		font: 400 var(--fs-body)/var(--lh-small) var(--font-ui);
	}
	@media (min-width: 768px) {
		dialog.showNav {
			grid-template-columns: min(var(--settings-sidebar), 40vw) minmax(0, 1fr);
		}
		nav {
			grid-row: 1 / 3;
		}
		button[aria-expanded]:not(:hover) {
			background: transparent;
			color: var(--slate);
		}
	}
	@media (max-width: 960px) {
		.body {
			padding: var(--space-24);
		}
	}
	@media (max-width: 767px) {
		dialog {
			left: 0;
		}
		nav,
		.body {
			grid-column: 1;
			grid-row: 2;
		}
		nav {
			background: var(--void);
			z-index: 1;
			padding-top: var(--space-12);
			border: 0;
		}
		h2 {
			display: none;
		}
		.body {
			padding: var(--space-16);
		}
	}
	@media (max-width: 480px) {
		.reset span {
			display: none;
		}
		.reset button {
			width: 100%;
			justify-content: center;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.body {
			animation: fade-in var(--dur-state) ease-out;
		}
	}
</style>
