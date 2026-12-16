import type { IconName } from './icons.ts';
import type { Model, Session } from './types.ts';

export type Result = {
	kind: 'Chat' | 'Message' | 'Model' | 'Command';
	icon: IconName;
	label: string;
	context?: string;
	target: string;
};

const commands: Result[] = [
	{ kind: 'Command', icon: 'plus', label: 'New chat', target: '/' },
	{ kind: 'Command', icon: 'resultModel', label: 'View models', target: '/models' },
	{ kind: 'Command', icon: 'sliders', label: 'Open settings', target: 'settings' }
];

// show the words around the match
export function messageMatches(query: string, session: Session, messages: string[]) {
	const hits: Result[] = [];
	messages.forEach((content, index) => {
		const at = content.toLowerCase().indexOf(query);
		if (at < 0) return;
		const start = Math.max(0, at - 24);
		hits.push({
			kind: 'Message',
			icon: 'resultChat',
			label: (start ? '…' : '') + content.slice(start, at + query.length + 70).trim(),
			context: 'In ' + session.name,
			target: '/chat/' + encodeURIComponent(session.id) + '#message-' + index
		});
	});
	return hits;
}

export function search(query: string, sessions: Session[], messages: Result[], models: Model[]) {
	const matches = (value: string) => value.toLowerCase().includes(query);
	const chats: Result[] = sessions
		.filter((s) => matches(s.name))
		.map((s) => ({
			kind: 'Chat',
			icon: 'resultChat',
			label: s.name,
			target: '/chat/' + encodeURIComponent(s.id)
		}));
	const actions = commands.filter((c) => matches(c.label));
	if (!query) return [...chats.slice(0, 3), ...actions];
	const library: Result[] = models
		.filter((m) => matches('model ' + m.label + ' ' + (m.model ?? '')))
		.map((m) => ({
			kind: 'Model',
			icon: 'resultModel',
			label: m.label,
			context: m.model?.split(':')[1],
			target: '/models#model-' + encodeURIComponent(m.id)
		}));
	// show one of each kind first
	const groups = [chats, messages, library, actions].filter((group) => group.length);
	return [...groups.map((group) => group[0]), ...groups.flatMap((group) => group.slice(1))];
}
