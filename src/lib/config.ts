import { DEFAULT_MODELS } from '$lib/types';
import type { LLMConfig, SourceConfig } from '$lib/types';
import { encrypt, decrypt } from '$lib/crypto';

const KEY = 'llm-config';
const SOURCE_KEY = 'source-config';

const SENSITIVE_LLM_FIELDS: (keyof LLMConfig)[] = ['apiKey'];
const SENSITIVE_SOURCE_FIELDS: (keyof SourceConfig)[] = ['githubToken', 'gitlabToken', 'codebergToken'];

const defaults: LLMConfig = {
	provider: 'bedrock',
	apiKey: '',
	model: DEFAULT_MODELS.bedrock,
	region: 'eu-west-1'
};

const sourceDefaults: SourceConfig = { githubToken: '', gitlabToken: '', codebergToken: '' };

function storage() {
	return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
}

// --- LLM Config ---

export function loadConfig(): LLMConfig {
	const s = storage();
	if (!s) return { ...defaults };
	try {
		const raw = s.getItem(KEY);
		return raw ? { ...defaults, ...JSON.parse(raw) } : { ...defaults };
	} catch {
		return { ...defaults };
	}
}

export async function loadConfigAsync(): Promise<LLMConfig> {
	const config = loadConfig();
	const s = storage();
	if (!s) return config;
	for (const field of SENSITIVE_LLM_FIELDS) {
		const enc = s.getItem(`${KEY}:${field}`);
		if (enc) {
			try { (config as any)[field] = await decrypt(enc); } catch { /* corrupted — use default */ }
		}
	}
	return config;
}

export async function saveConfig(config: LLMConfig) {
	const s = storage();
	if (!s) return;
	const safe: Record<string, unknown> = { ...config };
	for (const field of SENSITIVE_LLM_FIELDS) {
		const val = (config as any)[field];
		delete safe[field];
		if (val) {
			s.setItem(`${KEY}:${field}`, await encrypt(val));
		} else {
			s.removeItem(`${KEY}:${field}`);
		}
	}
	s.setItem(KEY, JSON.stringify(safe));
}

// --- Source Config ---

export function loadSourceConfig(): SourceConfig {
	return { ...sourceDefaults };
}

export async function loadSourceConfigAsync(): Promise<SourceConfig> {
	const config = { ...sourceDefaults };
	const s = storage();
	if (!s) return config;
	for (const field of SENSITIVE_SOURCE_FIELDS) {
		const enc = s.getItem(`${SOURCE_KEY}:${field}`);
		if (enc) {
			try { (config as any)[field] = await decrypt(enc); } catch { /* corrupted — use default */ }
		}
	}
	return config;
}

export async function saveSourceConfig(config: SourceConfig) {
	const s = storage();
	if (!s) return;
	for (const field of SENSITIVE_SOURCE_FIELDS) {
		const val = (config as any)[field];
		if (val) {
			s.setItem(`${SOURCE_KEY}:${field}`, await encrypt(val));
		} else {
			s.removeItem(`${SOURCE_KEY}:${field}`);
		}
	}
}
