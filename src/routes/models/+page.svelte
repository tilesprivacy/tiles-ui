<script lang="ts">
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import Progress from '#lib/components/Progress.svelte';
	import type { Model } from '#lib/types.ts';
	import { size } from '#lib/format.ts';
	import { describe, isListed, models, running } from '#lib/state/models.svelte.ts';
	import { tiles } from '#lib/state/tiles.svelte.ts';
	import { toasts } from '#lib/state/toasts.svelte.ts';

	const free = $derived(models.list.find(isListed)?.free_disk);

	// the model waiting for confirmation
	let confirming = $state<string | null>(null);

	async function remove(model: Model) {
		confirming = null;
		const unload = model === models.inUse;
		try {
			if (isListed(model) && running(model.download)) {
				await models.pause(model.model!);
			}
			const { freed, current } = await models.remove(model.model!, unload);
			if (!unload) {
				toasts.show(`Deleted ${model.label}, ${size(freed)} freed`);
				return;
			}
			const next = models.list.find((m) => m.model === current);
			toasts.show(
				`Deleted ${model.label}. ${next ? `Chats use ${next.label} now` : 'Download a model to keep chatting'}`
			);
			// the model server stopped with it
			tiles.ping();
		} catch (err) {
			toasts.show((err as Error).message);
		}
	}

	let ejecting = $state(false);

	// picks it, and starts the model server when it's off
	async function run(model: Model) {
		if (model !== models.inUse) await models.use(model.model!);
		if (tiles.server === 'off') await tiles.startServer();
	}

	async function eject() {
		ejecting = true;
		try {
			await tiles.stopServer();
		} finally {
			ejecting = false;
		}
	}

	async function act(work: Promise<void>) {
		try {
			await work;
		} catch (err) {
			toasts.show((err as Error).message);
		}
	}

	// keep the running model at the top
	const active = $derived(tiles.server === 'on' ? models.inUse : undefined);
	const list = $derived(
		active ? [active, ...models.list.filter((m) => m !== active)] : models.list
	);
</script>

<svelte:head><title>Models · Tiles</title></svelte:head>

