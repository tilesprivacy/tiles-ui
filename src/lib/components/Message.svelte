<script lang="ts">
	import Elapsed from './Elapsed.svelte';
	import Icon from './Icon.svelte';
	import Markdown from './Markdown.svelte';
	import { blockKey } from '#lib/pi.ts';
	import type { Turn } from '#lib/state/chat.svelte.ts';
	import { models } from '#lib/state/models.svelte.ts';
	import { settings } from '#lib/state/settings.svelte.ts';
	import { tiles } from '#lib/state/tiles.svelte.ts';
	import { toasts } from '#lib/state/toasts.svelte.ts';

	let { turn, onretry }: { turn: Turn; onretry?: () => void } = $props();

	const live = $derived(turn.state === 'streaming');
	const waiting = $derived(live && turn.phase === 'waiting');
	// key of the reasoning block being written right now
	const reasoning = $derived(
		live && turn.phase === 'reasoning' && turn.messages?.length
			? blockKey(turn.messages.length - 1, turn.messages.at(-1)!.content.length - 1)
			: null
	);
	const seconds = (ms: number) => (ms < 1000 ? 'a moment' : `${Math.round(ms / 1000)}s`);

	const brief = (args: unknown) => {
		const values = args && typeof args === 'object' ? Object.values(args) : [args];
		return values.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' ');
	};

	// opens and closes with the stream when settings ask for it, a click wins otherwise
	function unfold(node: HTMLDetailsElement, want: boolean) {
		let was = want;
		if (want) node.open = true;
		return {
			update(next: boolean) {
				if (next !== was) node.open = next;
				was = next;
			}
		};
	}

	// keeps live reasoning on its newest line, unless it was scrolled up
	function follow(node: HTMLElement, _text: string) {
		let pinned = true;
		const onscroll = () => (pinned = node.scrollHeight - node.scrollTop - node.clientHeight < 24);
		node.addEventListener('scroll', onscroll);
		return {
			update() {
				if (pinned) node.scrollTop = node.scrollHeight;
			},
			destroy: () => node.removeEventListener('scroll', onscroll)
		};
	}

	async function copy() {
		await navigator.clipboard.writeText(turn.text);
		toasts.show('Copied');
	}
</script>

