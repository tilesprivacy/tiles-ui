import { SvelteSet } from 'svelte/reactivity';
import { api } from '#lib/api.ts';
import type { Session } from '#lib/types.ts';

function group(created: number, today: number) {
	return created >= today ? 'Today' : 'Older';
}

class Sessions {
	list = $state<Session[]>([]);
	reason = $state('');
	// ids of chats with a reply streaming in
	busy = new SvelteSet<string>();

	async load() {
		try {
			const fresh = await api<Session[]>('session/list');
			const pending = this.list.filter(
				(s) => this.busy.has(s.id) && !fresh.some((item) => item.id === s.id)
			);
			this.list = [...pending, ...fresh];
			this.reason = '';
		} catch (err) {
			this.reason = (err as Error).message;
		}
	}

	// show a newly created chat immediately in Today while the model loads
	ensure(id: string, name: string) {
		if (this.list.some((s) => s.id === id)) return;
		this.list = [{ id, name: name.slice(0, 80), created_at: Date.now() }, ...this.list];
	}

	// newest first, grouped into Today and Older
	grouped(query = '') {
		const today = new Date().setHours(0, 0, 0, 0);
		const needle = query.trim().toLowerCase();
		const groups = new Map<string, Session[]>();
		for (const session of this.list) {
			if (needle && !session.name.toLowerCase().includes(needle)) continue;
			const name = group(session.created_at, today);
			groups.set(name, [...(groups.get(name) ?? []), session]);
		}
		return [...groups];
	}
}

export const sessions = new Sessions();