<section>
	<header>
		<h1>Models</h1>
		<p class="muted">
			Tiles runs these on your computer.
			{#if free != null}<span class="mono-label">{size(free)} free</span>{/if}
		</p>
	</header>
	{#if models.reason}
		<p class="error">{models.reason}</p>
		<button class="plate" onclick={() => models.load()}>Try again</button>
	{:else}
		<ul>
			{#each list as model (model.id)}
				{@const info = describe(model)}
				{@const picked = model === models.inUse}
				{@const download = isListed(model) ? model.download : null}
				{@const paused = download?.state === 'paused'}
				{@const live = model === active && info.ready}
				<li
					id="model-{model.id}"
					class:matched={page.url.hash === '#model-' + encodeURIComponent(model.id)}
					class:live
				>
					<div class="info">
						<h2>
							{model.label}{#if model.default}<span class="mono-label">Default</span>{/if}
						</h2>
						{#if info.size}
							<span class="mono-label muted"
								>{info.size}{#if info.ready && !live}
									· Downloaded{/if}</span
							>
						{/if}
						{#if info.blocked || download?.state === 'failed'}
							<span class="note muted">{info.hint || info.note}</span>
						{/if}
					</div>
					{#if confirming && confirming === model.model}
						<div class="confirm">
							<span
								>{!info.ready
									? 'Discard the download?'
									: picked
										? 'Chats use it. Unload and delete it?'
										: 'Delete it from this computer?'}</span
							>
							<button class="plate ghost" onclick={() => (confirming = null)}>Cancel</button>
							<button class="plate danger" onclick={() => remove(model)}
								>{info.ready ? 'Delete' : 'Discard'}</button
							>
						</div>
					{:else}
						<div class="actions">
							{#if live}
								<span class="chip mono-label"><span class="live-dot"></span>In use</span>
							{/if}
							<div class="buttons">
								{#if picked && info.ready && tiles.server === 'starting'}
									<button class="plate" disabled><span class="spin"></span>Starting…</button>
								{:else if live}
									<button
										class="plate ghost mono-label muted"
										disabled={ejecting}
										onclick={() => act(eject())}
									>
										{#if ejecting}<span class="spin"></span>Ejecting…{:else}Eject{/if}
									</button>
									<span class="divider"></span>
								{:else if info.ready}
									<button class="plate" onclick={() => act(run(model))}>Use model</button>
								{:else if isListed(model) && running(model.download)}
									{#if model.download.state === 'downloading'}
										<button
											class="icon-button"
											title="Pause download"
											aria-label="Pause {model.label} download"
											onclick={() => act(models.pause(model.model))}><Icon name="pause" /></button
										>
										<span class="divider"></span>
									{/if}
								{:else if paused && isListed(model)}
									<button
										class="icon-button"
										title="Resume download"
										aria-label="Resume {model.label} download"
										disabled={info.blocked || !!models.active}
										onclick={() => act(models.download(model.model))}><Icon name="play" /></button
									>
									<span class="divider"></span>
								{:else}
									<button
										class="plate download"
										disabled={info.blocked || !!models.active}
										onclick={() => isListed(model) && act(models.download(model.model))}
									>
										<Icon name="download" />{download?.state === 'failed' ? 'Retry' : 'Download'}
									</button>
								{/if}
								{#if info.ready || paused || (isListed(model) && model.download.state === 'downloading')}
									<button
										class="icon-button delete"
										aria-label={!info.ready
											? 'Discard the ' + model.label + ' download'
											: 'Delete ' + model.label}
										title={!info.ready ? 'Discard' : 'Delete'}
										onclick={() => (confirming = model.model)}><Icon name="trash" /></button
									>
								{/if}
							</div>
						</div>
					{/if}
					{#if download && (running(download) || paused)}
						<div class="progress"><Progress {download} /></div>
					{/if}
				</li>
			{:else}
				<li class="muted">No models available.</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	section {
		display: grid;
		grid-template-columns: minmax(0, var(--thread));
		justify-content: center;
		align-content: start;
		gap: var(--space-24);
		padding: var(--space-32) var(--gutter);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	section > button {
		justify-self: start;
	}
	header,
	.info {
		display: grid;
		gap: var(--space-4);
		overflow-wrap: anywhere;
	}
	h1,
	h2 {
		font-size: var(--fs-read);
		font-weight: 600;
	}
	header p,
	h2 {
		display: flex;
		align-items: baseline;
		flex-wrap: wrap;
		gap: var(--space-4) var(--space-8);
	}
	header p,
	.note {
		font-size: var(--fs-body);
		line-height: var(--lh-small);
	}
	h2 span {
		color: var(--signal);
	}
	ul {
		display: grid;
		gap: var(--space-12);
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-8) var(--space-16);
		padding: var(--space-16);
		scroll-margin-block: var(--space-16);
	}
	.live,
	.matched {
		background: var(--steel);
		clip-path: var(--cut-right);
		position: relative;
	}
	.live::before,
	.matched::before {
		content: '';
		position: absolute;
		inset: var(--space-16) auto var(--space-16) 0;
		width: 2px;
		background: var(--signal);
	}
	.matched {
		background-color: var(--lift);
	}
	.actions {
		display: grid;
		justify-items: end;
		gap: var(--space-8);
	}
	.chip {
		gap: var(--space-8);
		padding: var(--space-4) var(--space-8);
		border: 0;
		color: var(--bone);
		background: var(--void);
	}
	.buttons,
	.confirm {
		display: flex;
		gap: var(--space-8);
		align-items: center;
	}
	.confirm {
		grid-column: 1 / -1;
		flex-wrap: wrap;
	}
	.confirm span {
		flex: 1 0 min(100%, 180px);
	}
	.divider {
		height: 12px;
		width: 1px;
		background: var(--slate);
	}
	.plate {
		border: 0;
	}
	.download {
		min-width: 118px;
		background-color: transparent;
	}
	.download :global(svg) {
		color: var(--slate);
	}
	.download:active:not(:disabled) :global(svg) {
		color: currentColor;
	}
	.danger,
	.delete:hover:not(:disabled) {
		color: var(--alert);
	}
	.progress {
		grid-column: 1 / -1;
		display: grid;
		gap: var(--space-8);
	}
	@media (max-width: 520px) {
		section {
			padding-block: var(--space-16);
		}
		li {
			padding: var(--space-12);
			gap: var(--space-8);
		}
		.actions {
			max-width: 42vw;
		}
		.buttons {
			flex-wrap: wrap;
			justify-content: flex-end;
			gap: var(--space-4);
		}
		.plate {
			min-width: 0;
			padding-inline: var(--space-8);
			gap: var(--space-8);
		}
	}
</style>
