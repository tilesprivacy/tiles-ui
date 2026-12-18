<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import Composer from '#lib/components/Composer.svelte';
	import Thread from '#lib/components/Thread.svelte';
	import { chats, type Conversation } from '#lib/state/chat.svelte.ts';
	import { sessions } from '#lib/state/sessions.svelte.ts';
	import { toasts } from '#lib/state/toasts.svelte.ts';

	let composerHeight = $state(92);
	let conversation = $state<Conversation | null>(null);

	const id = $derived(page.params.id!);
	const title = $derived(sessions.list.find((s) => s.id === id)?.name ?? 'Chat');

	$effect(() => {
		const wanted = id;
		conversation = null;
		chats.open(wanted).then(
			(opened) => {
				if (id === wanted) conversation = opened;
			},
			() => {
				toasts.show("That chat doesn't exist anymore");
				goto('/');
			}
		);
	});
</script>

<svelte:head><title>{title} · Tiles</title></svelte:head>
<svelte:window
	onkeydown={(e) =>
		e.key === 'Escape' &&
		!e.defaultPrevented &&
		!(e.target as Element).closest(
			'dialog, [popover], [aria-expanded=true], [role=menu], [role=listbox]'
		) &&
		conversation?.stop()}
/>

{#if conversation}
	<section aria-label={title} style:--composer-height="{composerHeight}px">
		<Thread turns={conversation.turns} onretry={() => conversation?.retry()} />
		<div class="bottom" bind:clientHeight={composerHeight}>
			<Composer
				draft={id}
				blocked={chats.busy && !conversation.streaming ? 'Tiles is answering another chat' : ''}
				streaming={conversation.streaming}
				onsend={(text) => conversation?.send(text)}
				onstop={() => conversation?.stop()}
			/>
		</div>
	</section>
{/if}

<style>
	section {
		position: relative;
		display: flex;
		flex: 1;
		min-height: 0;
		--dock: max(var(--gutter), env(safe-area-inset-bottom));
	}
	section::after {
		content: '';
		position: absolute;
		inset: auto 0 0;
		height: calc(var(--composer-height) + var(--dock) + var(--fade));
		background: linear-gradient(to bottom, transparent, var(--void) var(--fade));
		pointer-events: none;
		z-index: 1;
	}
	.bottom {
		position: absolute;
		inset: auto var(--gutter) var(--dock);
		max-width: var(--thread);
		margin-inline: auto;
		z-index: 2;
	}
</style>
