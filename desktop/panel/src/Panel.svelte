<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { onMount } from "svelte";

  import DeviceView from "./views/DeviceView.svelte";
  import { links, refreshLinks } from "./lib/devices.svelte";
  import Stack from "./lib/Stack.svelte";
  import { focus } from "./focus.svelte";
  import { nav, type ViewId } from "./nav.svelte";
  import { connect, health } from "./state.svelte";
  import AccountView from "./views/AccountView.svelte";
  import ModelView from "./views/ModelView.svelte";
  import RootView from "./views/RootView.svelte";
  import SessionsView from "./views/SessionsView.svelte";

  let root: HTMLDivElement;

  function onfocus() {
    if (!(document.activeElement instanceof HTMLInputElement)) {
      root.focus({ preventScroll: true });
    }
  }

  $effect(() => {
    if (health.value.state !== "up") {
      links.unavailable = true;
      return;
    }
    void refreshLinks();
    const refresh = () => void refreshLinks();
    window.addEventListener("focus", refresh);
    const timer = setInterval(() => {
      if (document.hasFocus()) refresh();
    }, 5000);
    return () => {
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
    };
  });

  onMount(() => {
    const disconnect = connect();

    // the stack animates its height, so this fires every frame of a push. one
    // call per frame, and the host ignores a height it already has
    let frame = 0;
    let sent = -1;
    const report = () => {
      frame = 0;
      const height = Math.ceil(root.getBoundingClientRect().height);
      if (height === 0 || height === sent) return;
      sent = height;
      void invoke("resize_panel", { height }).catch(() => {});
    };

    const observer = new ResizeObserver(() => {
      if (frame === 0) frame = requestAnimationFrame(report);
    });
    observer.observe(root);

    return () => {
      disconnect();
      observer.disconnect();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  });

  // a push leaves both views registered until the animation ends
  $effect(() => {
    void nav.top;
    document.body.scrollTop = 0;
    focus.reset();
  });

  // keydown not keyup, the panel should be gone before the key comes back up
  function onkeydown(event: KeyboardEvent) {
    switch (event.key) {
      case "Escape":
        event.preventDefault();
        if (links.busy) return;
        if (nav.depth > 0) {
          nav.pop();
        } else {
          void invoke("hide_panel").catch(() => {});
        }
        return;
      case "ArrowDown":
        event.preventDefault();
        focus.move(1);
        return;
      case "ArrowUp":
        event.preventDefault();
        focus.move(-1);
        return;
      case "Enter":
        if (
          event.defaultPrevented ||
          (event.target instanceof Element &&
            event.target.closest("button, a, input, select, textarea, [contenteditable='true']"))
        ) {
          return;
        }
        event.preventDefault();
        focus.activate();
        return;
    }
  }
</script>

<svelte:window {onfocus} {onkeydown} />

<div class="panel" bind:this={root} tabindex="-1">
  <Stack>
    {#snippet view(id: ViewId)}
      {#if id === "account"}
        <AccountView />
      {:else if id === "atmosphere"}
        <AccountView atmosphere />
      {:else if id === "sessions"}
        <SessionsView />
      {:else if id === "model"}
        <ModelView />
      {:else if id === "device" || id === "revoke" || id === "stop"}
        <DeviceView page={id} />
      {:else}
        <RootView />
      {/if}
    {/snippet}
  </Stack>
</div>

<style>
  .panel {
    position: relative;
    width: 100%;
    clip-path: polygon(
      0 0,
      100% 0,
      100% calc(100% - var(--chamfer)),
      calc(100% - var(--chamfer)) 100%,
      0 100%
    );
    background: var(--panel);
  }
  .panel::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 10;
    box-shadow: inset 0 0 0 1px var(--rule);
    background: linear-gradient(135deg, transparent 43%, var(--rule) 44% 51%, transparent 52%) right
      bottom / 10px 10px no-repeat;
  }
  :global(body) {
    max-height: 100vh;
    overflow-y: auto;
    scrollbar-width: none;
  }
  :global(body::-webkit-scrollbar) {
    display: none;
  }
</style>
