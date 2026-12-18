import { invoke } from "@tauri-apps/api/core";
import { nav } from "../nav.svelte";

type Device = { user_id: string; username: string | null };
export const links = $state({
  list: [] as Device[],
  selected: null as Device | null,
  synced: {} as Record<string, number>,
  unavailable: false,
  busy: false,
});

export function deviceName(d: Device) {
  return d.username || d.user_id.slice(0, 14) + "…" + d.user_id.slice(-4);
}

export function deviceCode(d: Device) {
  return d.user_id.slice(-8, -4) + "-" + d.user_id.slice(-4);
}

let generation = 0;

export async function refreshLinks() {
  const version = ++generation;
  try {
    const list = await invoke<Device[]>("linked_devices");
    if (version !== generation) return;
    links.list = list;
    links.unavailable = false;
    if (links.selected) {
      const selected = list.find((d) => d.user_id === links.selected?.user_id);
      if (selected) links.selected = selected;
      else if (nav.top === "device" || nav.top === "revoke") nav.stack = ["root"];
    }
  } catch {
    if (version === generation) links.unavailable = true;
  }
}

export async function revoke(did: string) {
  await invoke("revoke_device", { did });
  generation++;
  links.list = links.list.filter((d) => d.user_id !== did);
  delete links.synced[did];
}
