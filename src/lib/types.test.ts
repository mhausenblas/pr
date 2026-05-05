import { describe, it, expect } from 'vitest';
import {
	EXAMPLE_REPOS,
	EXAMPLE_PROMPTS,
	DEFAULT_MODELS,
	PROVIDER_LABELS
} from '$lib/types';
import type { LLMProvider, LLMConfig, SourceConfig, ChatMessage, RepoInfo } from '$lib/types';

describe('EXAMPLE_REPOS', () => {
	it('is a non-empty array', () => {
		expect(EXAMPLE_REPOS.length).toBeGreaterThan(0);
	});

	it('each repo has required fields', () => {
		for (const repo of EXAMPLE_REPOS) {
			expect(repo.name).toBeTruthy();
			expect(repo.url).toMatch(/^https:\/\//);
			expect(repo.logo).toMatch(/^https:\/\//);
			expect(repo.description).toBeTruthy();
		}
	});

	it('contains repos from multiple platforms', () => {
		const urls = EXAMPLE_REPOS.map(r => r.url);
		expect(urls.some(u => u.includes('github.com'))).toBe(true);
		expect(urls.some(u => u.includes('codeberg.org'))).toBe(true);
	});
});

describe('EXAMPLE_PROMPTS', () => {
	it('is a non-empty array of strings', () => {
		expect(EXAMPLE_PROMPTS.length).toBeGreaterThan(0);
		for (const p of EXAMPLE_PROMPTS) {
			expect(typeof p).toBe('string');
			expect(p.length).toBeGreaterThan(0);
		}
	});
});

describe('DEFAULT_MODELS', () => {
	const providers: LLMProvider[] = ['bedrock', 'claude', 'openai', 'gemini', 'local'];

	it('has a model for every provider', () => {
		for (const p of providers) {
			expect(DEFAULT_MODELS[p]).toBeTruthy();
			expect(typeof DEFAULT_MODELS[p]).toBe('string');
		}
	});
});

describe('PROVIDER_LABELS', () => {
	it('has a label for every provider', () => {
		const providers: LLMProvider[] = ['bedrock', 'claude', 'openai', 'gemini', 'local'];
		for (const p of providers) {
			expect(PROVIDER_LABELS[p]).toBeTruthy();
		}
	});
});

describe('type contracts', () => {
	it('LLMConfig shape is valid', () => {
		const config: LLMConfig = { provider: 'openai', apiKey: 'key', model: 'gpt-4o' };
		expect(config.provider).toBe('openai');
	});

	it('LLMConfig with optional fields', () => {
		const config: LLMConfig = { provider: 'bedrock', apiKey: '', model: 'm', region: 'us-east-1', baseUrl: 'http://localhost' };
		expect(config.region).toBe('us-east-1');
		expect(config.baseUrl).toBe('http://localhost');
	});

	it('SourceConfig shape is valid', () => {
		const config: SourceConfig = { githubToken: 'a', gitlabToken: 'b', codebergToken: 'c' };
		expect(config.githubToken).toBe('a');
	});

	it('ChatMessage shape is valid', () => {
		const msg: ChatMessage = { role: 'user', content: 'hello' };
		expect(msg.role).toBe('user');
		const reply: ChatMessage = { role: 'assistant', content: 'hi' };
		expect(reply.role).toBe('assistant');
	});

	it('RepoInfo shape is valid', () => {
		const info: RepoInfo = { url: 'https://github.com/a/b', platform: 'github', owner: 'a', repo: 'b' };
		expect(info.platform).toBe('github');
	});
});
