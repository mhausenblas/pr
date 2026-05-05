import { describe, it, expect } from 'vitest';
import {
	parseRepoUrl,
	extractRefs,
	formatRefs,
	extractVersions,
	slugify,
	autoLinkRefs
} from '$lib/utils';
import type { RefDetail } from '$lib/utils';

// ─── parseRepoUrl ───

describe('parseRepoUrl', () => {
	it('parses GitHub URLs', () => {
		const result = parseRepoUrl('https://github.com/owner/repo');
		expect(result).toEqual({ platform: 'github', owner: 'owner', repo: 'repo' });
	});

	it('parses GitHub URLs with .git suffix', () => {
		const result = parseRepoUrl('https://github.com/owner/repo.git');
		expect(result).toEqual({ platform: 'github', owner: 'owner', repo: 'repo' });
	});

	it('parses GitHub URLs with trailing path segments', () => {
		const result = parseRepoUrl('https://github.com/kubernetes/kubernetes/tree/master/CHANGELOG');
		expect(result).toEqual({ platform: 'github', owner: 'kubernetes', repo: 'kubernetes' });
	});

	it('parses GitLab URLs', () => {
		const result = parseRepoUrl('https://gitlab.com/group/project');
		expect(result).toEqual({ platform: 'gitlab', owner: 'group', repo: 'project' });
	});

	it('parses GitLab URLs with .git suffix', () => {
		const result = parseRepoUrl('https://gitlab.com/group/project.git');
		expect(result).toEqual({ platform: 'gitlab', owner: 'group', repo: 'project' });
	});

	it('parses Codeberg URLs', () => {
		const result = parseRepoUrl('https://codeberg.org/ziglang/zig');
		expect(result).toEqual({ platform: 'codeberg', owner: 'ziglang', repo: 'zig' });
	});

	it('returns null for unsupported URLs', () => {
		expect(parseRepoUrl('https://bitbucket.org/owner/repo')).toBeNull();
		expect(parseRepoUrl('https://example.com')).toBeNull();
		expect(parseRepoUrl('not-a-url')).toBeNull();
		expect(parseRepoUrl('')).toBeNull();
	});

	it('handles URLs with http (no s)', () => {
		// The regex doesn't require https specifically
		const result = parseRepoUrl('http://github.com/owner/repo');
		expect(result).toEqual({ platform: 'github', owner: 'owner', repo: 'repo' });
	});
});

// ─── extractRefs ───

describe('extractRefs', () => {
	it('extracts PR/issue references from text', () => {
		const refs = extractRefs('Fixed #123 and #456');
		expect(refs).toContain(123);
		expect(refs).toContain(456);
	});

	it('deduplicates references', () => {
		const refs = extractRefs('#100 #100 #100');
		expect(refs).toEqual([100]);
	});

	it('ignores single-digit references', () => {
		const refs = extractRefs('See #1 and #5');
		expect(refs).toEqual([]);
	});

	it('extracts multi-digit references', () => {
		const refs = extractRefs('#10 #99 #1000 #12345');
		expect(refs).toContain(10);
		expect(refs).toContain(99);
		expect(refs).toContain(1000);
		expect(refs).toContain(12345);
	});

	it('returns empty array for text without refs', () => {
		expect(extractRefs('No references here')).toEqual([]);
		expect(extractRefs('')).toEqual([]);
	});

	it('handles refs in markdown context', () => {
		const text = '- Fix crash (#234)\n- Improve perf [#567](http://example.com)';
		const refs = extractRefs(text);
		expect(refs).toContain(234);
		expect(refs).toContain(567);
	});
});

// ─── formatRefs ───

describe('formatRefs', () => {
	it('returns empty string for empty array', () => {
		expect(formatRefs([])).toBe('');
	});

	it('formats a single PR', () => {
		const refs: RefDetail[] = [{
			number: 42,
			type: 'pr',
			title: 'Fix bug',
			body: 'Detailed description',
			labels: ['bug'],
			state: 'closed'
		}];
		const result = formatRefs(refs);
		expect(result).toContain('<referenced_prs_and_issues>');
		expect(result).toContain('PR #42: Fix bug');
		expect(result).toContain('State: closed');
		expect(result).toContain('Labels: bug');
		expect(result).toContain('Detailed description');
	});

	it('formats an issue', () => {
		const refs: RefDetail[] = [{
			number: 99,
			type: 'issue',
			title: 'Feature request',
			body: '',
			labels: [],
			state: 'open'
		}];
		const result = formatRefs(refs);
		expect(result).toContain('Issue #99: Feature request');
		expect(result).toContain('Labels: none');
		expect(result).toContain('No description.');
	});

	it('formats multiple refs', () => {
		const refs: RefDetail[] = [
			{ number: 1, type: 'pr', title: 'A', body: 'a', labels: ['x'], state: 'closed' },
			{ number: 2, type: 'issue', title: 'B', body: 'b', labels: ['y', 'z'], state: 'open' }
		];
		const result = formatRefs(refs);
		expect(result).toContain('PR #1: A');
		expect(result).toContain('Issue #2: B');
		expect(result).toContain('Labels: y, z');
	});
});

