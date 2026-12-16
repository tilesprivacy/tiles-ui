<script lang="ts">
	import GpuCard from './GpuCard.svelte';
	import Icon from './Icon.svelte';
	import Progress from './Progress.svelte';
	import { size } from '#lib/format.ts';
	import { about, engine, installing } from '#lib/state/engine.svelte.ts';
	import { toasts } from '#lib/state/toasts.svelte.ts';
	import type { EngineChoice, EngineName } from '#lib/types.ts';

	const status = $derived(engine.status);
	// the engine waiting for confirmation
	let confirming = $state<EngineName | null>(null);
	const install = $derived(status?.download);
	const busy = $derived(!!install && installing(install));

	const choices = $derived(
		(status?.engines ?? []).toSorted(
			(a, b) => Number(b.engine === engine.running) - Number(a.engine === engine.running)
		)
	);

	engine.load();

	async function act(work: () => Promise<unknown>) {
		try {
			await work();
		} catch (err) {
			toasts.show((err as Error).message);
		}
	}

	const onDisk = (choice: EngineChoice) =>
		choice.download === 0 || status?.installed?.engine === choice.engine;

	// show progress on the matching engine
	const installOf = (name: EngineName) =>
		install && 'engine' in install && install.engine === name && install.state !== 'done'
			? install
			: undefined;

	function use(choice: EngineChoice) {
		act(async () => {
			// a different engine may have been picked while paused
			if (status?.engine !== choice.engine || install?.state === 'failed')
				await engine.select(choice.engine);
			if (!onDisk(choice)) await engine.download();
		});
	}

	async function remove(choice: EngineChoice) {
		confirming = null;
		await act(async () => {
			if (install?.state === 'downloading') await engine.pause();
			const freed = await engine.delete();
			toasts.show(
				status?.installed?.engine === choice.engine
					? `Deleted ${choice.label}, ${size(freed)} freed`
					: `Discarded ${choice.label} download, ${size(freed)} freed`
			);
		});
	}

	// switching off auto keeps the current engine
	const automatic = (on: boolean) =>
		act(() => engine.select(on ? 'auto' : (engine.running ?? status!.engine)));
</script>

