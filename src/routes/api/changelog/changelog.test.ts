import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('$lib/server/secrets', () => ({
	getGitHubToken: () => 'test-gh-token',
	getGitLabToken: () => '',
	getCodebergToken: () => ''
}));

describe('/api/changelog', () => {
	let POST: any;
	let originalFetch: typeof globalThis.fetch;

	beforeEach(async () => {
		originalFetch = globalThis.fetch;
		// Dynamic import to allow mocking fetch before module loads
		vi.resetModules();
	});

	function mockRequest(body: any): { request: Request } {
		return {
			request: new Request('http://localhost/api/changelog', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			})
		};
	}

	it('returns 400 for missing url', async () => {
		const mod = await import('./+server');
		POST = mod.POST;
		try {
			await POST(mockRequest({}));
			expect.unreachable('Should have thrown');
		} catch (e: any) {
			expect(e.status).toBe(400);
		}
	});

	it('returns 400 for invalid repository URL', async () => {
		const mod = await import('./+server');
		POST = mod.POST;
		try {
			await POST(mockRequest({ url: 'https://bitbucket.org/owner/repo' }));
			expect.unreachable('Should have thrown');
		} catch (e: any) {
			expect(e.status).toBe(400);
		}
	});

	it('returns changelog content for a GitHub repo with root CHANGELOG.md', async () => {
		const changelogContent = '# Changelog\n\n## 2.0.0\n\n- Breaking change\n\n## 1.0.0\n\n- Initial release\n\nLots of content here to pass the 200 char threshold. '.repeat(3);

		globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
			const u = url.toString();
			if (u.includes('/contents/CHANGELOG')) {
				return new Response('Not Found', { status: 404 });
			}
			if (u.includes('raw.githubusercontent.com') && u.includes('CHANGELOG.md')) {
				return new Response(changelogContent, { status: 200 });
			}
			return new Response('Not Found', { status: 404 });
		}) as any;

		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({ url: 'https://github.com/test/repo' }));
		const data = await response.json();

		expect(data.content).toContain('Changelog');
		expect(data.repo).toBe('test/repo');
		expect(data.platform).toBe('github');

		globalThis.fetch = originalFetch;
	});

	it('falls back to GitHub releases API when no changelog file found', async () => {
		globalThis.fetch = vi.fn(async (url: string | URL | Request, opts?: any) => {
			const u = url.toString();
			if (u.includes('/contents/CHANGELOG')) {
				return new Response('Not Found', { status: 404 });
			}
			if (u.includes('raw.githubusercontent.com')) {
				return new Response('Not Found', { status: 404 });
			}
			if (u.includes('CHANGELOG-1.')) {
				return new Response('Not Found', { status: 404 });
			}
			if (u.includes('/releases')) {
				return new Response(JSON.stringify([
					{ tag_name: 'v1.0.0', name: 'First Release', published_at: '2024-01-01T00:00:00Z', body: 'Initial release notes' }
				]), { status: 200, headers: { 'Content-Type': 'application/json' } });
			}
			return new Response('Not Found', { status: 404 });
		}) as any;

		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({ url: 'https://github.com/test/repo' }));
		const data = await response.json();

		expect(data.content).toContain('v1.0.0');
		expect(data.content).toContain('Initial release notes');

		globalThis.fetch = originalFetch;
	});

	it('returns 404 when no changelog is found at all', async () => {
		globalThis.fetch = vi.fn(async () => {
			return new Response('Not Found', { status: 404 });
		}) as any;

		const mod = await import('./+server');
		try {
			await mod.POST(mockRequest({ url: 'https://github.com/test/empty-repo' }));
			expect.unreachable('Should have thrown');
		} catch (e: any) {
			expect(e.status).toBe(404);
		}

		globalThis.fetch = originalFetch;
	});

	it('truncates changelogs over 100k chars', async () => {
		const hugeContent = '## 1.0.0\n' + 'x'.repeat(150_000);

		globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
			const u = url.toString();
			if (u.includes('/contents/CHANGELOG')) {
				return new Response('Not Found', { status: 404 });
			}
			if (u.includes('raw.githubusercontent.com') && u.includes('CHANGELOG.md')) {
				return new Response(hugeContent, { status: 200 });
			}
			return new Response('Not Found', { status: 404 });
		}) as any;

		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({ url: 'https://github.com/test/repo' }));
		const data = await response.json();

		expect(data.content.length).toBeLessThanOrEqual(100_020); // 100k + truncation message
		expect(data.content).toContain('[...truncated]');

		globalThis.fetch = originalFetch;
	});

	it('passes GitHub token in Authorization header', async () => {
		let capturedHeaders: Record<string, string> = {};
		const changelogContent = '## 1.0.0\n' + 'x'.repeat(300);

		globalThis.fetch = vi.fn(async (url: string | URL | Request, opts?: any) => {
			const u = url.toString();
			if (u.includes('/contents/CHANGELOG')) {
				capturedHeaders = opts?.headers || {};
				return new Response('Not Found', { status: 404 });
			}
			if (u.includes('raw.githubusercontent.com') && u.includes('CHANGELOG.md')) {
				return new Response(changelogContent, { status: 200 });
			}
			return new Response('Not Found', { status: 404 });
		}) as any;

		const mod = await import('./+server');
		await mod.POST(mockRequest({ url: 'https://github.com/test/repo' }));

		expect(capturedHeaders.Authorization).toBe('Bearer test-gh-token');

		globalThis.fetch = originalFetch;
	});
});
