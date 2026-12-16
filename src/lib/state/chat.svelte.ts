import { goto } from '$app/navigation';
import { api, ApiError, stream } from '#lib/api.ts';
import { apply, type Turn } from '#lib/pi.ts';
import { sessions } from '#lib/state/sessions.svelte.ts';
import { tiles } from '#lib/state/tiles.svelte.ts';
import { toasts } from '#lib/state/toasts.svelte.ts';
import type { Chat } from '#lib/types.ts';

class Conversation {
	turns = $state<Turn[]>([]);
	streaming = $state(false);
	#controller: AbortController | null = null;

	constructor(readonly id: string) {}

	async load() {
		const { chats } = await api<{ chats: Chat[] }>(`session/${this.id}/chats`);
		this.turns = chats.map(({ role, content }) => ({ role, text: content, state: 'done' }));
	}

	async retry() {
		const last = this.turns.at(-1);
		const question = this.turns.at(-2);
		if (question?.role !== 'user' || !last || (last.state !== 'failed' && last.state !== 'stopped'))
			return;
		if (last.text) {
			// the daemon accepts a follow-up, not a token offset
			await this.send('Continue from where you stopped.');
		} else {
			await this.send(question.text, true);
		}
	}

	// returns false when nothing was sent
	async send(text: string, retry = false) {
		const prompt = text.trim();
		if (!prompt || this.streaming) return false;
		this.streaming = true;
		sessions.ensure(this.id, prompt);
		sessions.busy.add(this.id);
		// Pi is in another chat, or lost this one when Tiles restarted
		if (!(await this.#inPi()) && !(await this.#resume())) {
			this.streaming = false;
			sessions.busy.delete(this.id);
			sessions.load();
			return false;
		}
		if (retry) this.turns.pop();
		else this.turns.push({ role: 'user', text: prompt });
		const reply: Turn = {
			role: 'assistant',
			text: '',
			messages: [],
			tools: {},
			phase: 'waiting',
			since: Date.now(),
			state: 'streaming'
		};
		this.turns.push(reply);
		const live = this.turns[this.turns.length - 1];

		let listed = false;
		this.#controller = new AbortController();
		// keeps the status line's loading state fresh
		const loading = setInterval(() => {
			if (live.phase === 'waiting' && tiles.model?.state !== 'loaded') tiles.ping();
		}, 1500);
		try {
			for await (const { event, data } of stream('agent/prompt', {
				method: 'POST',
				body: { message: prompt },
				signal: this.#controller.signal
			})) {
				if (event === 'error') throw new Error(data);
				const update = JSON.parse(data);
				if (event === 'save_failed') {
					toasts.show(`Couldn't save this chat: ${update.reason}`);
					continue;
				}
				// the daemon saves the message before its first event
				if (!listed) {
					listed = true;
					sessions.load();
				}
				apply(live, update);
			}
			const reason = live.messages?.at(-1)?.stopReason;
			if (
				this.#controller.signal.aborted ||
				reason === 'aborted' ||
				reason === 'length' ||
				(live.state === 'failed' && live.text)
			) {
				live.state = 'stopped';
			} else if (live.state === 'streaming') {
				live.state = live.text ? 'done' : 'failed';
			}
		} catch (err) {
			live.state = live.text ? 'stopped' : 'failed';
			live.error =
				err instanceof ApiError && err.status === 0
					? 'Lost connection to Tiles'
					: (err as Error).message;
		}
		clearInterval(loading);
		this.streaming = false;
		sessions.busy.delete(this.id);
		this.#controller = null;
		sessions.load();
		return true;
	}

	// Pi goes on with it in a fresh session, the daemon hands Pi the chat so far
	async #resume() {
		try {
			await api('session/resume', 'POST', { session_id: this.id });
			chats.live = this;
			return true;
		} catch (err) {
			toasts.show((err as Error).message);
			return false;
		}
	}

	#inPi() {
		return api<{ sessionId: string }>('agent/state').then(
			(state) => state.sessionId === this.id,
			() => false
		);
	}

	stop() {
		this.#controller?.abort();
	}
}

class Chats {
	// the chat Pi is in, any other one is resumed on its next message
	live = $state<Conversation | null>(null);

	async start(text: string) {
		const { id } = await api<{ id: string }>('session/new', 'POST');
		this.live = new Conversation(id);
		await goto(`/chat/${id}`);
		this.live.send(text);
	}

	// Pi may still be in it after a reload
	async open(id: string) {
		if (this.live?.id === id) return this.live;
		const conversation = new Conversation(id);
		// agent/state blocks while a reply streams, and only the live chat streams
		const asking = this.live?.streaming
			? null
			: api<{ sessionId: string }>('agent/state').catch(() => null);
		const [, state] = await Promise.all([conversation.load(), asking]);
		if (state?.sessionId === id) this.live = conversation;
		return conversation;
	}
}

export const chats = new Chats();
export type { Conversation, Turn };
