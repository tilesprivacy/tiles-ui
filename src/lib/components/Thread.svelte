<script lang="ts">
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import Message from './Message.svelte';
	import { cancelSmoothScroll } from '#lib/smooth-scroll.ts';
	import type { Turn } from '#lib/state/chat.svelte.ts';
	import { settings } from '#lib/state/settings.svelte.ts';

	let { turns, onretry }: { turns: Turn[]; onretry?: (text: string) => void } = $props();

	let scroller: HTMLElement;
	let thread: HTMLElement;
	let following = $state(true);
	let away = $state(false);
	let lastTop = 0;
	let followRaf = 0;
	let followTime = 0;
	let mounted = false;

	const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const maxScrollTop = () => Math.max(0, scroller.scrollHeight - scroller.clientHeight);
	const atBottom = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 40;

	function stopFollow() {
		if (!followRaf) return;
		cancelAnimationFrame(followRaf);
		followRaf = 0;
	}

	function syncBottom() {
		const bottom = atBottom();
		away = !(bottom || (following && followRaf !== 0));
		return bottom;
	}

	function followStep(now: number) {
		if (!following || !settings.followReply) {
			followRaf = 0;
			syncBottom();
			return;
		}
		const target = maxScrollTop();
		const gap = target - scroller.scrollTop;
		if (gap <= 0.5) {
			scroller.scrollTop = target;
			lastTop = scroller.scrollTop;
			followRaf = 0;
			away = false;
			return;
		}
		const dt = Math.min(32, Math.max(1, now - followTime));
		followTime = now;
		// webkit rounds scroll positions, so make progress even on the last pixel
		scroller.scrollTop += Math.max(1, gap * (1 - Math.exp(-dt / 45)));
		lastTop = scroller.scrollTop;
		followRaf = requestAnimationFrame(followStep);
	}

	function followBottom() {
		const target = maxScrollTop();
		const gap = target - scroller.scrollTop;
		if (gap <= 0.5) {
			away = false;
			return;
		}
		cancelSmoothScroll(scroller);
		if (reducedMotion() || gap > 320) {
			stopFollow();
			scroller.scrollTop = target;
			lastTop = scroller.scrollTop;
			away = false;
			return;
		}
		away = false;
		if (!followRaf) {
			followTime = performance.now();
			followRaf = requestAnimationFrame(followStep);
		}
	}

	function down(behavior: ScrollBehavior = 'instant') {
		stopFollow();
		cancelSmoothScroll(scroller);
		scroller.scrollTo({ top: scroller.scrollHeight, behavior });
		following = true;
		away = false;
	}

	// moving up stops following, only coming back down to the bottom starts it again
	function scrolled() {
		const up = scroller.scrollTop < lastTop;
		lastTop = scroller.scrollTop;
		if (up && !atBottom()) {
			stopFollow();
			following = false;
		} else if (!up && atBottom()) {
			following = true;
		}
		syncBottom();
	}

	// a message sent, or a chat opened
	$effect(() => {
		void turns.length;
		if (!settings.followReply) {
			mounted = true;
			return;
		}
		if (!mounted) {
			mounted = true;
			down('instant');
		} else {
			following = true;
			followBottom();
		}
	});

	// jump to the match once the chat has loaded
	$effect(() => {
		const hash = page.url.hash;
		if (!hash.startsWith('#message-')) return;
		const target = document.getElementById(hash.slice(1));
		if (!target) return;
		stopFollow();
		cancelSmoothScroll(scroller);
		following = false;
		target.scrollIntoView({ block: 'start', behavior: 'instant' });
		syncBottom();
	});

	// after layout and before paint, so a growing reply glides smoothly without jumping
	$effect(() => {
		const grown = new ResizeObserver(() => {
			if (following && settings.followReply) followBottom();
			if (syncBottom() && scroller.scrollTop === 0) following = true;
		});
		// include the padding when the draft grows
		grown.observe(thread, { box: 'border-box' });
		grown.observe(scroller);
		return () => {
			stopFollow();
			grown.disconnect();
		};
	});

	$effect(() => {
		const up = (e: WheelEvent) => {
			if (e.deltaY < 0 && scroller.scrollTop > 0) {
				stopFollow();
				following = false;
			}
		};
		scroller.addEventListener('wheel', up, { passive: true });
		return () => scroller.removeEventListener('wheel', up);
	});
</script>

<!-- only the reader scrolling up stops following -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	class="scroller"
	id="chat-log"
	aria-label="Conversation"
	bind:this={scroller}
	onscroll={scrolled}
	ontouchmove={() => {
		stopFollow();
		following = syncBottom();
	}}
	onkeydown={(e) => {
		if (['ArrowUp', 'PageUp', 'Home'].includes(e.key) && scroller.scrollTop > 0) {
			stopFollow();
			following = false;
		}
	}}
	role="log"
>
	<div class="thread" bind:this={thread}>
		{#each turns as turn, i (i)}
			<div id="message-{i}" class:matched={page.url.hash === '#message-' + i}>
				<Message
					{turn}
					onretry={onretry && turn.state === 'failed'
						? () => onretry(turns[i - 1]?.text ?? '')
						: undefined}
				/>
			</div>
		{/each}
	</div>
</div>

{#if away}
	<button
		class="down icon-button"
		aria-label="Scroll to the bottom"
		onclick={() => down(reducedMotion() ? 'instant' : 'smooth')}
	>
		<Icon name="scrollDown" />
	</button>
{/if}

<style>
	.scroller {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		overflow-anchor: none;
	}
	.thread {
		width: min(var(--thread), calc(100% - 2 * var(--gutter)));
		margin: 0 auto;
		padding-block: calc(var(--gutter) - 1px) calc(var(--composer-height) + var(--dock) + 36px);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: var(--space-32);
	}
	.thread > div {
		scroll-margin-block-start: var(--gutter);
	}
	.thread > .matched {
		box-shadow:
			-8px 0 var(--void),
			-10px 0 var(--signal);
	}
	.down {
		position: absolute;
		left: 50%;
		bottom: calc(var(--composer-height) + var(--dock) + 12px);
		translate: -50% 0;
		background-color: var(--lift);
		box-shadow: var(--shadow-float);
		z-index: 3;
	}
</style>
