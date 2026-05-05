import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { extractRefs, formatRefs } from '$lib/utils';
import type { RefDetail } from '$lib/utils';
import { getGitHubToken } from '$lib/server/secrets';
import { EnrichRequestSchema } from '$lib/schemas';

async function fetchGitHubRef(owner: string, repo: string, num: number, token?: string): Promise<RefDetail | null> {
	const headers: Record<string, string> = { Accept: 'application/vnd.github.v3+json' };
	if (token) headers.Authorization = `Bearer ${token}`;
	// Try as PR first, fall back to issue
	for (const type of ['pulls', 'issues'] as const) {
		const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/${type}/${num}`, {
			headers
		});
		if (!res.ok) continue;
		const data = await res.json();
		const body = (data.body || '').slice(0, 2000);
		return {
			number: num,
			type: type === 'pulls' ? 'pr' : 'issue',
			title: data.title,
			body,
			labels: (data.labels || []).map((l: { name: string }) => l.name),
			state: data.state
		};
	}
	return null;
}

export const POST: RequestHandler = async ({ request }) => {
	const parsed = EnrichRequestSchema.safeParse(await request.json());
	if (!parsed.success) throw error(400, parsed.error.issues[0].message);
	const { changelog, owner, repo, platform } = parsed.data;

	if (platform !== 'github') return json({ enriched: '' });

	const refs = extractRefs(changelog);
	// Cap at 20 refs to avoid rate limiting
	const toFetch = refs.slice(0, 20);
	const token = getGitHubToken() || undefined;

	const results = await Promise.all(
		toFetch.map(num => fetchGitHubRef(owner, repo, num, token).catch(() => null))
	);

	const details = results.filter((r): r is RefDetail => r !== null);
	return json({ enriched: formatRefs(details), count: details.length });
};
