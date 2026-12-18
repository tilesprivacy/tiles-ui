import { ApiError, stream } from '#lib/api.ts';
import { devices, type Peer } from './devices.svelte.ts';
import type { Device } from '#lib/types.ts';

export function computeHosts(linked: Device[], grants: Peer[], now = Date.now()) {
	const hosts = new Map(linked.map((device) => [device.user_id, device]));
	for (const peer of grants) {
		if (peer.direction === 'incoming' && peer.expires_at * 1000 > now && !hosts.has(peer.user_id))
			hosts.set(peer.user_id, peer);
	}
	return [...hosts.values()];
}

class Connection {
	ready = $state(false);
	error = $state('');
	#controller = new AbortController();

	constructor(readonly device: Device) {}

	valid() {
		if ('expires_at' in this.device && Number(this.device.expires_at) * 1000 <= Date.now())
			this.close('Compute access expired. Ask for a new grant.');
		return !this.#controller.signal.aborted;
	}

	close(reason = '') {
		this.error = reason;
		this.#controller.abort();
		this.ready = false;
	}

	async connect() {
		const { signal } = this.#controller;
		let reason = 'Check that the other device is online and sharing compute.';
		try {
			if (!this.valid()) return;
			await devices.startNetwork();
			if (signal.aborted) return;
			// the daemon keeps the proxy alive only while this stream is open
			for await (const { event, data } of stream('net/inference/connect', {
				method: 'POST',
				body: { connect_param: this.device.user_id },
				signal
			})) {
				if (signal.aborted) return;
				if (event === 'connected') {
					if (!this.valid()) return;
					this.ready = true;
					reason = 'The compute device disconnected.';
				}
				if (event === 'error') {
					if (JSON.parse(data).reason === 'Authorization failed')
						reason = 'The other device denied compute access.';
					break;
				}
			}
		} catch (err) {
			if (err instanceof ApiError && err.status === 409)
				reason = 'Tiles already has a compute connection. Disconnect it and try again.';
		} finally {
			if (!signal.aborted) {
				this.ready = false;
				this.error = reason;
			}
		}
	}
}

class Compute {
	connection = $state<Connection | null>(null);

	available(target: Connection | null) {
		return target === this.connection && (!target || (target.ready && target.valid()));
	}

	revoked(id: string) {
		if (this.connection?.device.user_id === id)
			this.connection.close('This device is no longer linked.');
	}

	select(device: Device | null) {
		const current = this.connection;
		if (current && current.device.user_id === device?.user_id && !current.error) return;
		current?.close();
		this.connection = device ? new Connection(device) : null;
		void this.connection?.connect();
	}
}

export const compute = new Compute();
export type { Connection };
