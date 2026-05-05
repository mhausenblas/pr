import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('$lib/server/secrets', () => ({
	getGitHubToken: () => 'test-gh-token'
}));

describe('/api/enrich', () => {
	let originalFetch: typeof globalThis.fetch;

	beforeEach(() => {
		originalFetch = globalThis.fetch;
		vi.resetModules();
	});

	afterEach(() => {
		globalThis.fetch = originalFetch;
	});

	function mockRequest(body: any): { request: Request } {
		return {
			request: new Request('http://localhost/api/enrich', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			})
		};
	}

	it('returns 400 for missing required fields', async () => {
		const mod = await import('./+server');
		try {
			await mod.POST(mockRequest({ changelog: '', owner: '', repo: '' }));
			expect.unreachable('Should have thrown');
		} catch (e: any) {
			expect(e.status).toBe(400);
		}
	});

	it('returns empty enriched for non-github platform', async () => {
		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({
			changelog: 'text #123',
			owner: 'group',
			repo: 'project',
			platform: 'gitlab'
		}));
		const data = await response.json();
		expect(data.enriched).toBe('');
	});

	it('fetches and formats GitHub PR details', async () => {
		globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
			const u = url.toString();
			if (u.includes('/pulls/42')) {
				return new Response(JSON.stringify({
					title: 'Fix memory leak',
					body: 'This PR fixes a critical memory leak',
					labels: [{ name: 'bug' }, { name: 'critical' }],
					state: 'closed'
				}), { status: 200, headers: { 'Content-Type': 'application/json' } });
			}
			return new Response('Not Found', { status: 404 });
		}) as any;

		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({
			changelog: 'Fixed memory leak (#42)',
			owner: 'test',
			repo: 'repo',
			platform: 'github'
		}));
		const data = await response.json();

		expect(data.enriched).toContain('PR #42: Fix memory leak');
		expect(data.enriched).toContain('bug, critical');
		expect(data.enriched).toContain('closed');
		expect(data.count).toBe(1);
	});

	it('falls back to issue when PR not found', async () => {
		globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
			const u = url.toString();
			if (u.includes('/pulls/50')) {
				return new Response('Not Found', { status: 404 });
			}
			if (u.includes('/issues/50')) {
				return new Response(JSON.stringify({
					title: 'Feature request',
					body: 'Please add this feature',
					labels: [{ name: 'enhancement' }],
					state: 'open'
				}), { status: 200, headers: { 'Content-Type': 'application/json' } });
			}
			return new Response('Not Found', { status: 404 });
		}) as any;

		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({
			changelog: 'See #50',
			owner: 'test',
			repo: 'repo',
			platform: 'github'
		}));
		const data = await response.json();

		expect(data.enriched).toContain('Issue #50: Feature request');
		expect(data.count).toBe(1);
	});

	it('caps at 20 refs to avoid rate limiting', async () => {
		let fetchCount = 0;
		globalThis.fetch = vi.fn(async () => {
			fetchCount++;
			return new Response('Not Found', { status: 404 });
		}) as any;

		// Generate changelog with 30 refs
		const changelog = Array.from({ length: 30 }, (_, i) => `#${100 + i}`).join(' ');

		const mod = await import('./+server');
		await mod.POST(mockRequest({
			changelog,
			owner: 'test',
			repo: 'repo',
			platform: 'github'
		}));

		// Each ref tries pulls then issues = 2 fetches per ref, capped at 20 refs = 40 max
		expect(fetchCount).toBeLessThanOrEqual(40);
	});

	it('passes GitHub token in Authorization header', async () => {
		let capturedHeaders: Record<string, string> = {};

		globalThis.fetch = vi.fn(async (_url: any, opts?: any) => {
			capturedHeaders = opts?.headers || {};
			return new Response(JSON.stringify({
				title: 'Test',
				body: 'body',
				labels: [],
				state: 'open'
			}), { status: 200, headers: { 'Content-Type': 'application/json' } });
		}) as any;

		const mod = await import('./+server');
		await mod.POST(mockRequest({
			changelog: '#99',
			owner: 'test',
			repo: 'repo',
			platform: 'github'
		}));

		expect(capturedHeaders.Authorization).toBe('Bearer test-gh-token');
	});

	it('handles fetch errors gracefully', async () => {
		globalThis.fetch = vi.fn(async () => {
			throw new Error('Network error');
		}) as any;

		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({
			changelog: '#100 #200',
			owner: 'test',
			repo: 'repo',
			platform: 'github'
		}));
		const data = await response.json();

		// Should not crash, just return empty results
		expect(data.count).toBe(0);
		expect(data.enriched).toBe('');
	});

	it('truncates long PR bodies to 2000 chars', async () => {
		const longBody = 'x'.repeat(5000);

		globalThis.fetch = vi.fn(async (url: string | URL | Request) => {
			const u = url.toString();
			if (u.includes('/pulls/10')) {
				return new Response(JSON.stringify({
					title: 'Big PR',
					body: longBody,
					labels: [],
					state: 'merged'
				}), { status: 200, headers: { 'Content-Type': 'application/json' } });
			}
			return new Response('Not Found', { status: 404 });
		}) as any;

		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({
			changelog: '#10',
			owner: 'test',
			repo: 'repo',
			platform: 'github'
		}));
		const data = await response.json();

		// The body in the enriched output should be truncated
		expect(data.count).toBe(1);
		// The fetchGitHubRef function slices body to 2000 chars
		expect(data.enriched.length).toBeLessThan(longBody.length);
	});
});
