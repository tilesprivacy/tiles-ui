<script lang="ts">
  import Icon from "../../../../src/lib/components/Icon.svelte";
  import Info from "./Info.svelte";

  interface Props {
    title: string;
    info?: string;
    onback: () => void;
  }

  let { title, info, onback }: Props = $props();
</script>

<div class="navbar">
  <button class="navbar__back" aria-label="Back" onclick={onback}>
    <Icon name="back" size={12} />
  </button>
  <span class="navbar__title">{title}</span>
  {#if info}<Info text={info} />{/if}
</div>

<style>
  .navbar {
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--h-nav);
    padding: 8px;
    border-bottom: 1px solid var(--rule);
  }
  .navbar__back {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
  }
  .navbar__title {
    font: 600 16px/24px var(--font-ui);
  }
</style>
