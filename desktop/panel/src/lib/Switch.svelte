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
    display: block;
    width: 32px;
    height: 16px;
    clip-path: polygon(0 0, 29px 0, 100% 2.667px, 100% 100%, 0 100%);
    background: var(--steel);
    padding: 2px;
  }
  span::before {
    content: "";
    display: block;
    width: 12px;
    height: 12px;
    background: var(--slate);
    transition: transform var(--dur-state);
  }
  [aria-checked="true"] span {
    clip-path: polygon(0 0, 100% 0, 100% 13.333px, 29px 100%, 0 100%);
    background: var(--signal);
  }
  [aria-checked="true"] span::before {
    clip-path: polygon(0 0, 100% 0, 100% 10.286px, 10.286px 100%, 0 100%);
    background: #19191b;
    transform: translateX(16px);
  }
  [aria-busy="true"] span {
    opacity: 0.6;
  }
</style>
