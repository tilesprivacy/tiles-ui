<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import Icon from "../../../../src/lib/components/Icon.svelte";
  import Navbar from "../lib/Navbar.svelte";
  import { links, deviceName, deviceCode, revoke } from "../lib/devices.svelte";
  import { relativeTime } from "../lib/time";
  import { nav } from "../nav.svelte";
  import { remote } from "../state.svelte";
  import DeviceMark from "../lib/DeviceMark.svelte";

  let { page }: { page: "device" | "stop" | "revoke" } = $props();
  const device = $derived(links.selected);
  const name = $derived(device ? deviceName(device) : "");
  let failure = $state("");
  let now = $state(Date.now());
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 30000);
    return () => clearInterval(timer);
  });
  async function act(action: "sync" | "stop" | "revoke") {
    if (links.busy) return;
    const did = device?.user_id;
    links.busy = true;
    failure = "";
    try {
      if (action === "stop") {
        await invoke("remote_set", { on: false });
      } else if (did && action === "revoke") {
        await revoke(did);
      } else if (did) {
        await invoke("sync_device", { did });
        now = Date.now();
        links.synced[did] = now;
        return;
      }
      if (nav.top === page) nav.stack = ["root"];
    } catch {
      failure =
        action === "stop"
          ? "Couldn’t stop sharing. Try again."
          : action === "revoke"
            ? "Couldn’t revoke access. Try again."
            : "Chat sync failed. Try again.";
    } finally {
      links.busy = false;
    }
  }
</script>

{#if page === "device" && device}
  <Navbar title="Linked device" onback={() => !links.busy && nav.pop()} />
  <div class="identity">
    <DeviceMark {name} />
    <div>
      <strong title={name}>{name}</strong>
      <div class="code">{"TRUSTED  ·  " + deviceCode(device)}</div>
    </div>
  </div>
  <div class="sync">
    <span
      >{links.synced[device.user_id]
        ? "Last synced " + relativeTime(links.synced[device.user_id], now)
        : "Never synced"}</span
    >
    <button class="plate" disabled={links.busy || links.unavailable} onclick={() => act("sync")}
      ><Icon name="reset" />{links.busy ? "Syncing…" : "Sync chats"}</button
    >
  </div>
  <div class="actions">
    <button
      class="plate"
      disabled={links.busy || links.unavailable}
      onclick={() => nav.push("revoke")}>Revoke access</button
    >
  </div>
{:else}
  <div class="message">
    {#if page === "stop"}
      <h2>Stop sharing compute?</h2>
      <p>
        Shared tasks will stop. Devices stay paired until their tokens expire. Chat sync stays
        available.
      </p>
    {:else}
      <h2>Revoke access for {name}?</h2>
      <p>This unlinks {name} and ends its access. To reconnect, pair again.</p>
    {/if}
  </div>
  <div class="confirm">
    <button disabled={links.busy} onclick={() => nav.pop()}>Cancel</button>
    <button
      class="plate"
      disabled={links.busy ||
        (page === "stop" ? remote.value.state !== "sharing" : links.unavailable)}
      onclick={() => act(page === "stop" ? "stop" : "revoke")}
      >{page === "stop" ? "Stop sharing" : "Revoke access"}</button
    >
  </div>
{/if}
{#if page !== "stop" && links.unavailable}
  <p role="alert" class="error">Couldn’t refresh devices. Go back to retry.</p>
{/if}
{#if failure}<p class="error" role="alert">{failure}</p>{/if}

<style>
  .identity,
  .sync,
  .actions,
  .confirm {
    display: flex;
    align-items: center;
  }
  .identity {
    gap: 10px;
    padding: 16px;
    border-bottom: 1px solid var(--rule);
  }
  .identity :global(img) {
    flex: none;
  }
  .identity div {
    min-width: 0;
  }
  strong {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font: 600 16px/24px var(--font-ui);
  }
  .code {
    margin-top: 4px;
    white-space: pre;
    color: var(--slate);
  }
  .sync {
    padding: 12px 16px;
    justify-content: space-between;
    border-bottom: 1px solid var(--rule);
  }
  .sync span {
    color: var(--slate);
  }
  .actions {
    padding: 12px;
    justify-content: flex-end;
  }
  .message p {
    color: var(--slate);
  }
  .message {
    padding: 20px;
    overflow-wrap: anywhere;
  }
  h2 {
    font: 600 20px/28px var(--font-ui);
    margin-bottom: 8px;
  }
  .confirm {
    gap: 8px;
    justify-content: flex-end;
    padding: 0 16px 16px;
  }
  .confirm button {
    padding: 8px 12px;
  }
</style>
