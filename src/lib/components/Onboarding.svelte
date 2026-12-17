<script lang="ts">
	import GpuCard from './GpuCard.svelte';
	import Icon from './Icon.svelte';
	import Logo from './Logo.svelte';
	import ModelPicker from './ModelPicker.svelte';
	import Progress from './Progress.svelte';
	import { percent, size, vram } from '#lib/format.ts';
	import { about, engine, installing } from '#lib/state/engine.svelte.ts';
	import { describe, isListed, models, running } from '#lib/state/models.svelte.ts';
	import { tiles } from '#lib/state/tiles.svelte.ts';
	import type { EngineName } from '#lib/types.ts';

	let step = $state(1);
	let busy = $state(false);
	let error = $state('');
	let nickname = $state('');
	let handle = $state('');
	let signIn: AbortController | null = $state(null);
	let picked = $state<string | null>(null);
	let started = $state<string | null>(null);

	const chosen = $derived(models.list.find((m) => m.model === picked));
	const listed = $derived(chosen && isListed(chosen) ? chosen : undefined);
	const info = $derived(chosen ? describe(chosen) : undefined);
	const free = $derived(listed?.free_disk ?? models.list.find(isListed)?.free_disk);
	const gpuSetup = $derived(engine.status);
	// keep the recommendation when switching back from the CPU
	const best = $derived(
		gpuSetup?.engines.find((e) => e.engine === gpuSetup.auto && !e.unavailable)
	);
	// engines to download instead, the CPU has its own button
	const others = $derived(
		gpuSetup?.engines.filter((e) => !e.unavailable && e.download > 0 && e !== best) ?? []
	);
	let pickedEngine = $state<EngineName | null>(null);
	let othersOpen = $state(false);
	const chosenEngine = $derived(others.find((e) => e.engine === pickedEngine) ?? best);
	const engineInstall = $derived(gpuSetup?.download);
	const showChoices = $derived(
		!!best?.download &&
			engineInstall &&
			!installing(engineInstall) &&
			(gpuSetup?.needs_download || gpuSetup?.engine === 'cpu')
	);

	$effect(() => {
		if (step !== 3) return;
		engine.load();
	});

	$effect(() => {
		// a custom server already has an engine
		if (step === 3 && gpuSetup?.override) step = 4;
	});

	$effect(() => {
		if (step !== 4) return;
		models.load();
		models.watch();
	});

	$effect(() => {
		if (step === 4 && !picked)
			picked = models.inUse?.model ?? models.list.find(isListed)?.model ?? null;
	});

	function enter(section: HTMLElement) {
		section.closest('main')?.scrollTo(0, 0);
		if (matchMedia('(pointer: fine)').matches)
			section.querySelector<HTMLInputElement>('form input')?.focus();
	}

	function move(next: number) {
		error = '';
		step = next;
	}

	async function attempt(work: () => Promise<unknown>) {
		busy = true;
		error = '';
		try {
			await work();
		} catch (err) {
			error = (err as Error).message;
		} finally {
			busy = false;
		}
	}

	const createAccount = () =>
		attempt(async () => {
			await tiles.createAccount(nickname.trim());
			await tiles.loadAtproto();
			step = tiles.atproto ? 3 : 2;
		});

	async function connect() {
		const tab = window.open('', '_blank');
		signIn = new AbortController();
		await attempt(async () => {
			await tiles.signIn(handle, tab, signIn!.signal);
			if (tiles.atproto) step = 3;
		});
		if (!tiles.atproto) tab?.close();
		signIn = null;
	}

	// the engine downloads in the background while a model is picked
	const downloadEngine = () =>
		attempt(async () => {
			if (!chosenEngine) return;
			if (chosenEngine.engine !== gpuSetup?.engine || engineInstall?.state === 'failed')
				await engine.select(chosenEngine.engine);
			if (engine.status?.needs_download) await engine.download();
			step = 4;
		});
	const useCpu = () => attempt(() => engine.select('cpu').then(() => (step = 4)));

	const download = () =>
		attempt(async () => {
			if (!picked) return;
			const model = picked;
			await models.downloadToUse(model);
			started = model;
		});
	const use = () => attempt(() => models.use(picked!).then(finish));
	const pause = () => attempt(() => models.pause(picked!));

	// finish booting, this starts the model server
	const finish = () => tiles.boot();

	// a model downloaded here moves setup on once it's done
	$effect(() => {
		if (step === 4 && started && started === picked && info?.ready) finish();
	});
</script>

