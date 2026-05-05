export function parseRepoUrl(url: string) {
	const gh = url.match(/github\.com\/([^/]+)\/([^/]+)/);
	if (gh) return { platform: 'github' as const, owner: gh[1], repo: gh[2].replace(/\.git$/, '') };
	const gl = url.match(/gitlab\.com\/([^/]+)\/([^/]+)/);
	if (gl) return { platform: 'gitlab' as const, owner: gl[1], repo: gl[2].replace(/\.git$/, '') };
	const cb = url.match(/codeberg\.org\/([^/]+)\/([^/]+)/);
	if (cb) return { platform: 'codeberg' as const, owner: cb[1], repo: cb[2].replace(/\.git$/, '') };
	return null;
}

export function extractRefs(text: string): number[] {
	const refs = new Set<number>();
	const re = /#(\d{2,})/g;
	let m;
	while ((m = re.exec(text)) !== null) refs.add(+m[1]);
	return [...refs];
}

export interface RefDetail {
	number: number;
	type: 'pr' | 'issue';
	title: string;
	body: string;
	labels: string[];
	state: string;
}

export function formatRefs(refs: RefDetail[]): string {
	if (!refs.length) return '';
	return '\n\n<referenced_prs_and_issues>\n' +
		refs.map(r =>
			`### ${r.type === 'pr' ? 'PR' : 'Issue'} #${r.number}: ${r.title}\nState: ${r.state} | Labels: ${r.labels.join(', ') || 'none'}\n${r.body || 'No description.'}`
		).join('\n\n') +
		'\n</referenced_prs_and_issues>';
}

export function extractVersions(text: string): string[] {
	const re = /##\s+v?(\d+\.\d+(?:\.\d+)?(?:-[a-zA-Z0-9.]+)?)/gm;
	const versions = new Set<string>();
	let m;
	while ((m = re.exec(text)) !== null) versions.add(m[1]);
	return [...versions].sort((a, b) => {
		const pa = a.split(/[.-]/).map(Number);
		const pb = b.split(/[.-]/).map(Number);
		for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
			const diff = (pb[i] || 0) - (pa[i] || 0);
			if (diff !== 0) return diff;
		}
		return 0;
	});
}

export function slugify(text: string): string {
	return text.toLowerCase().replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
}

export function autoLinkRefs(md: string, repoName: string): string {
	const repoBase = `https://github.com/${repoName}`;
	return md.replace(/(?<!\[[^\]]*?)(?<!\()#(\d{2,})/g, `[🔗#$1](${repoBase}/pull/$1)`);
}
