import { describe, it, expect, beforeEach, vi } from 'vitest';
import { loadConfig, loadConfigAsync, saveConfig, loadSourceConfig, loadSourceConfigAsync, saveSourceConfig } from '$lib/config';

// Mock sessionStorage
const store: Record<string, string> = {};
const sessionStorageMock = {
	getItem: vi.fn((key: string) => store[key] ?? null),
	setItem: vi.fn((key: string, value: string) => { store[key] = value; }),
	removeItem: vi.fn((key: string) => { delete store[key]; }),
	clear: vi.fn(() => { for (const k in store) delete store[k]; })
};
Object.defineProperty(globalThis, 'sessionStorage', { value: sessionStorageMock, writable: true, configurable: true });

// Mock Web Crypto API for tests
const mockKey = {} as CryptoKey;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

Object.defineProperty(globalThis, 'crypto', {
	value: {
		subtle: {
			generateKey: vi.fn(async () => mockKey),
			exportKey: vi.fn(async () => encoder.encode('0123456789abcdef0123456789abcdef').buffer),
			importKey: vi.fn(async () => mockKey),
			encrypt: vi.fn(async (_algo: any, _key: any, data: ArrayBuffer) => {
				// Simple mock: return data as-is (no real encryption in tests)
				return data;
			}),
			decrypt: vi.fn(async (_algo: any, _key: any, data: ArrayBuffer) => {
				return data;
			})
		},
		getRandomValues: vi.fn((arr: Uint8Array) => {
			arr.fill(0);
			return arr;
		})
	},
	writable: true,
	configurable: true
});

beforeEach(() => {
	sessionStorageMock.clear();
	vi.clearAllMocks();
});

describe('loadConfig (sync)', () => {
	it('returns defaults when sessionStorage is empty', () => {
		const config = loadConfig();
		expect(config.provider).toBe('bedrock');
		expect(config.apiKey).toBe('');
		expect(config.region).toBe('eu-west-1');
		expect(config.model).toBeDefined();
	});

	it('loads non-sensitive fields from sessionStorage', () => {
		store['llm-config'] = JSON.stringify({ provider: 'openai', model: 'gpt-4o' });
		const config = loadConfig();
		expect(config.provider).toBe('openai');
		expect(config.model).toBe('gpt-4o');
	});

	it('merges saved config with defaults', () => {
		store['llm-config'] = JSON.stringify({ provider: 'claude' });
		const config = loadConfig();
		expect(config.provider).toBe('claude');
		expect(config.region).toBe('eu-west-1');
	});

	it('returns defaults on invalid JSON', () => {
		store['llm-config'] = 'not-json{{{';
		const config = loadConfig();
		expect(config.provider).toBe('bedrock');
	});
});

describe('saveConfig + loadConfigAsync', () => {
	it('persists non-sensitive fields as JSON', async () => {
		await saveConfig({ provider: 'gemini', apiKey: '', model: 'gemini-pro' });
		const saved = JSON.parse(store['llm-config']);
		expect(saved.provider).toBe('gemini');
		expect(saved.model).toBe('gemini-pro');
		// apiKey should NOT be in the JSON blob
		expect(saved.apiKey).toBeUndefined();
	});

	it('encrypts apiKey separately', async () => {
		await saveConfig({ provider: 'openai', apiKey: 'my-secret-key', model: 'gpt-4o' });
		// Encrypted value stored under separate key
		expect(store['llm-config:apiKey']).toBeDefined();
		// Not stored in the main JSON
		const saved = JSON.parse(store['llm-config']);
		expect(saved.apiKey).toBeUndefined();
	});

	it('removes encrypted key when value is empty', async () => {
		store['llm-config:apiKey'] = 'old-encrypted-value';
		await saveConfig({ provider: 'openai', apiKey: '', model: 'gpt-4o' });
		expect(store['llm-config:apiKey']).toBeUndefined();
	});

	it('loadConfigAsync decrypts apiKey', async () => {
		await saveConfig({ provider: 'openai', apiKey: 'test-key', model: 'gpt-4o' });
		const config = await loadConfigAsync();
		expect(config.provider).toBe('openai');
		expect(config.apiKey).toBe('test-key');
	});
});

describe('loadSourceConfig (sync)', () => {
	it('returns defaults', () => {
		const config = loadSourceConfig();
		expect(config.githubToken).toBe('');
		expect(config.gitlabToken).toBe('');
		expect(config.codebergToken).toBe('');
	});
});

describe('saveSourceConfig + loadSourceConfigAsync', () => {
	it('encrypts all tokens', async () => {
		await saveSourceConfig({ githubToken: 'ghp_abc', gitlabToken: 'glpat-xyz', codebergToken: '' });
		expect(store['source-config:githubToken']).toBeDefined();
		expect(store['source-config:gitlabToken']).toBeDefined();
		expect(store['source-config:codebergToken']).toBeUndefined();
	});

	it('loadSourceConfigAsync decrypts tokens', async () => {
		await saveSourceConfig({ githubToken: 'ghp_test', gitlabToken: '', codebergToken: 'tok' });
		const config = await loadSourceConfigAsync();
		expect(config.githubToken).toBe('ghp_test');
		expect(config.codebergToken).toBe('tok');
		expect(config.gitlabToken).toBe('');
	});
});

describe('config without sessionStorage (SSR)', () => {
	it('loadConfig returns defaults when sessionStorage is undefined', () => {
		const orig = globalThis.sessionStorage;
		Object.defineProperty(globalThis, 'sessionStorage', { value: undefined, writable: true, configurable: true });

		const config = loadConfig();
		expect(config.provider).toBe('bedrock');

		Object.defineProperty(globalThis, 'sessionStorage', { value: orig, writable: true, configurable: true });
	});

	it('saveConfig is a no-op when sessionStorage is undefined', async () => {
		const orig = globalThis.sessionStorage;
		Object.defineProperty(globalThis, 'sessionStorage', { value: undefined, writable: true, configurable: true });

		await expect(saveConfig({ provider: 'openai', apiKey: '', model: 'gpt-4o' })).resolves.toBeUndefined();

		Object.defineProperty(globalThis, 'sessionStorage', { value: orig, writable: true, configurable: true });
	});
});
