import { error, type Handle } from '@sveltejs/kit';

const WINDOW_MS = 60_000; // 1 minute
const MAX_REQUESTS = 20; // per window per IP

const rateMap = new Map<string, number[]>();

// Clean up stale entries every 5 minutes
setInterval(() => {
	const now = Date.now();
	for (const [key, timestamps] of rateMap) {
		const valid = timestamps.filter((t) => now - t < WINDOW_MS);
		if (valid.length === 0) rateMap.delete(key);
		else rateMap.set(key, valid);
	}
}, 300_000);

export const handle: Handle = async ({ event, resolve }) => {
	if (!event.url.pathname.startsWith('/api/')) {
		return resolve(event);
	}

	const ip = event.getClientAddress();
	const now = Date.now();
	const timestamps = (rateMap.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);

	if (timestamps.length >= MAX_REQUESTS) {
		throw error(429, 'Too many requests. Please try again later.');
	}

	timestamps.push(now);
	rateMap.set(ip, timestamps);

	return resolve(event);
};
