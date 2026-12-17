<script lang="ts">
	import Devices from '#lib/components/Devices.svelte';
	import { tiles } from '#lib/state/tiles.svelte.ts';
</script>

{#if tiles.account}
	{#key tiles.account.id}
		<Devices account={tiles.account.id} />
	{/key}
{/if}
