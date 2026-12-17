import { SvelteSet } from 'svelte/reactivity';
import { api } from '#lib/api.ts';
import type { Session } from '#lib/types.ts';

export const chatFilters = ['All chats', 'Today', 'Yesterday', 'Last 7 days', 'Older'] as const;
export type ChatFilter = (typeof chatFilters)[number];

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

	grouped(filter: ChatFilter, today: number) {
		const day = new Date(today);
		const yesterday = new Date(today).setDate(day.getDate() - 1);
		const week = day.setDate(day.getDate() - 6);
		const groups = new Map<string, Session[]>();
		for (const session of this.list) {
			const created = session.created_at;
			if (filter === 'Today' && created < today) continue;
			if (filter === 'Yesterday' && (created < yesterday || created >= today)) continue;
			if (filter === 'Last 7 days' && created < week) continue;
			if (filter === 'Older' && created >= week) continue;
			const name = filter === 'All chats' ? (created >= today ? 'Today' : 'Older') : filter;
			if (!groups.has(name)) groups.set(name, []);
			groups.get(name)!.push(session);
		}
		return [...groups];
	}
}

export const sessions = new Sessions();
