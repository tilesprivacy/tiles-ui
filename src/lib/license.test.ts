import { afterEach, expect, test, vi } from 'vitest';
import { ApiError } from './api.ts';
import { activateLicense, activationError, licensePlans, licenseStatus } from './license.ts';

afterEach(() => vi.unstubAllGlobals());

function reply(body: unknown, status = 200) {
	const fetch = vi.fn(async () => Response.json(body, { status }));
	vi.stubGlobal('fetch', fetch);
	return fetch;
}

test('only an unactivated device is free', async () => {
	reply({ reason: 'device_not_activated' }, 404);
	await expect(licenseStatus()).resolves.toBe('free');
	reply({ reason: 'No route' }, 404);
	await expect(licenseStatus()).rejects.toMatchObject({ status: 404 });
	reply({ reason: 'license_unavailable' }, 503);
	await expect(licenseStatus()).rejects.toMatchObject({ status: 503 });
});

test('revocation overrides activation and an offline grant still counts', async () => {
	reply({ data: { activated: true, status: 'revoked', offline: false } });
	await expect(licenseStatus()).resolves.toBe('revoked');
	reply({ reason: 'license_revoked' }, 403);
	await expect(licenseStatus()).resolves.toBe('revoked');
	reply({ data: { activated: true, status: 'active', offline: true } });
	await expect(licenseStatus()).resolves.toBe('active');
});

test('activation sends the trimmed key in the POST body', async () => {
	const fetch = reply({ data: { status: 'active', offline: false } });
	await activateLicense('  test-Key\n');
	expect(fetch).toHaveBeenCalledWith(
		'/v1/tilekit/license/activate',
		expect.objectContaining({ method: 'POST', body: '{"license_key":"test-Key"}' })
	);
});

test('a full license and a bound device have different remedies', () => {
	expect(activationError(new ApiError(403, 'activation_limit_reached'))).toContain('Free a slot');
	expect(activationError(new ApiError(409, 'already_activated'))).toContain('Deactivate');
});

test('plans come from Tilekit even when the website is offline', async () => {
	const data = { title: 'Plans', description: '', plans: [], offline: true };
	const fetch = reply({ data });
	await expect(licensePlans()).resolves.toEqual(data);
	expect(fetch).toHaveBeenCalledWith(
		'/v1/tilekit/license/plans',
		expect.objectContaining({ method: 'GET' })
	);
});