{#if engine.reason && !status}
	<p class="error">{engine.reason}</p>
	<button class="plate" onclick={() => engine.load()}>Try again</button>
{:else if status}
	<section>
		<h4 class="mono-label muted">Hardware</h4>
		{#each status.gpus.filter((g) => g.name) as gpu, i (i)}
			<GpuCard {gpu} driver={status.nvidia_driver} />
		{:else}
			<GpuCard apple={engine.apple} />
		{/each}
	</section>

	{#if status.override}
		<p class="override tile">
			Replies use the llama-server set in TILES_LLAMA_SERVER_BIN, whatever is picked here.
			<span class="mono">{status.override}</span>
		</p>
	{/if}

	<section class="acceleration">
		<div class="head mono-label muted">
			<h4>Hardware acceleration</h4>
			<span>Runtime: llama.cpp · {status.llama_cpp}</span>
		</div>
		{#if !engine.apple}
			<label class="auto">
				<span
					>Pick the engine automatically
					<small class="muted"
						>{status.pick === 'auto'
							? 'Tiles picks ' + engine.label(status.auto) + ' for this computer.'
							: 'You choose which engine Tiles uses.'}</small
					>
				</span>
				<input
					type="checkbox"
					role="switch"
					checked={status.pick === 'auto'}
					disabled={busy}
					onchange={(e) => automatic(e.currentTarget.checked)}
				/>
			</label>
		{/if}

		{#each choices as choice (choice.engine)}
			{@const live = engine.running === choice.engine}
			{@const own = installOf(choice.engine)}
			{@const installed = status.installed?.engine === choice.engine && choice.download > 0}
			<article class:live aria-label={choice.label}>
				<div class="description">
					<h5>{choice.label}</h5>
					<p class="muted">{choice.unavailable ?? about[choice.engine]}</p>
				</div>
				{#if confirming === choice.engine}
					<p class="ask">
						{installed
							? `Delete ${choice.label} and any partial engine downloads? Models will use the CPU.`
							: status.installed
								? `Discard ${choice.label} download? This also removes ${engine.label(status.installed.engine)} from disk.`
								: `Discard the ${choice.label} download?`}
					</p>
					<div class="actions">
						<button class="plate ghost" onclick={() => (confirming = null)}>Cancel</button>
						<button class="plate danger" onclick={() => remove(choice)}
							>{installed ? 'Delete' : 'Discard'}</button
						>
					</div>
				{:else if own?.state === 'downloading' || own?.state === 'paused'}
					<div class="actions">
						{#if own.state === 'downloading'}
							<button
								class="icon-button"
								title="Pause download"
								aria-label="Pause {choice.label} download"
								onclick={() => act(() => engine.pause())}><Icon name="pause" /></button
							>
						{:else}
							<button
								class="icon-button"
								title="Resume download"
								aria-label="Resume {choice.label} download"
								onclick={() => use(choice)}><Icon name="play" /></button
							>
						{/if}
						<span class="divider"></span>
						<button
							class="icon-button delete"
							aria-label="Discard {choice.label} download"
							title="Discard"
							onclick={() => (confirming = choice.engine)}><Icon name="trash" /></button
						>
					</div>
					<div class="progress"><Progress download={own} /></div>
				{:else if own?.state === 'unpacking' || own?.state === 'checking'}
					<span class="wait muted" role="status">
						<span class="spin"></span>
						{own.state === 'unpacking' ? 'Unpacking…' : 'Checking it runs here…'}
					</span>
				{:else if own?.state === 'failed'}
					<p class="error">{own.reason}</p>
					<button class="plate" disabled={busy} onclick={() => use(choice)}>Try again</button>
				{:else if !choice.unavailable}
					<div class="actions">
						{#if !live}
							{#if choice.download}
								<span class="mono-label muted">{size(choice.download)}</span>
							{/if}
							<button class="plate" disabled={busy} onclick={() => use(choice)}>
								{#if installed || !choice.download}Use{:else}<Icon name="download" />Download{/if}
							</button>
						{/if}
						{#if installed && !live}
							<button
								class="icon-button delete"
								aria-label="Delete {choice.label}"
								title="Delete"
								disabled={busy}
								onclick={() => (confirming = choice.engine)}><Icon name="trash" /></button
							>
						{/if}
						{#if live}
							<span class="chip mono-label muted"><span class="live-dot"></span>In use</span>
						{/if}
					</div>
				{/if}
			</article>
		{/each}
		{#if install?.state === 'downloading'}<p class="muted">
				Pause the download to switch engines.
			</p>{/if}
	</section>
{:else}
	<span class="spin"></span>
{/if}

<style>
	section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-8);
		margin-block: var(--space-12) var(--space-4);
		overflow-wrap: anywhere;
	}
	.acceleration {
		margin-top: var(--space-16);
		gap: var(--space-16);
	}
	.head,
	.auto,
	article,
	.actions,
	.wait {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-8) var(--space-16);
	}
	.head,
	article,
	.actions {
		flex-wrap: wrap;
	}
	.head h4 {
		font: inherit;
	}
	.auto {
		padding-block: var(--space-16);
		border-bottom: var(--hairline) solid var(--rule);
		font-weight: 600;
		cursor: pointer;
	}
	small,
	p,
	.wait,
	.override {
		font-size: var(--fs-body);
		font-weight: 400;
		line-height: var(--lh-small);
	}
	small {
		display: block;
	}
	.override {
		padding: var(--space-12);
		overflow-wrap: anywhere;
	}
	.override .mono {
		display: block;
	}
	article {
		padding: var(--space-16);
	}
	.live {
		background-color: var(--steel);
		clip-path: var(--cut-right);
	}
	.description {
		flex: 1 1 184px;
		min-width: 0;
	}
	h5 {
		font-size: var(--fs-read);
		font-weight: 600;
	}
	.actions {
		justify-content: flex-end;
		margin-left: auto;
	}
	.divider {
		height: 12px;
		width: 1px;
		background: var(--slate);
	}
	.chip {
		border: 0;
		gap: var(--space-8);
		padding: var(--space-4) var(--space-8);
		background-color: var(--void);
	}
	.live-dot {
		width: 8px;
		height: 8px;
	}
	.plate {
		border: 0;
	}
	.plate :global(svg) {
		color: var(--slate);
	}
	.plate:active:not(:disabled) :global(svg) {
		color: currentColor;
	}
	.danger,
	.delete:hover:not(:disabled) {
		color: var(--alert);
	}
	.progress {
		flex: 1 0 100%;
		display: grid;
		gap: var(--space-8);
		min-width: 0;
	}
	.ask,
	.error {
		flex-basis: 100%;
	}
	.wait {
		gap: var(--space-8);
	}
	@media (hover: hover) and (pointer: fine) {
		.live:not(:hover, :focus-within) .delete {
			opacity: 0;
		}
	}
	@media (max-width: 520px) {
		article {
			padding: var(--space-12);
			gap: var(--space-8);
		}
		.actions {
			gap: var(--space-8);
		}
		.description {
			flex-basis: 128px;
		}
	}
</style>
