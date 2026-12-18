<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { onDestroy, onMount } from "svelte";

  import Avatar from "../lib/Avatar.svelte";
  import Icon from "../../../../src/lib/components/Icon.svelte";
  import Navbar from "../lib/Navbar.svelte";
  import { Copier } from "../lib/copy.svelte";
  import { nav } from "../nav.svelte";
  import { account, atproto, held } from "../state.svelte";

  let { atmosphere = false }: { atmosphere?: boolean } = $props();
  const handleCopy = new Copier();
  onDestroy(() => handleCopy.dispose());
  const session = held(
    () => atproto.value,
    (a) => (a.state === "session" ? a : null),
  );
  const handle = $derived(session.value?.handle ?? "");
  const pds = $derived(session.value?.pds?.replace(/^https?:\/\//, ""));
  const copier = new Copier();
  onDestroy(() => copier.dispose());

  const kept = held(
    () => account.value,
    (a) => (a.state === "local" ? a : null),
  );

  $effect(() => {
    if (
      (atmosphere ? atproto.value : account.value).state === "none" &&
      nav.top === (atmosphere ? "atmosphere" : "account")
    )
      nav.pop();
  });

  const local = $derived(kept.value);

  // read once on open rather than polled, the daemon rewrites it only on a
  // `tiles data path` and this view is not on screen for long
  let dataDir = $state<string | null>(null);
  onMount(() => {
    if (atmosphere) return;
    void invoke<string>("data_dir")
      .then((dir) => (dataDir = dir))
      .catch(() => {});
  });

  const home = $derived(dataDir?.replace(/^\/Users\/[^/]+/, "~") ?? "—");
  const did = $derived(atmosphere ? session.value?.did : local?.did);
  const title = $derived(atmosphere ? "@" + (handle || "…") : (local?.nickname ?? "…"));
</script>

<Navbar title={atmosphere ? "Atmosphere account" : "Tiles account"} onback={() => nav.pop()} />
<div class="identity" class:atmosphere>
  <Avatar
    nickname={atmosphere ? handle || "?" : title}
    src={atmosphere ? session.value?.avatar : null}
  />
  <strong>{title}</strong>
  {#if atmosphere && handle}<button aria-label="Copy handle" onclick={() => handleCopy.copy(handle)}
      ><Icon name={handleCopy.copied ? "check" : "copy"} /></button
    >{/if}
</div>
<section>
  <h2 class="label">Decentralized ID</h2>
  <div class="did code">
    <span>{did ?? "…"}</span>
    <button
      aria-label="Copy decentralized ID"
      disabled={!did}
      onclick={() => did && copier.copy(did)}
      ><Icon name={copier.copied ? "check" : "copy"} /></button
    >
  </div>
</section>
<section>
  <h2 class="label">{atmosphere ? "Personal data server" : "Data folder"}</h2>
  {#if atmosphere}
    <p class="code">{pds ?? "…"}</p>
  {:else}
    <button
      class="code folder"
      disabled={!dataDir}
      onclick={() => invoke("reveal_path", { path: dataDir })}
    >
      <span>{home}</span><Icon name="externalLink" />
    </button>
  {/if}
</section>

<style>
  .identity {
    height: 56px;
    display: flex;
    align-items: center;
    padding: 0 16px;
    gap: 12px;
    border-bottom: 1px solid var(--rule);
  }
  .identity.atmosphere {
    height: 65px;
  }
  button:not(.folder) :global(svg) {
    width: 12px;
    height: 12px;
  }
  strong {
    font: 600 16px/24px var(--font-ui);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  section {
    padding: 0 16px 12px;
  }
  section + section {
    border-top: 1px solid var(--rule);
  }
  .label {
    padding: 12px 0 3px;
  }
  .did {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    background: var(--void);
    padding: 4px 12px;
  }
  .code {
    overflow-wrap: anywhere;
  }
  button {
    display: grid;
    place-items: center;
    color: var(--slate);
    flex: none;
    width: 36px;
    height: 36px;
  }
  .folder {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    text-align: left;
    width: 100%;
    height: auto;
    color: var(--bone);
  }
  .folder :global(svg) {
    color: var(--slate);
    flex: none;
  }
</style>
