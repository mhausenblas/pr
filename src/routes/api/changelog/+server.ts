import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { parseRepoUrl } from '$lib/utils';
import { getGitHubToken, getGitLabToken, getCodebergToken } from '$lib/server/secrets';
import { ChangelogRequestSchema } from '$lib/schemas';

const CHANGELOG_PATHS = ['CHANGELOG.md', 'CHANGES.md', 'HISTORY.md', 'changelog.md', 'CHANGELOG.rst'];

async function fetchGitHub(owner: string, repo: string, token?: string): Promise<string | null> {
	const ghHeaders: Record<string, string> = { Accept: 'application/vnd.github.v3+json' };
	if (token) ghHeaders.Authorization = `Bearer ${token}`;
	// Try CHANGELOG directory first (e.g. Kubernetes keeps per-version files)
	const dirRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/CHANGELOG`, {
		headers: ghHeaders
	});
	if (dirRes.ok) {
		const files: { name: string; download_url: string }[] = await dirRes.json();
		const mdFiles = files
			.filter(f => f.name.endsWith('.md') && f.name !== 'README.md')
			.sort((a, b) => {
				const va = a.name.match(/(\d+)\.(\d+)/);
				const vb = b.name.match(/(\d+)\.(\d+)/);
				if (va && vb) return (+vb[1] - +va[1]) || (+vb[2] - +va[2]);
				return b.name.localeCompare(a.name);
			})
			.slice(0, 3);
		if (mdFiles.length) {
			const contents = await Promise.all(mdFiles.map(async f => {
				const r = await fetch(f.download_url);
				if (!r.ok) return '';
				const text = await r.text();
				return text.length > 30_000 ? text.slice(0, 30_000) + '\n\n[...truncated]' : text;
			}));
			const combined = contents.filter(Boolean).join('\n\n---\n\n');
			if (combined) return combined;
		}
	}
	// Try root-level changelog files
	for (const path of CHANGELOG_PATHS) {
		const res = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/HEAD/${path}`);
		if (!res.ok) continue;
		const text = await res.text();
		// Skip stub/redirect files and index files that link to per-version changelogs
		if (text.length > 200
			&& /^#{1,3}\s+[vV]?\d+\.\d+/m.test(text)
			&& !/\]\([^)]*changelog/i.test(text)) return text;
	}
	// Try GitHub releases API as fallback
	const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases?per_page=20`, {
		headers: ghHeaders
	});
	if (res.ok) {
		const releases = await res.json();
		if (releases.length) {
			return releases.map((r: { tag_name: string; name: string; published_at: string; body: string }) =>
				`## ${r.tag_name}${r.name && r.name !== r.tag_name ? ` — ${r.name}` : ''} (${r.published_at?.slice(0, 10) || 'unknown'})\n\n${r.body || 'No release notes.'}`
			).join('\n\n---\n\n');
		}
	}
	// Last resort: probe for Kubernetes-style per-version files (only if CHANGELOG dir returned 404)
	if (dirRes.status === 404) {
		const knownFiles: string[] = [];
		for (let v = 50; v >= 1; v--) {
			if (knownFiles.length >= 3) break;
			const url = `https://raw.githubusercontent.com/${owner}/${repo}/HEAD/CHANGELOG/CHANGELOG-1.${v}.md`;
			const r = await fetch(url, { method: 'HEAD' });
			if (r.ok) knownFiles.push(url);
		}
		if (knownFiles.length) {
			const contents = await Promise.all(knownFiles.map(async url => {
				const r = await fetch(url);
				if (!r.ok) return '';
				const text = await r.text();
				return text.length > 30_000 ? text.slice(0, 30_000) + '\n\n[...truncated]' : text;
			}));
			const combined = contents.filter(Boolean).join('\n\n---\n\n');
			if (combined) return combined;
		}
	}
	return null;
}

