<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import Icon from "../../../../src/lib/components/Icon.svelte";
  import DeviceMark from "../lib/DeviceMark.svelte";
  import { links, deviceCode, deviceName, refreshLinks } from "../lib/devices.svelte";
  import Avatar from "../lib/Avatar.svelte";
  import Footer from "../lib/Footer.svelte";
  import HandleField from "../lib/HandleField.svelte";
  import Masthead, { type Mode } from "../lib/Masthead.svelte";
  import Row from "../lib/Row.svelte";
  import SessionList from "../lib/SessionList.svelte";
  import Switch from "../lib/Switch.svelte";
  import { contextLabel, describe } from "../lib/model";
  import { nav } from "../nav.svelte";
  import { account, atproto, health, held, inference, remote, sessions } from "../state.svelte";

  const PREVIEW = 3;

  let failure = $state("");
  let sharePending = $state(false);
  /** the call itself, which is the only window a second click is swallowed in */
  let inflight = $state(false);
  /** what the daemon was last asked for, held until the power state gets there */
  let request = $state<"on" | "off" | null>(null);
  // plain, not state: the effect below writes it, and depending on its own
  // write would make it run itself a second time
  let sawStarting = false;

  const power = $derived(inference.value.power);
  // starting is not on, or the switch flips before the light has run
  const on = $derived(power === "on");
  const busy = $derived(inflight || request !== null || power === "starting");

  const mode = $derived.by<Mode>(() => {
    if (health.value.state === "down") return "down";
    if (health.value.state === "starting") return "connecting";
    if (power === "starting") return "starting";
    return power === "on" ? "running" : "idle";
  });

  // the masthead is the state, so the footer only carries what it cannot say
  const note = $derived.by(() => {
    switch (health.value.state) {
      case "down":
        return health.value.reason;
      case "starting":
        return "Connecting";
      case "up":
        return health.value.version.replace(/^v?/, "v");
    }
  });

  const model = $derived(inference.value.model ? describe(inference.value.model) : null);
  const modelSub = $derived.by(() => {
    const parts: string[] = [];
    const context = inference.value.llama?.contextLength;
    if (context) parts.push(`${contextLabel(context)} context`);
    if (model?.format) parts.push(model.format);

    return parts.join("  ·  ");
  });

  const nickname = $derived(
    account.value.state === "local"
      ? account.value.nickname
      : account.value.state === "none"
        ? "No account yet"
        : "…",
  );
  const kept = held(
    () => atproto.value,
    (at) => (at.state === "session" ? at : null),
  );

  const signedOut = $derived(atproto.value.state === "none");
  const signingIn = $derived(atproto.value.state === "pending");
  const signedIn = $derived(!signedOut && !signingIn && kept.value !== null);
  const waiting = $derived(!signedOut && !signingIn && kept.value === null);

  const enterAtmosphere = $derived(
    signedOut ? askForHandle : signedIn ? () => nav.push("atmosphere") : undefined,
  );

  let drawer = $state(false);
  let signInError = $state<string | null>(null);
  // plain, not state: it only decides whether a settled login still owns the drawer
  let attempt = 0;

  $effect(() => {
    if (atproto.value.state === "session") closeDrawer();
  });

  function askForHandle() {
    if (drawer) {
      closeDrawer();
      return;
    }
    drawer = true;
  }

  function closeDrawer() {
    drawer = false;
    signInError = null;
    attempt += 1;
  }

  async function signIn(handle: string) {
    signInError = null;
    const mine = attempt;
    try {
      await invoke("atproto_login", { handle });
      if (mine === attempt) drawer = false;
    } catch (err) {
      if (mine === attempt) signInError = String(err);
    }
  }

  const recent = $derived(sessions.value.state === "ready" ? sessions.value.sessions : []);
  // pushing would show exactly what is already on screen
  const hasMore = $derived(recent.length > PREVIEW);

  const canShare = $derived(power === "on");
  const sharing = $derived(remote.value.state === "sharing");

  // plain, not state: the effect below writes it, and depending on its own
  // write would make it run itself a second time
  let unshared = false;

  // the request stands until the power state gets where it was going, or settles
  // somewhere else because the load failed
  $effect(() => {
    if (request === null) return;
    if (health.value.state !== "up") {
      request = null;
      return;
    }
    if (power === "starting") {
      sawStarting = true;
      return;
    }
    if (power === request || (sawStarting && (power === "on" || power === "off"))) {
      request = null;
    }
  });

  async function toggle() {
    if (inflight || health.value.state !== "up") return;
    // a click while the daemon is still working reverses the request rather
    // than being swallowed, so the switch is never stuck waiting
    const next = (request ?? (on ? "on" : "off")) === "on" ? "off" : "on";
    failure = "";
    request = next;
    sawStarting = false;
    inflight = true;
    try {
      await invoke("inference_set", { on: next === "on" });
    } catch {
      failure = "Couldn’t switch inference. Try again.";
      request = null;
    } finally {
      inflight = false;
    }
  }

  $effect(() => {
    if (power === "on") unshared = false;
    if (power !== "off" || !sharing || unshared || sharePending) return;
    unshared = true;
    void share(false);
  });

  async function share(on: boolean) {
    if (sharePending) return;
    sharePending = true;
    failure = "";
    try {
      await invoke("remote_set", { on });
    } catch {
      failure = "Couldn’t change compute sharing. Try again.";
    } finally {
      sharePending = false;
    }
  }

  async function openDevices() {
    try {
      await invoke("open_devices");
    } catch {
      failure = "Couldn’t open device settings.";
    }
  }
