<script lang="ts">
	import Composer from '#lib/components/Composer.svelte';
	import { chats } from '#lib/state/chat.svelte.ts';
	import { toasts } from '#lib/state/toasts.svelte.ts';

	async function start(text: string) {
		try {
			await chats.start(text);
		} catch (err) {
			toasts.show((err as Error).message);
			return false;
		}
	}
</script>

<section>
	<h1>Hello there!</h1>
	<Composer
		draft="new"
		blocked={chats.live?.streaming ? 'Tiles is answering another chat' : ''}
		onsend={start}
	/>
</section>

<style>
	section {
		flex: 1;
		min-height: 0;
		display: grid;
		grid-template-columns: minmax(0, var(--thread));
		place-content: safe center;
		gap: var(--space-24);
		padding: 0 var(--gutter) calc(var(--header) + 14px);
		overflow-y: auto;
	}

	h1 {
		font: 400 clamp(36px, 8vw, 48px)/1.5 var(--font-ui);
		letter-spacing: -0.06em;
		text-indent: -0.06em;
		word-spacing: 0.025em;
		color: var(--slate);
		text-align: center;
	}

	@media (max-height: 480px) {
		section {
			padding-block: var(--space-12);
		}
		h1 {
			display: none;
		}
	}
</style>