{#if turn.role === 'user'}
	<div class="ask">
		<div class="user">
			{#if settings.userMarkdown}<Markdown text={turn.text} />{:else}<p>{turn.text}</p>{/if}
		</div>
		<button class="copy icon-button" onclick={copy} aria-label="Copy your message"
			><Icon name="copy" /></button
		>
	</div>
{:else}
	<article class="reply">
		{#if turn.messages}
			{#each turn.messages as message, m (m)}
				{#each message.content as block, b (b)}
					{@const key = blockKey(m, b)}
					{@const time = turn.thought?.[key]}
					{#if block.type === 'thinking' && block.thinking.trim()}
						<details
							class="reasoning"
							class:live={key === reasoning}
							use:unfold={key === reasoning && settings.openReasoning}
						>
							<summary class="mono-label">
								<Icon name="brain" />
								{#if key === reasoning}
									<span class="shimmer">Reasoning…</span>
									{#if time}<Elapsed since={time.start} />{/if}
								{:else if time?.ms != null}
									Reasoned for {seconds(time.ms)}
								{:else}
									Reasoning
								{/if}
								<span class="fold"><Icon name="scrollDown" size={12} /></span>
							</summary>
							<p use:follow={block.thinking}>{block.thinking}</p>
						</details>
					{:else if block.type === 'toolCall'}
						{@const run = turn.tools?.[block.id]}
						<details class="tool tile" use:unfold={settings.toolDetails}>
							<summary>
								<Icon name="tool" size={13} />
								<code>{block.name}</code>
								<span class="args muted">{brief(block.arguments)}</span>
								{#if run?.failed}<span class="error">failed</span>
								{:else if !run?.done && live}<span class="spin"></span>
								{:else if !run?.done}<span class="muted">stopped</span>{/if}
							</summary>
							<pre>{JSON.stringify(block.arguments, null, 2)}</pre>
							{#if run?.output}<pre class="output">{run.output}</pre>{/if}
						</details>
					{:else if block.type === 'text' && block.text}
						<Markdown text={block.text} />
					{/if}
				{/each}
			{/each}
			{#if waiting}
				<p class="status mono-label" role="status">
					<span class="shimmer">
						{tiles.model?.state === 'loaded'
							? 'Thinking…'
							: `Loading ${models.inUse?.label ?? 'the model'}…`}
					</span>
					{#if turn.since}<Elapsed since={turn.since} />{/if}
				</p>
			{/if}
		{:else}
			<Markdown text={turn.text} />
		{/if}

		{#if turn.state === 'failed' || turn.state === 'stopped'}
			{@const interrupted = turn.state === 'stopped'}
			{@const resume = interrupted && !!turn.text}
			<div class="recovery" class:interrupted role="status">
				<div>
					<strong>{interrupted ? 'Response interrupted' : 'Generation failed'}</strong>
					{#if onretry}
						<p class="small muted">
							{resume
								? 'Continue from where the response stopped.'
								: turn.error === 'Lost connection to Tiles'
									? 'Lost connection to Tiles. Reconnect and try again.'
									: 'The model couldn’t generate a response. Try sending your message again.'}
						</p>
					{/if}
				</div>
				{#if onretry}
					<button class="plate" onclick={onretry}>
						<Icon name={resume ? 'play' : 'reset'} />{resume ? 'Continue generating' : 'Try again'}
					</button>
				{/if}
			</div>
		{/if}

		{#if !live && turn.text}
			<button class="copy icon-button" onclick={copy} aria-label="Copy the reply"
				><Icon name="copy" /></button
			>
		{/if}
	</article>
{/if}

<style>
	.ask {
		display: grid;
		justify-items: end;
		position: relative;
		min-width: 0;
	}

	.user {
		max-width: min(100%, var(--thread) * 528 / 720);
		min-width: 0;
		padding: var(--space-16) var(--space-24);
		clip-path: var(--cut-left);
		text-align: left;
		overflow-wrap: anywhere;
		background-color: var(--steel);
		font-size: var(--fs-read);
		line-height: var(--lh-read);
		white-space: pre-wrap;
	}

	.user :global(.md) {
		white-space: normal;
	}

	.reply {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		min-width: 0;
		font-size: var(--fs-read);
		line-height: var(--lh-read);
	}

	details {
		min-width: 0;
	}

	summary {
		display: flex;
		align-items: center;
		gap: 8px;
		list-style: none;
		cursor: pointer;
		font-size: var(--fs-body);
		color: var(--slate);
	}

	summary::-webkit-details-marker {
		display: none;
	}

	.reasoning {
		margin-block: var(--space-8);
		padding: 6px var(--space-12) 6px var(--space-24);
		border-left: 2px solid var(--rule);
		color: var(--slate);
		transition: border-color var(--dur-state);
	}

	/* reasoning that's streaming right now is live */
	.reasoning.live {
		border-left-color: var(--signal);
	}

	.reasoning.live summary :global(svg:first-child) {
		color: var(--signal);
	}

	.reasoning summary:hover {
		color: var(--ash);
	}

	.fold {
		margin-left: var(--space-16);
		display: grid;
		transition: rotate var(--dur-state) var(--ease-push);
	}

	.reasoning[open] .fold {
		rotate: 180deg;
	}

	.status {
		display: flex;
		align-items: center;
		gap: var(--space-8);
		color: var(--slate);
	}

	.reasoning summary :global(.elapsed) {
		margin-left: 2px;
	}

	.reasoning p {
		max-height: 320px;
		margin-top: var(--space-16);
		overflow-y: auto;
		font-size: var(--fs-body);
		line-height: var(--lh-small);
		white-space: pre-wrap;
	}

	.shimmer {
		background: linear-gradient(90deg, var(--slate) 20%, var(--signal) 50%, var(--slate) 80%) 0 0 /
			200% 100%;
		background-clip: text;
		color: transparent;
		animation: shimmer 2.2s linear infinite;
	}

	@keyframes shimmer {
		to {
			background-position: -200% 0;
		}
	}

	.tool {
		padding: 8px 11px;
	}

	.tool code {
		font-family: var(--font-mono);
		font-size: var(--fs-mono);
		color: var(--bone);
	}

	.args {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.tool summary > :last-child:not(.args) {
		margin-left: auto;
	}

	pre {
		margin-top: 8px;
		max-height: 320px;
		overflow: auto;
		font-family: var(--font-mono);
		font-size: var(--fs-mono);
		color: var(--ash);
		white-space: pre-wrap;
	}

	.output {
		padding-top: 8px;
		border-top: var(--hairline) solid var(--rule);
	}

	.recovery {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-12);
		flex-wrap: wrap;
		padding: var(--space-16);
		background: var(--steel);
		color: var(--alert);
	}
	.interrupted {
		color: var(--warning);
	}
	.recovery .plate {
		background: var(--lift);
	}
	.recovery .plate:hover {
		color: var(--signal);
	}

	.small {
		font-size: var(--fs-body);
	}

	.copy {
		justify-self: start;
		color: var(--slate);
		opacity: 0;
		transition: opacity var(--dur-state);
	}

	/* under a prompt it sits in the gap before the reply */
	.ask .copy {
		position: absolute;
		right: 0;
		top: 100%;
		height: var(--space-32);
	}

	.reply .copy {
		opacity: 0.75;
	}

	.ask:hover .copy,
	.reply:hover .copy,
	.copy:hover,
	.copy:focus-visible {
		opacity: 1;
	}

	@media (hover: none) {
		.copy {
			opacity: 1;
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.reasoning[open] p,
		.status {
			animation: surface-in var(--dur-state) ease-out;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.shimmer {
			animation: none;
		}
	}
</style>
