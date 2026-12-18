import { api, ApiError } from './api.ts';

type Plan = {
	id: string;
	name: string;
	tagline: string | null;
	price?: string;
	cadence?: string;
	availabilityLabel?: string;
	featuresIntro: string | null;
	features: string[];
	ctaLabel: string;
	url?: string;
};

type Link = { label: string; url: string };

export type PlanCatalog = {
	title: string;
	description: string;
	plans: Plan[];
	footnote?: string;
	footnotes?: { marker: string; text: string; link?: Link }[];
	offline: boolean;
	license?: { prompt: string; ctaLabel: string };
	sponsor?: { title: string; description: string; ctaLabel: string; url?: string };
	faq?: {
		title: string;
		items: { question: string; answer: string; link?: Link }[];
	};
	legal?: (string | Link)[];
};

export function licensePlans() {
	return api<PlanCatalog>('license/plans');
}

type License = { status: 'active' | 'revoked'; offline: boolean };

export async function licenseStatus() {
	try {
		return (await api<License>('license/status')).status;
	} catch (err) {
		if (err instanceof ApiError) {
			if (err.reason === 'device_not_activated') return 'free';
			if (err.reason === 'license_revoked') return 'revoked';
		}
		throw err;
	}
}

export function activateLicense(key: string) {
	return api<License>('license/activate', 'POST', { license_key: key.trim() });
}

export function activationError(err: unknown) {
	if (err instanceof ApiError) {
		switch (err.reason) {
			case 'invalid_request':
			case 'license_not_found':
				return 'Invalid license key. Check the key in your confirmation email and try again.';
			case 'activation_limit_reached':
				return 'Device limit reached. Free a slot in the Polar customer portal and try again.';
			case 'already_activated':
				return 'This device uses another license. Deactivate it before using this key.';
			case 'license_revoked':
				return 'This license was revoked. Enter a different key.';
			case 'activation_in_progress':
				return 'Activation is already in progress. Try again shortly.';
			case 'rate_limited':
				return 'Too many attempts. Wait a moment and try again.';
		}
		if (!err.status) return "Can't reach Tiles. Check that the daemon is running.";
	}
	return 'Couldn’t verify this key. Try again later.';
}
