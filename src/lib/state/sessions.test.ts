import { afterEach, expect, it } from 'vitest';
import { sessions, type ChatFilter } from './sessions.svelte.ts';

const today = new Date(2026, 2, 10).getTime();

afterEach(() => {
	sessions.list = [];
});

it('filters by local calendar days, including today in the last seven days', () => {
	sessions.list = [0, 1, 2, 6, 7].map((days) => ({
		id: String(days),
		name: String(days),
		created_at: new Date(2026, 2, 10 - days).getTime()
	}));
	const ids = (filter: ChatFilter) =>
		sessions.grouped(filter, today).flatMap(([, rows]) => rows.map((s) => s.id));
	expect(ids('Today')).toEqual(['0']);
	expect(ids('Yesterday')).toEqual(['1']);
	expect(ids('Last 7 days')).toEqual(['0', '1', '2', '6']);
	expect(ids('Older')).toEqual(['7']);
	expect(ids('All chats')).toEqual(['0', '1', '2', '6', '7']);
});
