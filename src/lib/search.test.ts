import { expect, test } from 'vitest';
import { messageMatches, search } from './search.ts';

const chat = { id: 'abc', name: 'Dense models', created_at: 0 };
const model = {
	id: 'test',
	label: 'Gemma',
	model: 'gemma:Q4_K_M',
	default: false,
	current: false,
	error: 'offline'
};

test('preview includes chats, matching messages, models and commands before more chats', () => {
	const messages = messageMatches('model', chat, [
		'Hi',
		'Dense models use most of their parameters'
	]);
	const results = search('model', [chat, { ...chat, id: 'def' }], messages, [model]);
	expect(results.map((r) => r.kind)).toEqual(['Chat', 'Message', 'Model', 'Command', 'Chat']);
	expect(results[1].target).toBe('/chat/abc#message-1');
	expect(results[2].context).toBe('Q4_K_M');
});

test('long replies show the matching text and preserve the message position', () => {
	const [hit] = messageMatches('tile', chat, ['no', 'no', 'word '.repeat(50) + 'Tiles']);
	expect(hit.label).toContain('Tiles');
	expect(hit.target).toBe('/chat/abc#message-2');
});

test('empty search offers recent chats and commands without message previews', () => {
	expect(search('', [chat], [], [model]).map((r) => r.kind)).toEqual([
		'Chat',
		'Command',
		'Command',
		'Command'
	]);
	expect(search('nonexistent', [chat], [], [model])).toEqual([]);
});