// ─── extractVersions ───

describe('extractVersions', () => {
	it('extracts versions from changelog headings', () => {
		const text = '## 1.2.3\n\nChanges\n\n## 1.1.0\n\nOlder changes';
		const versions = extractVersions(text);
		expect(versions).toContain('1.2.3');
		expect(versions).toContain('1.1.0');
	});

	it('handles v-prefixed versions', () => {
		const text = '## v2.0.0\n\n## v1.9.0';
		const versions = extractVersions(text);
		expect(versions).toContain('2.0.0');
		expect(versions).toContain('1.9.0');
	});

	it('sorts versions in descending order', () => {
		const text = '## 1.0.0\n## 3.0.0\n## 2.0.0';
		const versions = extractVersions(text);
		expect(versions[0]).toBe('3.0.0');
		expect(versions[1]).toBe('2.0.0');
		expect(versions[2]).toBe('1.0.0');
	});

	it('handles pre-release versions', () => {
		const text = '## 2.0.0-beta.1\n## 1.0.0';
		const versions = extractVersions(text);
		expect(versions).toContain('2.0.0-beta.1');
		expect(versions).toContain('1.0.0');
	});

	it('handles two-segment versions', () => {
		const text = '## 1.30\n## 1.29';
		const versions = extractVersions(text);
		expect(versions).toContain('1.30');
		expect(versions).toContain('1.29');
		expect(versions[0]).toBe('1.30');
	});

	it('deduplicates versions', () => {
		const text = '## 1.0.0\n## 1.0.0';
		expect(extractVersions(text)).toEqual(['1.0.0']);
	});

	it('returns empty array for text without versions', () => {
		expect(extractVersions('No versions here')).toEqual([]);
		expect(extractVersions('')).toEqual([]);
	});

	it('ignores non-heading version patterns', () => {
		// Only ## headings should match
		const text = 'Version 1.0.0 was released\n## 2.0.0';
		const versions = extractVersions(text);
		expect(versions).toEqual(['2.0.0']);
	});
});

// ─── slugify ───

describe('slugify', () => {
	it('converts text to lowercase slug', () => {
		expect(slugify('Hello World')).toBe('hello-world');
	});

	it('replaces special characters with hyphens', () => {
		expect(slugify('v1.2.3 — Release Notes')).toBe('v1-2-3-release-notes');
	});

	it('strips leading and trailing hyphens', () => {
		expect(slugify('--hello--')).toBe('hello');
	});

	it('handles empty string', () => {
		expect(slugify('')).toBe('');
	});

	it('collapses multiple non-word chars into single hyphen', () => {
		expect(slugify('a   b...c')).toBe('a-b-c');
	});
});

// ─── autoLinkRefs ───

describe('autoLinkRefs', () => {
	it('links bare #refs to GitHub PRs', () => {
		const result = autoLinkRefs('Fixed #1234', 'owner/repo');
		expect(result).toBe('Fixed [🔗#1234](https://github.com/owner/repo/pull/1234)');
	});

	it('links multiple refs', () => {
		const result = autoLinkRefs('#100 and #200', 'a/b');
		expect(result).toContain('[🔗#100](https://github.com/a/b/pull/100)');
		expect(result).toContain('[🔗#200](https://github.com/a/b/pull/200)');
	});

	it('ignores single-digit refs', () => {
		const result = autoLinkRefs('See #1', 'a/b');
		expect(result).toBe('See #1');
	});

	it('does not double-link already linked refs', () => {
		const input = '[#1234](https://github.com/a/b/pull/1234)';
		const result = autoLinkRefs(input, 'a/b');
		// Should not create nested links
		expect(result).not.toContain('[🔗#1234]');
	});

	it('handles text with no refs', () => {
		expect(autoLinkRefs('No refs here', 'a/b')).toBe('No refs here');
	});
});
