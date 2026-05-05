import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('$lib/server/secrets', () => ({
	getLLMApiKey: () => 'test-server-key'
}));

describe('/api/chat', () => {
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
			request: new Request('http://localhost/api/chat', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			})
		};
	}

	it('returns 400 when no messages provided', async () => {
		const mod = await import('./+server');
		try {
			await mod.POST(mockRequest({
				config: { provider: 'openai', apiKey: 'key', model: 'gpt-4o' },
				messages: [],
				changelog: 'test',
				repo: 'a/b'
			}));
			expect.unreachable('Should have thrown');
		} catch (e: any) {
			expect(e.status).toBe(400);
		}
	});

	it('returns 400 for unknown provider', async () => {
		const mod = await import('./+server');
		try {
			await mod.POST(mockRequest({
				config: { provider: 'unknown', apiKey: 'key', model: 'm' },
				messages: [{ role: 'user', content: 'hi' }],
				changelog: 'test',
				repo: 'a/b'
			}));
			expect.unreachable('Should have thrown');
		} catch (e: any) {
			expect(e.status === 400 || e.status === 502).toBe(true);
		}
	});

	it('calls OpenAI API and returns reply', async () => {
		globalThis.fetch = vi.fn(async () => {
			return new Response(JSON.stringify({
				choices: [{ message: { content: 'Here is the changelog summary' } }]
			}), { status: 200, headers: { 'Content-Type': 'application/json' } });
		}) as any;

		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({
			config: { provider: 'openai', apiKey: 'test-key', model: 'gpt-4o' },
			messages: [{ role: 'user', content: 'What changed?' }],
			changelog: '## 1.0.0\n- Initial release',
			repo: 'test/repo'
		}));
		const data = await response.json();

		expect(data.reply).toBe('Here is the changelog summary');
	});

	it('sends correct headers to OpenAI', async () => {
		let capturedHeaders: Record<string, string> = {};
		let capturedBody: any;

		globalThis.fetch = vi.fn(async (_url: any, opts?: any) => {
			capturedHeaders = Object.fromEntries(new Headers(opts?.headers).entries());
			capturedBody = JSON.parse(opts?.body);
			return new Response(JSON.stringify({
				choices: [{ message: { content: 'reply' } }]
			}), { status: 200, headers: { 'Content-Type': 'application/json' } });
		}) as any;

		const mod = await import('./+server');
		await mod.POST(mockRequest({
			config: { provider: 'openai', apiKey: 'sk-test', model: 'gpt-4o' },
			messages: [{ role: 'user', content: 'hi' }],
			changelog: 'log',
			repo: 'a/b'
		}));

		expect(capturedHeaders['authorization']).toBe('Bearer test-server-key');
		expect(capturedHeaders['content-type']).toBe('application/json');
		expect(capturedBody.model).toBe('gpt-4o');
		expect(capturedBody.messages[0].role).toBe('system');
		expect(capturedBody.messages[1].role).toBe('user');
	});

	it('calls Claude API with correct format', async () => {
		let capturedHeaders: Record<string, string> = {};
		let capturedBody: any;

		globalThis.fetch = vi.fn(async (_url: any, opts?: any) => {
			capturedHeaders = Object.fromEntries(new Headers(opts?.headers).entries());
			capturedBody = JSON.parse(opts?.body);
			return new Response(JSON.stringify({
				content: [{ text: 'Claude reply' }]
			}), { status: 200, headers: { 'Content-Type': 'application/json' } });
		}) as any;

		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({
			config: { provider: 'claude', apiKey: 'claude-key', model: 'claude-sonnet-4-20250514' },
			messages: [{ role: 'user', content: 'hi' }],
			changelog: 'log',
			repo: 'a/b'
		}));
		const data = await response.json();

		expect(data.reply).toBe('Claude reply');
		expect(capturedHeaders['x-api-key']).toBe('test-server-key');
		expect(capturedHeaders['anthropic-version']).toBe('2023-06-01');
		expect(capturedBody.max_tokens).toBe(2048);
	});

	it('calls Gemini API with key in header', async () => {
		let capturedUrl = '';
		let capturedHeaders: Record<string, string> = {};

		globalThis.fetch = vi.fn(async (url: any, opts?: any) => {
			capturedUrl = url.toString();
			capturedHeaders = Object.fromEntries(new Headers(opts?.headers).entries());
			return new Response(JSON.stringify({
				candidates: [{ content: { parts: [{ text: 'Gemini reply' }] } }]
			}), { status: 200, headers: { 'Content-Type': 'application/json' } });
		}) as any;

		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({
			config: { provider: 'gemini', apiKey: 'gem-key', model: 'gemini-pro' },
			messages: [{ role: 'user', content: 'hi' }],
			changelog: 'log',
			repo: 'a/b'
		}));
		const data = await response.json();

		expect(data.reply).toBe('Gemini reply');
		expect(capturedUrl).not.toContain('key=');
		expect(capturedHeaders['x-goog-api-key']).toBe('test-server-key');
		expect(capturedUrl).toContain('gemini-pro');
	});

	it('uses local LLM baseUrl for local provider', async () => {
		let capturedUrl = '';

		globalThis.fetch = vi.fn(async (url: any) => {
			capturedUrl = url.toString();
			return new Response(JSON.stringify({
				choices: [{ message: { content: 'local reply' } }]
			}), { status: 200, headers: { 'Content-Type': 'application/json' } });
		}) as any;

		const mod = await import('./+server');
		const response = await mod.POST(mockRequest({
			config: { provider: 'local', apiKey: '', model: 'llama', baseUrl: 'http://myhost:8080/v1' },
			messages: [{ role: 'user', content: 'hi' }],
			changelog: 'log',
			repo: 'a/b'
		}));
		const data = await response.json();

		expect(data.reply).toBe('local reply');
		expect(capturedUrl).toContain('http://myhost:8080/v1/chat/completions');
	});

	it('defaults local provider to 127.0.0.1:1234', async () => {
		let capturedUrl = '';

		globalThis.fetch = vi.fn(async (url: any) => {
			capturedUrl = url.toString();
			return new Response(JSON.stringify({
				choices: [{ message: { content: 'reply' } }]
			}), { status: 200, headers: { 'Content-Type': 'application/json' } });
		}) as any;

		const mod = await import('./+server');
		await mod.POST(mockRequest({
			config: { provider: 'local', apiKey: '', model: 'llama' },
			messages: [{ role: 'user', content: 'hi' }],
			changelog: 'log',
			repo: 'a/b'
		}));

		expect(capturedUrl).toContain('http://127.0.0.1:1234/v1/chat/completions');
	});

	it('returns 502 when upstream API fails', async () => {
		globalThis.fetch = vi.fn(async () => {
			return new Response('Internal Server Error', { status: 500 });
		}) as any;

		const mod = await import('./+server');
		try {
			await mod.POST(mockRequest({
				config: { provider: 'openai', apiKey: 'key', model: 'gpt-4o' },
				messages: [{ role: 'user', content: 'hi' }],
				changelog: 'log',
				repo: 'a/b'
			}));
			expect.unreachable('Should have thrown');
		} catch (e: any) {
			expect(e.status).toBe(502);
		}
	});

	it('includes repo name in system prompt', async () => {
		let capturedBody: any;

		globalThis.fetch = vi.fn(async (_url: any, opts?: any) => {
			capturedBody = JSON.parse(opts?.body);
			return new Response(JSON.stringify({
				choices: [{ message: { content: 'reply' } }]
			}), { status: 200, headers: { 'Content-Type': 'application/json' } });
		}) as any;

		const mod = await import('./+server');
		await mod.POST(mockRequest({
			config: { provider: 'openai', apiKey: 'key', model: 'gpt-4o' },
			messages: [{ role: 'user', content: 'hi' }],
			changelog: 'log',
			repo: 'kubernetes/kubernetes'
		}));

		const systemMsg = capturedBody.messages[0];
		expect(systemMsg.role).toBe('system');
		expect(systemMsg.content).toContain('kubernetes/kubernetes');
		expect(systemMsg.content).toContain('<changelog>');
	});
});
