<script lang="ts">
	import Icon from './Icon.svelte';

	let { text }: { text: string } = $props();
</script>

<button type="button" class="info" aria-label={text}>
	<Icon name="info" />
	<span class="tip chat-popover" aria-hidden="true">{text}</span>
</button>

<style>
	.info {
		display: grid;
		place-items: center;
		padding: var(--space-4);
		margin: -4px;
	}
	.info:hover,
	.info:focus {
		color: var(--bone);
	}
	.tip {
		position: absolute;
		inset: calc(var(--lh-label) + var(--space-8)) 0 0;
		display: grid;
		align-items: center;
		z-index: 1;
		padding: var(--space-12);
		font: 400 var(--fs-body)/var(--lh-small) var(--font-ui);
		letter-spacing: normal;
		text-transform: none;
		text-align: left;
		height: calc(100% - var(--lh-label) - var(--space-8));
		min-height: fit-content;
		opacity: 0;
		visibility: hidden;
		pointer-events: none;
		transition: opacity var(--dur-state);
	}
	.info:hover .tip,
	.info:focus .tip {
		opacity: 1;
		visibility: visible;
	}
</style>
