import { SvelteSet } from 'svelte/reactivity';
import { api, ApiError } from '#lib/api.ts';
import { sessions } from '#lib/state/sessions.svelte.ts';
import type { Device } from '#lib/types.ts';

export type Peer = Device & { expires_at: number; direction: 'incoming' | 'outgoing' };
export type TokenPreview = {
	access_type: 'trusted' | 'compute_only';
	expires_at: number;
	did: string;
};
export type DeviceAction = 'invite' | 'peer' | 'host' | 'receiver' | 'rename' | 'revoke' | 'stop';
export const deviceName = (device: Device) =>
	device.username || device.user_id.slice(0, 14) + '…' + device.user_id.slice(-4);

export function shortId(did: string) {
	return did.slice(-8, -4) + '-' + did.slice(-4);
}

export function duration(hours: number) {
	const days = Math.floor(hours / 24);
	const rest = hours % 24;
	return [
		days && days + (days === 1 ? ' day' : ' days'),
		rest && rest + (rest === 1 ? ' hour' : ' hours')
	]
		.filter(Boolean)
		.join(' ');
}

class Devices {
	list = $state<Device[]>([]);
	network = $state(true);
	syncing = new SvelteSet<string>();

	async refresh() {
		this.list = await api<Device[]>('peers/list-linked-devices', 'POST');
	}

	async load() {
		try {
			await this.refresh();
			const { is_network_running } = await api<{ is_network_running: boolean }>(
				'net/status',
				'POST'
			);
			this.network = is_network_running;
			return true;
		} catch {
			return false;
		}
	}

	async startNetwork() {
		if (!this.network) {
			await api('net/start-network', 'POST');
			this.network = true;
		}
	}

	async status() {
		const status = await api<{ running: boolean; ticket?: string | null }>('net/inference/status');
		if (typeof status.running !== 'boolean') throw new Error('Unknown sharing status');
		// older daemons ignore time limits and return an unrestricted ticket
		return { running: status.running, legacy: 'ticket' in status };
	}

	async share() {
		await this.startNetwork();
		const status = await this.status();
		if (status.legacy || status.running) return status;
		await api('net/inference/share', 'POST');
		return { running: true, legacy: false };
	}

	async computePeers() {
		return api<Peer[]>('peers/compute');
	}

	async preview(token: string, signal: AbortSignal) {
		return api<TokenPreview>('authz/preview-token', 'POST', { delegated_token: token }, signal);
	}

	async grant(did: string, hours: number, name: string) {
		const seconds = hours * 3600;
		if (!did || !Number.isSafeInteger(seconds) || seconds <= 0) throw new Error('Invalid grant');
		// creating a grant must not turn on hosting
		const { token } = await api<{ token: string }>('authz/create-token', 'POST', {
			aud_did: did,
			aud_nickname: name,
			capability: { type: 'remote_inference', command: 'use' },
			expiration_from_now_secs: seconds
		});
		if (!token) throw new Error('Missing compute token');
		return token;
	}

	async stop() {
		await api('net/inference/unshare', 'POST');
	}

	async invite(id: string) {
		await this.startNetwork();
		const { token } = await api<{ token: string }>('authz/create-token', 'POST', {
			aud_did: id,
			capability: { type: 'all' },
			aud_nickname: null,
			// match the trusted-device lifetime used by the cli
			expiration_from_now_secs: 365 * 86400
		});
		return token;
	}

	async join(token: string, account: string, preview?: TokenPreview) {
		await this.startNetwork();
		const grant = await api<{ did: string; aud_did: string; type: string }>(
			'authz/add-token',
			'POST',
			{
				delegated_token: token,
				issuer_nickname: null
			}
		).catch((err) => {
			if (err instanceof ApiError && [400, 422].includes(err.status))
				throw new Error('Invalid pairing token');
			throw err;
		});
		if (
			grant.aud_did !== account ||
			!grant.did ||
			grant.did === account ||
			(preview && preview.did !== grant.did)
		)
			throw new Error('Invalid pairing token');
		if (grant.type === 'Peer' && preview?.access_type === 'compute_only') return null;
		if (grant.type !== 'Linked' || preview?.access_type === 'compute_only')
			throw new Error('Invalid pairing token');
		await api('net/link-device', 'POST', { token });
		await this.refresh();
		return grant.did;
	}

	async sync(device: Device) {
		this.syncing.add(device.user_id);
		try {
			await this.startNetwork();
			await api('net/sync-with-device', 'POST', { handle: device.user_id });
		} finally {
			this.syncing.delete(device.user_id);
		}
		await sessions.load();
	}

	async rename(did: string, name: string) {
		const renamed = await api<Device>('peers/update-peer', 'POST', {
			user_did: did,
			username: name.trim()
		});
		const device = this.list.find((d) => d.user_id === did);
		if (device) device.username = renamed.username;
	}

	async unlink(id: string) {
		await api('peers/revoke', 'POST', { peer_did: id });
		this.list = this.list.filter((d) => d.user_id !== id);
	}
}

export const devices = new Devices();
