<script lang="ts">
  import Info from "./Info.svelte";

  interface Props {
    session: "none" | "running" | "paused";
    available: boolean;
    rule: string;
    /** `null` where the install never holds a closed lid */
    heat: string | null;
    alert: string | null;
    onpick: (seconds: number | null) => void;
    onpause: () => void;
    onresume: () => void;
    onstop: () => void;
  }

  let { session, available, rule, heat, alert, onpick, onpause, onresume, onstop }: Props =
    $props();

  const DURATIONS: { label: string; seconds: number | null }[] = [
    { label: "15 minutes", seconds: 15 * 60 },
    { label: "30 minutes", seconds: 30 * 60 },
    { label: "1 hour", seconds: 60 * 60 },
    { label: "2 hours", seconds: 2 * 60 * 60 },
    { label: "4 hours", seconds: 4 * 60 * 60 },
    { label: "Indefinitely", seconds: null },
  ];
</script>

<div class="menu">
  <div class="menu__list">
    <div class="menu__head">
      <span>Keep awake for</span>
      <Info text={heat ? `${rule} ${heat}` : rule}>
        {rule}
        {#if heat}<span class="menu__heat">{heat}</span>{/if}
      </Info>
    </div>
    {#if alert}<p class="menu__note">{alert}</p>{/if}
    <div class="menu__rule"></div>

    {#if session !== "none"}
      {#if session === "running"}
        <button class="menu__item menu__item--lead" onclick={onpause}>Pause</button>
      {:else}
        <button class="menu__item menu__item--lead" disabled={!available} onclick={onresume}>
          Resume
        </button>
      {/if}
      <button class="menu__item menu__item--lead" onclick={onstop}>Turn off</button>
      <div class="menu__rule"></div>
    {/if}

    {#each DURATIONS as duration (duration.label)}
      <button class="menu__item" disabled={!available} onclick={() => onpick(duration.seconds)}>
        {duration.label}
      </button>
    {/each}
  </div>
</div>

<style>
  .menu {
    position: absolute;
    right: 0;
    bottom: calc(100% + 8px);
    width: 184px;
    z-index: 2;
    filter: drop-shadow(0 4px 6px #0003);
  }
  .menu__list {
    clip-path: polygon(0 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%);
    background: var(--steel);
    padding: 4px;
    box-shadow: inset 0 0 0 1px #46484f;
  }
  .menu__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 8px;
    color: var(--slate);
    position: relative;
  }
  .menu__head :global(.info__tip) {
    left: auto;
    right: 0;
    width: 174px;
  }
  .menu__heat {
    display: block;
    margin-top: 6px;
    color: var(--alert);
  }
  .menu__note {
    color: var(--alert);
    font-size: 12px;
    line-height: 16px;
    padding: 4px 8px;
  }
  .menu__rule {
    height: 1px;
    margin: 4px 0;
    background: #46484f;
  }
  .menu__item {
    display: block;
    text-align: left;
    width: 100%;
    padding: 2px 8px;
  }
  .menu__item:not(:disabled):hover {
    background: #46484f;
  }
</style>
