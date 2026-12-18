<script module lang="ts">
  export type Mode = "down" | "connecting" | "starting" | "idle" | "running";
</script>

<script lang="ts">
  import Mark from "./Mark.svelte";
  import Switch from "./Switch.svelte";

  interface Props {
    mode: Mode;
    on: boolean;
    /** asked for, not yet arrived */
    pending: boolean;
    disabled: boolean;
    ontoggle: () => void;
  }

  let { mode, on, pending, disabled, ontoggle }: Props = $props();
</script>

<header class="masthead" data-mode={mode}>
  <Mark size={20} /> Tiles
  <Switch {on} {pending} {disabled} label="Inference" onchange={ontoggle} />
</header>

<style>
  .masthead {
    height: 50px;
    padding: 0 17px;
    display: flex;
    align-items: center;
    gap: 4px;
    background: var(--void);
    border-bottom: 1px solid var(--rule);
  }
  .masthead :global(button) {
    margin-left: auto;
  }
  [data-mode="down"] {
    color: var(--slate);
  }
</style>
