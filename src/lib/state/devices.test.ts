import { afterEach, expect, it, vi } from 'vitest';
import { api } from '#lib/api.ts';
import { devices, duration } from './devices.svelte.ts';

vi.mock('#lib/api.ts', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/api.ts')>()),
	api: vi.fn()
}));
const request = vi.mocked(api);

afterEach(() => {
	request.mockReset();
	devices.network = true;
	devices.list = [];
});

it('creates scoped grants without enabling compute hosting', async () => {
	request.mockResolvedValueOnce({ token: 'token' });
	expect(duration(52)).toBe('2 days 4 hours');
	await expect(devices.grant('peer', 52, 'Studio')).resolves.toBe('token');
	expect(request).toHaveBeenCalledExactlyOnceWith('authz/create-token', 'POST', {
		aud_did: 'peer',
		aud_nickname: 'Studio',
		capability: { type: 'remote_inference', command: 'use' },
		expiration_from_now_secs: 187200
	});
});

it('does not unlink anyone when stopping compute', async () => {
	devices.list = [{ user_id: 'a', username: null }];
	await devices.stop();
	expect(request).toHaveBeenCalledExactlyOnceWith('net/inference/unshare', 'POST');
	expect(devices.list).toHaveLength(1);
});

it('accepts a compute token without granting reciprocal trust', async () => {
	request.mockResolvedValueOnce({ type: 'Peer', aud_did: 'me', did: 'host' });
	await expect(
		devices.join('token', 'me', {
			access_type: 'compute_only',
			did: 'host',
			expires_at: 2000000000
		})
	).resolves.toBeNull();
	expect(request).toHaveBeenCalledTimes(1);
});

it('rejects empty and invalid time limits before sending anything', async () => {
	for (const hours of [0, -1, NaN, Infinity])
		await expect(devices.grant('peer', hours, 'Studio')).rejects.toThrow();
	expect(request).not.toHaveBeenCalled();
});

it.each([
	{ type: 'Peer', aud_did: 'me', did: 'host' },
	{ type: 'Linked', aud_did: 'someone else', did: 'host' }
])('does not reciprocate an invalid pairing grant', async (grant) => {
	request.mockResolvedValueOnce(grant);
	await expect(devices.join('token', 'me')).rejects.toThrow('Invalid pairing token');
	expect(request).toHaveBeenCalledTimes(1);
});

it('only removes the selected device after a successful revoke', async () => {
	devices.list = [
		{ user_id: 'a', username: null },
		{ user_id: 'b', username: null }
	];
	request.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
	await expect(devices.unlink('a')).rejects.toThrow();
	expect(devices.list).toHaveLength(2);
	await devices.unlink('a');
	expect(devices.list.map((d) => d.user_id)).toEqual(['b']);
});