async function fetchGitLab(owner: string, repo: string, token?: string): Promise<string | null> {
	const glHeaders: Record<string, string> = {};
	if (token) glHeaders['PRIVATE-TOKEN'] = token;
	const projectId = encodeURIComponent(`${owner}/${repo}`);
	for (const path of CHANGELOG_PATHS) {
		const res = await fetch(`https://gitlab.com/api/v4/projects/${projectId}/repository/files/${encodeURIComponent(path)}/raw?ref=HEAD`, { headers: glHeaders });
		if (res.ok) return res.text();
	}
	const res = await fetch(`https://gitlab.com/api/v4/projects/${projectId}/releases?per_page=20`, { headers: glHeaders });
	if (!res.ok) return null;
	const releases = await res.json();
	if (!releases.length) return null;
	return releases.map((r: { tag_name: string; name: string; released_at: string; description: string }) =>
		`## ${r.tag_name}${r.name ? ` — ${r.name}` : ''} (${r.released_at?.slice(0, 10) || 'unknown'})\n\n${r.description || 'No release notes.'}`
	).join('\n\n---\n\n');
}

async function fetchCodeberg(owner: string, repo: string, token?: string): Promise<string | null> {
	const base = 'https://codeberg.org';
	const cbHeaders: Record<string, string> = {};
	if (token) cbHeaders.Authorization = `token ${token}`;
	// Try changelog files via raw content
	for (const path of CHANGELOG_PATHS) {
		const res = await fetch(`${base}/${owner}/${repo}/raw/branch/main/${path}`);
		if (res.ok) { const t = await res.text(); if (t.length > 200 && /^#{1,3}\s+[vV]?\d+\.\d+/m.test(t) && !/\]\([^)]*changelog/i.test(t)) return t; }
		const res2 = await fetch(`${base}/${owner}/${repo}/raw/branch/master/${path}`);
		if (res2.ok) { const t = await res2.text(); if (t.length > 200 && /^#{1,3}\s+[vV]?\d+\.\d+/m.test(t) && !/\]\([^)]*changelog/i.test(t)) return t; }
	}
	// Try releases via Gitea API
	const res = await fetch(`${base}/api/v1/repos/${owner}/${repo}/releases?limit=20`, { headers: cbHeaders });
	if (res.ok) {
		const releases = await res.json();
		if (Array.isArray(releases) && releases.length) {
			return releases.map((r: { tag_name: string; name: string; created_at: string; body: string }) =>
				`## ${r.tag_name}${r.name && r.name !== r.tag_name ? ` - ${r.name}` : ''} (${r.created_at?.slice(0, 10) || 'unknown'})\n\n${r.body || 'No release notes.'}`
			).join('\n\n---\n\n');
		}
	}
	// Try tags as last resort
	const tagsRes = await fetch(`${base}/api/v1/repos/${owner}/${repo}/tags?limit=20`, { headers: cbHeaders });
	if (tagsRes.ok) {
		const tags = await tagsRes.json();
		if (Array.isArray(tags) && tags.length) {
			return tags.map((t: { name: string; message: string }) =>
				`## ${t.name}\n\n${t.message || 'No description.'}`
			).join('\n\n---\n\n');
		}
	}
	return null;
}

export const POST: RequestHandler = async ({ request }) => {
	const parsed = ChangelogRequestSchema.safeParse(await request.json());
	if (!parsed.success) throw error(400, parsed.error.issues[0].message);
	const repoUrl = parsed.data.url;

	const info = parseRepoUrl(repoUrl);
	if (!info) throw error(400, 'Invalid repository URL');

	const changelog = info.platform === 'github'
		? await fetchGitHub(info.owner, info.repo, getGitHubToken() || undefined)
		: info.platform === 'codeberg'
		? await fetchCodeberg(info.owner, info.repo, getCodebergToken() || undefined)
		: await fetchGitLab(info.owner, info.repo, getGitLabToken() || undefined);

	if (!changelog) throw error(404, 'No changelog found for this repository');

	// Truncate to ~100k chars to stay within LLM context limits
	const content = changelog.length > 100_000 ? changelog.slice(0, 100_000) + '\n\n[...truncated]' : changelog;

	return json({ content, repo: `${info.owner}/${info.repo}`, platform: info.platform });
};