<main>
	<div class="stage">
		<div class="brand">
			<Logo />{#if step === 4 || (step === 3 && engine.apple)}Tiles{/if}
		</div>
		<div class="steps mono-label muted" aria-live="polite">
			{#each [1, 2, 3, 4] as n (n)}<i class:on={n <= step}></i>{/each}
			<span>Step {step} of 4</span>
			{#if step === 4 && !gpuSetup?.override}
				<button class="back" disabled={busy} onclick={() => move(3)}
					><Icon name="back" />Back</button
				>
			{/if}
		</div>
		{#key step}
			<section use:enter>
				{#if step === 1}
					<header>
						<h1>Welcome to Tiles</h1>
						<p>Pick a nickname. It stays on this device.</p>
					</header>
					<form
						class="stack"
						onsubmit={(e) => {
							e.preventDefault();
							if (!busy && nickname.trim()) createAccount();
						}}
					>
						<input
							class="field"
							aria-label="Nickname"
							bind:value={nickname}
							placeholder="Nickname"
							maxlength="64"
							required
							pattern={String.raw`.*\S.*`}
						/>
						<button class="plate primary" disabled={busy}>
							{#if busy}<span class="spin"></span>{:else}<Icon name="user" />{/if}
							Create a local account
						</button>
					</form>
				{:else if step === 2}
					<header>
						<h1>Connect your Atmosphere account</h1>
						<p>
							Connect your Bluesky or AT Protocol account to share private or public chat links. You
							can also connect later in Settings.
						</p>
					</header>
					<form
						onsubmit={(e) => {
							e.preventDefault();
							if (!busy && handle.trim()) connect();
						}}
					>
						<input
							class="field handle"
							aria-label="Bluesky or AT Protocol handle"
							bind:value={handle}
							oninput={() => (error = '')}
							placeholder="@ alice.bsky.social"
							autocapitalize="off"
							spellcheck="false"
							disabled={!!signIn}
							required
							pattern={String.raw`.*[^@\s].*`}
						/>
						{#if error}
							<p class="error" role="alert">
								Couldn’t connect to Atmosphere. Check your handle and internet connection, then try
								again.
							</p>
						{/if}
						{#if signIn}
							<div class="wait" role="status">
								<span class="spin"></span>
								{tiles.authorizing
									? 'Waiting for your browser…'
									: 'Getting the sign-in page ready…'}
								<button type="button" class="plate ghost" onclick={() => signIn?.abort()}
									>Cancel</button
								>
							</div>
						{:else}
							<div class="row">
								<button type="button" class="plate ghost" onclick={() => move(3)}
									>Skip for now</button
								>
								<button class="plate primary" disabled={busy}
									>{#if error}<Icon name="reset" />Try again{:else}Connect account{/if}</button
								>
							</div>
						{/if}
					</form>
				{:else if step === 3}
					<header>
						{#if engine.apple}
							<h1>Your GPU is ready</h1>
							<p>Tiles automatically uses Metal to run models on your Mac’s GPU.</p>
						{:else}
							<h1>Set up your GPU</h1>
							<p>
								Tiles runs models on your GPU when it can. That takes a one-time engine download.
							</p>
						{/if}
					</header>
					{#if engine.reason && !gpuSetup}
						<p class="error" role="alert">{engine.reason}</p>
						<button class="plate" onclick={() => engine.load()}>Try again</button>
					{:else if !gpuSetup || !engineInstall}
						<span class="spin" role="status" aria-label="Checking hardware"></span>
					{:else}
						<div class="stack">
							<GpuCard gpu={engine.gpu} driver={gpuSetup.nvidia_driver} apple={engine.apple} />
							{#if engine.apple}
								<div class="metal">
									<div>
										Metal
										<p class="small muted">Included with Tiles. No extra download needed.</p>
									</div>
									<span class="mono-label muted"><i class="live-dot"></i>In use</span>
								</div>
							{:else if installing(engineInstall)}
								<p class="muted small">{engine.label(gpuSetup.engine)} is installing.</p>
							{:else if !showChoices || !best}
								<p class="muted small">
									{gpuSetup.engine === 'cpu'
										? 'Models run on the CPU. You can pick an engine any time in Settings.'
										: `${engine.label(gpuSetup.engine)} is ready.`}
								</p>
							{:else}
								<label class="summary" class:selected={chosenEngine === best}>
									<input
										type="radio"
										name="engine"
										checked={chosenEngine === best}
										disabled={busy}
										onchange={() => (pickedEngine = null)}
									/>
									<span class="description"
										><strong>{best.label}</strong><span class="small">{about[best.engine]}</span
										></span
									>
									<span class="meta mono-label muted"
										><span class="recommended">Recommended</span>{size(best.download)}</span
									>
								</label>
								{#if others.length}
									<details bind:open={othersOpen}>
										<summary>Other engines <Icon name="chevron" /></summary>
										{#each others as other (other.engine)}
											<label class="option">
												<input
													type="radio"
													name="engine"
													checked={chosenEngine === other}
													disabled={busy}
													onchange={() => (pickedEngine = other.engine)}
												/>
												<span
													><strong>{other.label}</strong><span class="small muted"
														>{about[other.engine]}</span
													></span
												>
												<span class="mono-label muted">{size(other.download)}</span>
											</label>
										{/each}
									</details>
								{/if}
								<div class="row">
									<button class="plate ghost" disabled={busy} onclick={useCpu}
										>Use CPU instead</button
									>
									<button
										class="plate primary"
										disabled={busy || !chosenEngine}
										onclick={downloadEngine}
									>
										{gpuSetup.installed?.engine === chosenEngine?.engine ? 'Use' : 'Download'}
										{chosenEngine?.label}
									</button>
								</div>
							{/if}
						</div>
						{#if !showChoices}
							<button class="plate primary" onclick={() => move(4)}>Continue</button>
						{/if}
					{/if}
				{:else}
					<header>
						<h1>Download your model</h1>
						<p>Tiles runs this model locally on your computer. Nothing you type leaves it.</p>
					</header>
					{#if models.reason}
						<p class="error" role="alert">{models.reason}</p>
						<button class="plate" onclick={() => models.load()}>Try again</button>
					{:else if listed && running(listed.download)}
						<div class="stack" role="status">
							<strong>{listed.label}</strong>
							<Progress download={listed.download} />
						</div>
						<div class="row">
							<button class="plate ghost" disabled={busy} onclick={pause}>Pause</button>
							<button class="plate primary" disabled={busy} onclick={finish}
								>Explore Tiles meanwhile</button
							>
						</div>
					{:else}
						<div class="model">
							<div class="summary selected">
								<ModelPicker
									options={models.list}
									bind:value={picked}
									disabled={busy}
									vram={gpuSetup?.engine === 'cpu' ? null : engine.usableVram}
									gpuLabel={!engine.apple && engine.gpu?.vram
										? `${vram(engine.gpu.vram)} GPU`
										: 'GPU'}
								/>
							</div>
							{#if free != null}<p class="mono-label muted">{size(free)} free</p>{/if}
							{#if info?.hint}<p class="small muted">{info.hint}</p>{/if}
						</div>
						<div class="stack">
							{#if info?.ready}
								<button class="plate primary" disabled={busy} onclick={use}>Start</button>
							{:else}
								<button
									class="plate primary"
									disabled={busy || !listed || info?.blocked || !!models.active}
									onclick={download}
								>
									<Icon name="download" />
									{listed?.download.state === 'paused' ? 'Continue download' : 'Download and start'}
								</button>
							{/if}
							<button class="plate ghost skip" disabled={busy} onclick={finish}>Skip for now</button
							>
						</div>
					{/if}
					{#if engineInstall?.state === 'failed'}
						<p role="alert" class="error">{engineInstall.reason}</p>
					{:else if engineInstall?.state === 'downloading'}
						<p class="muted small">
							{engine.label(engineInstall.engine)} is downloading in the background, {percent(
								engineInstall.done,
								engineInstall.total
							)}%
						</p>
					{/if}
				{/if}
				{#if error && step !== 2}<p role="alert" class="error">{error}</p>{/if}
			</section>
		{/key}
	</div>
</main>

<style>
	.brand {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}
	main {
		height: 100%;
		display: grid;
		align-content: safe center;
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: calc(var(--titlebar, 0px) + var(--space-24)) var(--space-24) var(--space-24);
	}

	.stage {
		width: min(440px, 100%);
		min-height: min(488px, calc(100dvh - var(--titlebar, 0px) - 48px));
		margin: 0 auto;
		overflow-wrap: anywhere;
	}

	.steps,
	.back,
	.wait,
	.metal,
	.metal span {
		display: flex;
		align-items: center;
	}

	.steps {
		height: 24px;
		gap: var(--space-4);
		margin-top: var(--space-16);
	}
	.steps i {
		width: 24px;
		height: 2px;
		background: var(--rule);
		transition: background var(--dur-state);
	}
	.steps i.on {
		background: var(--signal);
	}
	.steps span {
		margin-left: var(--space-8);
	}
	.back {
		margin-left: auto;
		gap: var(--space-8);
		text-transform: inherit;
		letter-spacing: inherit;
		min-height: 24px;
	}
	.back:hover {
		color: var(--bone);
	}

	section,
	form,
	.stack,
	.model,
	header {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-24);
	}
	section {
		margin-top: var(--space-24);
		animation: surface-in var(--dur-push) var(--ease-push);
	}
	.stack {
		gap: var(--space-12);
	}
	header,
	.model {
		gap: var(--space-8);
	}
	h1,
	strong {
		font-size: var(--fs-title);
		font-weight: 600;
	}
	header p {
		color: var(--slate);
	}
	header p,
	.small,
	.wait {
		font-size: var(--fs-body);
		line-height: var(--lh-small);
	}
	.field {
		height: 44px;
	}
	.handle {
		font: 500 var(--fs-label)/var(--lh-label) var(--font-mono);
		letter-spacing: var(--tracking-chip);
	}
	.handle::placeholder {
		text-transform: uppercase;
	}
	.plate {
		min-height: 46px;
		white-space: normal;
	}
	.ghost {
		color: var(--slate);
	}
	.skip {
		min-height: 30px;
		padding: var(--space-4);
	}
	.row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-12);
	}
	.row .plate {
		min-height: 44px;
	}
	.wait {
		gap: var(--space-12);
	}
	.wait button {
		margin-left: auto;
	}
	.metal {
		background: var(--steel);
		clip-path: var(--cut-right);
		padding: var(--space-16);
		justify-content: space-between;
		gap: var(--space-8);
	}
	.metal span {
		gap: var(--space-8);
		padding: var(--space-4) var(--space-12);
		background: var(--void);
		white-space: nowrap;
	}
	.summary {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-12);
		clip-path: var(--cut-right);
		background: var(--steel);
		padding: var(--space-12) var(--space-16) var(--space-12) 34px;
		cursor: pointer;
		transition: background-color var(--dur-state);
	}
	.summary:hover {
		background: var(--lift);
	}
	.summary:has(:focus-visible) {
		outline: 1px solid var(--signal);
		outline-offset: -2px;
	}
	.summary.selected::before {
		content: '';
		position: absolute;
		inset: 12px auto 12px 0;
		width: 2px;
		background: var(--signal);
	}
	.summary input {
		position: absolute;
		opacity: 0;
	}
	.model .summary {
		min-height: 83px;
		padding: 0;
		overflow: visible;
		clip-path: none;
		background: transparent;
	}
	.model .summary:hover {
		background: transparent;
	}
	.model .summary.selected::before {
		display: none;
	}
	.description {
		max-width: 199px;
	}
	.summary :global(.recommended) {
		color: var(--signal);
		box-shadow: inset 0 0 0 1px;
		padding: 2px var(--space-8);
	}
	.meta {
		display: grid;
		align-self: stretch;
		justify-items: end;
		align-content: space-between;
	}
	.option {
		display: grid;
		align-items: center;
		gap: var(--space-12);
		grid-template-columns: auto 1fr auto;
		cursor: pointer;
		padding-block: var(--space-8);
	}
	.option:hover {
		background: var(--steel);
	}
	.option .small,
	.description .small {
		display: block;
	}
	@media (forced-colors: none) {
		.option input {
			appearance: none;
			width: 16px;
			height: 16px;
			background: url('../assets/icons/unchecked.svg') center no-repeat;
			cursor: pointer;
		}
		.option input:checked {
			background-image: url('../assets/icons/checked.svg');
		}
	}
	summary {
		display: flex;
		align-items: center;
		gap: var(--space-24);
		min-height: 46px;
		list-style: none;
		cursor: pointer;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:hover {
		color: var(--slate);
	}
	summary :global(svg) {
		transition: rotate var(--dur-push) var(--ease-push);
	}
	details[open] summary :global(svg) {
		rotate: 180deg;
	}
	details[open] .option {
		animation: fade-in var(--dur-state) ease-out;
	}
	@media (max-width: 420px) {
		main {
			padding-inline: var(--space-16);
		}
		.row {
			grid-template-columns: 1fr;
		}
		.summary {
			flex-wrap: wrap;
			padding-left: var(--space-16);
		}
		.meta,
		.summary :global(.meta) {
			display: flex;
			align-items: center;
			gap: var(--space-12);
		}
		.steps i {
			width: 16px;
		}
	}
</style>
