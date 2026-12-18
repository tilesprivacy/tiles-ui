import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, stream } from '#lib/api.ts';
import { chats } from './chat.svelte.ts';
import { compute, computeHosts } from './compute.svelte.ts';
import { devices } from './devices.svelte.ts';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('#lib/api.ts', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/api.ts')>()),
	api: vi.fn(),
	stream: vi.fn()
}));

const linux = { user_id: 'linux', username: 'Laptop' };
const request = vi.mocked(api);
const events = vi.mocked(stream);
let drop: () => void;

beforeEach(() => {
	request.mockImplementation(async (path) => {
		if (path === 'session/new') return { id: 'chat' };
		if (path === 'agent/state') return { sessionId: 'chat' };
		if (path === 'session/list') return [];
		if (path.endsWith('/chats')) return { chats: [] };
	});
	events.mockImplementation(async function* (path, options) {
		if (path !== 'net/inference/connect') return;
		const closed = new Promise<void>((resolve) => {
			drop = resolve;
			options?.signal?.addEventListener('abort', () => resolve());
		});
		yield { event: 'connected', data: '""' };
		await closed;
	});
});

afterEach(() => {
	compute.select(null);
	chats.live = null;
	devices.network = true;
	vi.resetAllMocks();
});

it('combines linked devices and current incoming grants once per device', () => {
	const grant = { ...linux, direction: 'incoming', expires_at: 101 } as const;
	const other = { ...grant, user_id: 'other' };
	expect(
		computeHosts(
			[linux],
			[
				{ ...grant, username: null },
				other,
				{ ...grant, user_id: 'expired', expires_at: 100 },
				{ ...grant, user_id: 'out', direction: 'outgoing' }
			],
			100000
		)
	).toEqual([linux, other]);
});

it('waits for the tunnel, then routes the first message and retries to the chosen device', async () => {
	devices.network = false;
	compute.select(linux);
	expect(await chats.start('too early')).toBe(false);
	expect(request).toHaveBeenCalledWith('net/start-network', 'POST');
	await vi.waitFor(() => expect(compute.connection?.ready).toBe(true));
	expect(events).toHaveBeenCalledWith(
		'net/inference/connect',
		expect.objectContaining({
			method: 'POST',
			body: { connect_param: 'linux' }
		})
	);
	await chats.start('first');
	await vi.waitFor(() => expect(chats.busy).toBe(false));
	expect(request).toHaveBeenCalledWith('session/new', 'POST', { remote: true });
	expect(compute.connection?.ready).toBe(true);

	expect(events).toHaveBeenCalledWith(
		'agent/prompt',
		expect.objectContaining({ body: { message: 'first' } })
	);
	await chats.live!.retry();
	expect(events.mock.calls.filter(([path]) => path === 'agent/prompt')).toHaveLength(2);
	expect(request.mock.calls.some(([path]) => path === 'session/resume')).toBe(false);
});

it('resumes on a route change even when Pi reports the same chat id', async () => {
	const chat = await chats.open('chat');
	compute.select(linux);
	await vi.waitFor(() => expect(compute.connection?.ready).toBe(true));
	await chat.send('remote');
	expect(request).toHaveBeenCalledWith('session/resume', 'POST', {
		session_id: 'chat',
		remote: true
	});
	const signal = events.mock.calls[0][1]?.signal;
	compute.select(null);
	expect(signal?.aborted).toBe(true);
	await chat.send('local');
	expect(request).toHaveBeenCalledWith('session/resume', 'POST', {
		session_id: 'chat',
		remote: false
	});
});

it('blocks sends and retries on disconnect until an explicit reconnect', async () => {
	compute.select(linux);
	await vi.waitFor(() => expect(compute.connection?.ready).toBe(true));
	const chat = await chats.open('chat');
	await chat.send('remote');
	drop();
	await vi.waitFor(() => expect(compute.connection?.error).toBeTruthy());
	events.mockClear();
	expect(await chat.send('blocked')).toBe(false);
	await chat.retry();
	expect(events).not.toHaveBeenCalled();
	compute.select(linux);
	await vi.waitFor(() => expect(compute.connection?.ready).toBe(true));
	await chat.retry();
	expect(events).toHaveBeenCalledWith('agent/prompt', expect.anything());
});

it('keeps permission errors visible without exposing peer details', async () => {
	events.mockImplementationOnce(async function* () {
		yield {
			event: 'error',
			data: JSON.stringify({ reason: 'Authorization failed', detail: 'private' })
		};
	});
	compute.select(linux);
	await vi.waitFor(() => expect(compute.connection?.error).toContain('denied'));
	expect(compute.connection?.error).not.toContain('private');
	expect(await chats.start('blocked')).toBe(false);
	expect(request).not.toHaveBeenCalled();
});

it('uses one connection across new and existing chats until switched back', async () => {
	compute.select(linux);
	await vi.waitFor(() => expect(compute.connection?.ready).toBe(true));
	await chats.start('first');
	await vi.waitFor(() => expect(chats.busy).toBe(false));
	const other = await chats.open('other');
	await other.send('second');
	expect(request).toHaveBeenCalledWith('session/resume', 'POST', {
		session_id: 'other',
		remote: true
	});
	expect(events.mock.calls.filter(([path]) => path === 'net/inference/connect')).toHaveLength(1);
	compute.select(null);
	await chats.start('third');
	await vi.waitFor(() => expect(chats.busy).toBe(false));
	expect(request).toHaveBeenCalledWith('session/new', 'POST', { remote: false });
});

it('closes a revoked connection without silently dropping back to local compute', async () => {
	compute.select(linux);
	await vi.waitFor(() => expect(compute.connection?.ready).toBe(true));
	compute.revoked('other');
	expect(compute.connection?.ready).toBe(true);
	compute.revoked('linux');
	expect(events.mock.calls[0][1]?.signal?.aborted).toBe(true);
	expect(await chats.start('blocked')).toBe(false);
	expect(request).not.toHaveBeenCalled();
});

it('checks grant expiration again before sending on an open connection', async () => {
	const peer = { ...linux, direction: 'incoming', expires_at: Date.now() / 1000 + 60 } as const;
	compute.select(peer);
	await vi.waitFor(() => expect(compute.connection?.ready).toBe(true));
	const now = vi.spyOn(Date, 'now').mockReturnValue(peer.expires_at * 1000);
	try {
		expect(await chats.start('blocked')).toBe(false);
		expect(compute.connection?.error).toContain('expired');
		expect(request).not.toHaveBeenCalled();
	} finally {
		now.mockRestore();
	}
});