</script>

<Masthead {mode} {on} pending={busy} disabled={health.value.state !== "up"} ontoggle={toggle} />
{#if failure}<p role="alert" class="error">{failure}</p>{/if}
<h2 class="label">Accounts</h2>
<div class="accounts">
  <Row
    size="large"
    title="Tiles account"
    sub={nickname}
    dimmed={account.value.state !== "local"}
    onselect={() => nav.push("account")}
  >
    {#snippet leading()}<Avatar {nickname} />{/snippet}
    {#snippet trailing()}<Icon name="forward" />{/snippet}
  </Row>
  <Row
    size="large"
    title="Atmosphere account"
    sub={signedOut
      ? "Not connected"
      : signingIn
        ? "Waiting for your browser"
        : kept.value
          ? "@" + kept.value.handle
          : "Connecting…"}
    dimmed={waiting}
    onselect={enterAtmosphere}
  >
    {#snippet leading()}<Avatar nickname="@" />{/snippet}
    {#snippet trailing()}
      {#if signedOut}<span class="signin" data-open={drawer}>Sign in</span>
      {:else if signedIn}<Icon name="forward" />{/if}
    {/snippet}
  </Row>
  <div class="drawer" data-open={drawer || signingIn}>
    <div class="drawer__clip" inert={!drawer && !signingIn}>
      <div class="drawer__body">
        <HandleField
          open={drawer && !signingIn}
          pending={signingIn}
          onsubmit={signIn}
          oncancel={closeDrawer}
        />
        {#if signInError}<p class="drawer__error" role="alert">{signInError}</p>{/if}
      </div>
    </div>
  </div>
</div>
<div class="rule"></div>
<h2 class="label">Model</h2>
<div class="model">
  <Row
    size="large"
    title={model?.name || "No model configured"}
    sub={model ? modelSub : "Run tiles model use"}
    submono
    dimmed={!canShare || !model}
    onselect={() => nav.push("model")}
  >
    {#snippet leading()}<span class="chip"><Icon name="chip" size={12} /></span>{/snippet}
    {#snippet trailing()}
      {#if model?.quant}<span class="quant code">{model.quant}</span>{/if}
      <Icon name="forward" />
    {/snippet}
  </Row>
</div>
<div class="rule"></div>
<h2 class="label">Recent chats</h2>
{#if recent.length}
  <SessionList sessions={recent.slice(0, PREVIEW)} />
  {#if hasMore}<Row title="All chats" tone="signal" onselect={() => nav.push("sessions")} />{/if}
{:else}
  <Row title={sessions.value.state === "ready" ? "No chats yet" : "…"} dimmed />
{/if}
<div class="rule"></div>
<div class="share">
  Share this device’s compute
  <Switch
    label="Share this device’s compute"
    on={sharing}
    pending={sharePending}
    disabled={sharePending || remote.value.state === "unknown" || (!canShare && !sharing)}
    onchange={() => (sharing ? nav.push("stop") : share(true))}
  />
</div>
<h2 class="label">Linked devices</h2>
{#if links.unavailable}
  <Row title="Couldn’t load devices. Retry" onselect={refreshLinks} />
{:else}
  <div class="devices">
    {#each links.list as device (device.user_id)}
      {@const name = deviceName(device)}
      <Row
        size="large"
        title={name}
        sub={"TRUSTED  ·  " + deviceCode(device)}
        submono
        onselect={() => {
          links.selected = device;
          nav.push("device");
        }}
      >
        {#snippet leading()}<DeviceMark {name} />{/snippet}
        {#snippet trailing()}<Icon name="forward" />{/snippet}
      </Row>
    {/each}
  </div>
{/if}
<div class="connect"><Row title="Connect a Device" onselect={openDevices} /></div>
<div class="rule"></div>
<Footer {note} alert={health.value.state === "down"} />

<style>
  .accounts :global(.row),
  .model :global(.row),
  .devices :global(.row) {
    gap: 12px;
  }
  .accounts :global(.row:first-child) {
    min-height: 63px;
  }
  .accounts :global(.row) {
    min-height: 55px;
    padding-right: 6px;
  }
  .accounts :global(.row__main) {
    gap: 1px;
  }
  .accounts :global(.row__sub) {
    line-height: 20px;
  }
  .accounts :global(.row__title),
  .model :global(.row__title),
  .share {
    font-weight: 600;
  }
  .accounts :global(.row > svg),
  .model :global(.row > svg),
  .devices :global(.row > svg) {
    color: var(--slate);
    margin-left: -4px;
    transform: scale(0.75);
  }
  .model :global(.row__sub),
  .devices :global(.row__sub) {
    white-space: pre;
    letter-spacing: var(--tracking-chip);
  }
  .chip {
    display: grid;
    place-items: center;
    width: 30px;
    color: var(--signal);
  }
  .quant {
    background: var(--void);
    padding: 3px 8px;
    min-width: 32px;
    text-align: center;
  }
  .share {
    height: 38px;
    padding: 0 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .devices :global(.row__main) {
    gap: 4px;
  }
  .devices :global(.row__title) {
    font: 600 16px/24px var(--font-ui);
  }
  .devices :global(img) {
    margin-right: -2px;
  }
  .connect :global(.row) {
    min-height: 38px;
    padding-inline: 12px;
  }
  .signin {
    flex: none;
    --cut: 3px;
    clip-path: var(--clip-cut);
    padding: 3px 7px;
    background: var(--steel);
    color: var(--row-mark, var(--ash));
    font-size: var(--fs-label);
    font-weight: 500;
    transition:
      background var(--dur-state) ease-out,
      color var(--dur-state) ease-out;
  }

  .signin[data-open="true"] {
    background: var(--signal);
    color: var(--void);
  }

  .drawer {
    display: grid;
    grid-template-rows: 0fr;
    transition: grid-template-rows var(--dur-push) var(--ease-push);
  }

  .drawer[data-open="true"] {
    grid-template-rows: 1fr;
  }

  .drawer__clip {
    min-height: 0;
    overflow: hidden;
  }

  .drawer__body {
    padding: 3px var(--pad-x) 5px;
  }

  .drawer__error {
    padding-top: 5px;
    color: var(--alert);
    font-size: var(--fs-label);
  }
</style>
