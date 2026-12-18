<script lang="ts">
  let {
    on,
    disabled = false,
    pending = false,
    label,
    onchange,
  }: {
    on: boolean;
    disabled?: boolean;
    pending?: boolean;
    label: string;
    onchange: () => void;
  } = $props();
</script>

<button
  role="switch"
  aria-checked={on}
  aria-busy={pending}
  aria-label={label}
  {disabled}
  onclick={onchange}
>
  <span></span>
</button>

<style>
  button {
    display: grid;
    place-items: center;
    min-height: 30px;
  }
  button:not(:disabled):hover {
    background: none;
    filter: brightness(1.15);
  }
  span {
    --cut: 3px;
    display: block;
    width: 32px;
    height: 16px;
    clip-path: var(--clip-cut);
    background: var(--slate);
    padding: 2px;
  }
  span::before {
    content: "";
    display: block;
    width: 12px;
    height: 12px;
    background: var(--void);
    transition: transform var(--dur-state);
  }
  [aria-checked="true"] span {
    background: var(--signal);
  }
  [aria-checked="true"] span::before {
    transform: translateX(16px);
  }
  [aria-busy="true"] span {
    opacity: 0.6;
  }
</style>
