<script lang="ts">
  import laptop from "../assets/laptop.svg";
  import tablet from "../assets/tablet.svg";
  let { name }: { name: string } = $props();
</script>

<img width="32" height="26" alt="" src={/tablet|ipad/i.test(name) ? tablet : laptop} />
