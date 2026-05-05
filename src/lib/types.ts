export type LLMProvider = 'bedrock' | 'claude' | 'openai' | 'gemini' | 'local';

export interface LLMConfig {
	provider: LLMProvider;
	apiKey: string;
	model: string;
	baseUrl?: string; // for local LLMs
	region?: string; // for Bedrock
}

export type SourcePlatform = 'github' | 'gitlab' | 'codeberg';

export interface SourceConfig {
	githubToken: string;
	gitlabToken: string;
	codebergToken: string;
}

export interface ChatMessage {
	role: 'user' | 'assistant';
	content: string;
}

export interface RepoInfo {
	url: string;
	platform: 'github' | 'gitlab';
	owner: string;
	repo: string;
}

export const EXAMPLE_REPOS = [
	{
		name: 'OpenTelemetry Collector',
		url: 'https://github.com/open-telemetry/opentelemetry-collector',
		logo: 'https://raw.githubusercontent.com/cncf/artwork/main/projects/opentelemetry/icon/color/opentelemetry-icon-color.svg',
		description: 'Vendor-agnostic observability pipeline for receiving, processing, and exporting telemetry data.'
	},
	{
		name: 'Kubernetes',
		url: 'https://github.com/kubernetes/kubernetes/tree/master/CHANGELOG',
		logo: 'https://raw.githubusercontent.com/kubernetes/kubernetes/master/logo/logo.svg',
		description: 'Production-grade container orchestration system for automating deployment, scaling, and management.'
	},
	{
		name: 'Rust',
		url: 'https://github.com/rust-lang/rust',
		logo: 'https://www.rust-lang.org/logos/rust-logo-512x512.png',
		description: 'A systems programming language focused on safety, speed, and concurrency.'
	},
	{
		name: 'Node.js',
		url: 'https://github.com/nodejs/node',
		logo: 'https://nodejs.org/static/logos/jsIconGreen.svg',
		description: 'JavaScript runtime built on V8 for building fast, scalable network applications.'
	},
	{
		name: 'Deno',
		url: 'https://github.com/denoland/deno',
		logo: 'https://upload.wikimedia.org/wikipedia/commons/8/84/Deno.svg',
		description: 'A secure runtime for JavaScript and TypeScript with built-in tooling.'
	},
	{
		name: 'Apache Superset',
		url: 'https://github.com/apache/superset',
		logo: 'https://superset.apache.org/img/superset-logo-horiz.svg',
		description: 'Modern data exploration and visualization platform for creating interactive dashboards.'
	},
	{
		name: 'Zig',
		url: 'https://codeberg.org/ziglang/zig',
		logo: 'https://ziglang.org/zig-logo.svg',
		description: 'General-purpose systems programming language and toolchain for robust, optimal software.'
	},
	{
		name: 'Apache Pulsar',
		url: 'https://github.com/apache/pulsar',
		logo: 'https://pulsar.apache.org/img/logo.svg',
		description: 'Cloud-native distributed messaging and streaming platform.'
	},
	{
		name: 'OpenSearch',
		url: 'https://github.com/opensearch-project/OpenSearch',
		logo: 'https://opensearch.org/assets/brand/SVG/Mark/opensearch_mark_default.svg',
		description: 'Community-driven, open-source search and analytics suite derived from Elasticsearch.'
	}
];

export const EXAMPLE_PROMPTS = [
	'What changed in the most recent release?',
	'When did feature X ship?',
	'Summarize breaking changes in the last 3 releases',
	'What security fixes were included recently?',
	'Show only networking-related changes',
	'What was deprecated this year?'
];

export const DEFAULT_MODELS: Record<LLMProvider, string> = {
	bedrock: 'eu.anthropic.claude-sonnet-4-6',
	claude: 'claude-sonnet-4-20250514',
	openai: 'gpt-4o',
	gemini: 'gemini-pro',
	local: 'qwen3.5-9b'

};

export const PROVIDER_LABELS: Record<LLMProvider, string> = {
	bedrock: 'Bedrock',
	claude: 'Claude',
	openai: 'OpenAI',
	gemini: 'Gemini',
	local: 'Local'
};
