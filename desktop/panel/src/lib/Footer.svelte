<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { getCurrentWindow } from "@tauri-apps/api/window";

  import AwakeMenu from "./AwakeMenu.svelte";
  import Chevron from "./Chevron.svelte";

  import { awake } from "../state.svelte";

  interface Props {
    /** the daemon's version, or why there is no version to show */
    note: string;
    /** a version reads quietly, a failure does not */
    alert?: boolean;
  }

  let { note, alert = false }: Props = $props();

  let menu = $state(false);

  // a menu does not outlive its window
  $effect(() => {
    const off = getCurrentWindow().onFocusChanged(({ payload: focused }) => {
      if (!focused) menu = false;
    });
    return () => void off.then((unlisten) => unlisten());
  });

  let now = $state(Date.now());

  $effect(() => {
    if (!awake.value.active || awake.value.paused) return;
    now = Date.now();
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  function clock(total: number): string {
    const pad = (value: number) => String(value).padStart(2, "0");
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);

    return hours > 0
      ? `${hours}:${pad(minutes)}:${pad(total % 60)}`
      : `${pad(minutes)}:${pad(total % 60)}`;
  }

  const session: "none" | "running" | "paused" = $derived(
    awake.value.paused ? "paused" : awake.value.active ? "running" : "none",
  );
  const powerCopy = $derived.by(() => {
    const percent = awake.value.power.batteryPercent;
    if (!awake.value.available && percent !== null) {
      return `${percent}% battery · Connect a charger to enable`;
    }
    return "Available when plugged in or battery is above 10%";
  });
  const lidNote = $derived.by(() => {
    if (session !== "running") return null;
    // the grant comes with the pkg, so a Mac without it sleeps on a closed lid
    if (awake.value.lid === "refused") {
      return "Closing the lid will still sleep this Mac · Reinstall Tiles to fix";
    }
    if (awake.value.lid === "cleared") {
      return "Closing the lid will sleep this Mac · sleep was turned back on";
    }
    return null;
  });
  const heat = $derived(
    awake.value.lidOffered
      ? "Stays awake with the lid closed, so it can get hot in a bag for long periods."
      : null,
  );

  const reading = $derived.by(() => {
    const { paused, since, until, frozen } = awake.value;
    if (paused) return frozen === null ? "" : clock(Math.round(frozen / 1000));
    if (until !== null) return clock(Math.ceil(Math.max(0, until - now) / 1000));
    if (since !== null) return clock(Math.floor(Math.max(0, now - since) / 1000));
    return "";
  });

  function pick(seconds: number | null) {
    menu = false;
    void invoke("awake_start", { seconds }).catch(() => {});
  }

  function run(command: "awake_pause" | "awake_resume" | "awake_stop") {
    menu = false;
    void invoke(command).catch(() => {});
  }

  // capture, or the panel's handler pops the view out from under the menu
  function onkeydowncapture(event: KeyboardEvent) {
    if (!menu || event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    menu = false;
  }
</script>

<svelte:window {onkeydowncapture} />

<footer class="footer">
  <span class="footer__note" data-alert={alert}>{note}</span>

  <div class="footer__cupwrap">
    {#if menu}
      <button class="footer__scrim" tabindex="-1" aria-label="Close" onclick={() => (menu = false)}
      ></button>
      <AwakeMenu
        {session}
        available={awake.value.available}
        rule="Works when plugged in or above 10% battery."
        {heat}
        alert={lidNote ?? (awake.value.available ? null : powerCopy)}
        onpick={pick}
        onpause={() => run("awake_pause")}
        onresume={() => run("awake_resume")}
        onstop={() => run("awake_stop")}
      />
    {/if}

    <button
      class="footer__cup"
      data-state={session}
      aria-label="Keep this Mac awake"
      title={awake.value.available ? "Keep this Mac awake" : powerCopy}
      aria-haspopup="menu"
      aria-expanded={menu}
      onclick={() => (menu = !menu)}
    >
      {#if session !== "none"}
        <span class="footer__count code">{reading}</span>
      {:else}
        <span>Keep awake</span>
      {/if}

      <Chevron dir={menu ? "down" : "up"} />
    </button>
  </div>

  <button class="footer__quit" onclick={() => void invoke("quit_app").catch(() => {})}>
    Quit
  </button>
</footer>

<style>
  .footer {
    display: flex;
    align-items: center;
    height: 58px;
    padding: 10px 12px;
    gap: 8px;
  }
  .footer__note {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--slate);
    font: 500 12px/16px var(--font-mono);
    letter-spacing: var(--tracking-chip);
  }
  .footer__note[data-alert="true"] {
    color: var(--alert);
  }
  .footer__cupwrap {
    position: relative;
  }
  .footer__cup,
  .footer__quit {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px 12px;
    gap: 12px;
  }
  .footer__cup {
    position: relative;
    background: var(--steel);
    width: 132px;
    white-space: nowrap;
  }
  .footer__cup:not(:disabled):hover {
    background: #46484f;
  }
  .footer__cup[data-state="running"] {
    color: var(--signal);
  }
  .footer__cup :global(svg) {
    height: 16px;
    width: 16px;
    color: inherit;
  }
  .footer__quit {
    width: 52px;
  }
  .footer__scrim,
  .footer__scrim:not(:disabled):hover {
    position: fixed;
    inset: 0;
    background: transparent;
  }
</style>
