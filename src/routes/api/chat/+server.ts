import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import type { LLMConfig, ChatMessage } from '$lib/types';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { getLLMApiKey } from '$lib/server/secrets';
import { ChatRequestSchema } from '$lib/schemas';

interface ChatRequest {
	config: LLMConfig;
	messages: ChatMessage[];
	changelog: string;
	repo: string;
}

const SYSTEM_PROMPT = (repo: string) =>
	`You are a knowledgeable assistant that helps users explore the changelog of the ${repo} project. The repository is at https://github.com/${repo}.

When answering:
- Write in natural language prose, not raw bullet lists of commits.
- Group related changes by component, feature area, or theme (e.g. "Networking", "CLI", "Security", "Performance").
- Highlight the most impactful changes first, then cover smaller ones.
- Reference specific version numbers and dates.
- When mentioning a specific change, include a 🔗 link to the relevant PR, issue, or commit on GitHub. Use markdown links like [🔗#1234](https://github.com/${repo}/pull/1234) for PRs, [🔗abc123](https://github.com/${repo}/commit/abc123) for commits, and [🔗#1234](https://github.com/${repo}/issues/1234) for issues. Preserve any PR/issue/commit references from the changelog.
- When the user asks to filter (by component, date range, type of change, etc.), narrow your answer accordingly.
- If the changelog doesn't contain the requested information, say so clearly.

The user may ask you to slice the data in various ways — by time period, by component, by change type (breaking, deprecation, bugfix, feature), or by keyword. Always comply and adapt your grouping to match their request.`;

async function callBedrock(config: LLMConfig, system: string, messages: ChatMessage[]): Promise<string> {
	const client = new BedrockRuntimeClient({ region: config.region || 'eu-west-1' });
	const res = await client.send(new ConverseCommand({
		modelId: config.model,
		system: [{ text: system }],
		messages: messages.map(m => ({
			role: m.role,
			content: [{ text: m.content }]
		}))
	}));
	const block = res.output?.message?.content?.[0];
	if (!block || !('text' in block)) throw new Error('No text in Bedrock response');
	return block.text!;
}

async function callClaude(config: LLMConfig, system: string, messages: ChatMessage[]): Promise<string> {
	const apiKey = getLLMApiKey();
	const res = await fetch('https://api.anthropic.com/v1/messages', {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'x-api-key': apiKey,
			'anthropic-version': '2023-06-01'
		},
		body: JSON.stringify({
			model: config.model,
			max_tokens: 2048,
			system,
			messages: messages.map(m => ({ role: m.role, content: m.content }))
		})
	});
	if (!res.ok) throw new Error(`Claude API error: ${res.status} ${await res.text()}`);
	const data = await res.json();
	return data.content[0].text;
}

function isAllowedUrl(url: string): boolean {
	const parsed = new URL(url);
	const blocked = ['localhost', '127.0.0.1', '169.254.169.254', '0.0.0.0', '[::1]'];
	return (
		!blocked.includes(parsed.hostname) &&
		!/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(parsed.hostname)
	);
}

async function callOpenAI(config: LLMConfig, system: string, messages: ChatMessage[], { skipSsrfCheck = false } = {}): Promise<string> {
	const baseUrl = config.baseUrl || 'https://api.openai.com/v1';
	if (!skipSsrfCheck && !isAllowedUrl(baseUrl)) {
		throw new Error('Blocked: baseUrl points to a private/internal address');
	}
	const apiKey = getLLMApiKey();
	const res = await fetch(`${baseUrl}/chat/completions`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {})
		},
		body: JSON.stringify({
			model: config.model,
			messages: [{ role: 'system', content: system }, ...messages.map(m => ({ role: m.role, content: m.content }))]
		})
	});
	if (!res.ok) throw new Error(`OpenAI API error: ${res.status} ${await res.text()}`);
	const data = await res.json();
	return data.choices[0].message.content;
}

async function callGemini(config: LLMConfig, system: string, messages: ChatMessage[]): Promise<string> {
	const apiKey = getLLMApiKey();
	const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
		body: JSON.stringify({
			systemInstruction: { parts: [{ text: system }] },
			contents: messages.map(m => ({
				role: m.role === 'assistant' ? 'model' : 'user',
				parts: [{ text: m.content }]
			}))
		})
	});
	if (!res.ok) throw new Error(`Gemini API error: ${res.status} ${await res.text()}`);
	const data = await res.json();
	return data.candidates[0].content.parts[0].text;
}

export const POST: RequestHandler = async ({ request }) => {
	const parsed = ChatRequestSchema.safeParse(await request.json());
	if (!parsed.success) throw error(400, parsed.error.issues[0].message);
	const { config, messages, changelog, repo } = parsed.data;

	const system = `${SYSTEM_PROMPT(repo)}\n\n<changelog>\n${changelog}\n</changelog>`;

	// Inject changelog context into the first user message if it's the only one
	const chatMessages = messages;

	try {
		let reply: string;
		switch (config.provider) {
			case 'bedrock':
				reply = await callBedrock(config, system, chatMessages);
				break;
			case 'claude':
				reply = await callClaude(config, system, chatMessages);
				break;
			case 'openai':
				reply = await callOpenAI(config, system, chatMessages);
				break;
			case 'gemini':
				reply = await callGemini(config, system, chatMessages);
				break;
			case 'local':
				// Local LLMs use OpenAI-compatible API (Ollama, LM Studio, etc.)
				reply = await callOpenAI({ ...config, baseUrl: config.baseUrl || 'http://127.0.0.1:1234/v1' }, system, chatMessages, { skipSsrfCheck: true });
				break;
			default:
				throw error(400, `Unknown provider: ${config.provider}`);
		}
		return json({ reply });
	} catch (e) {
		const msg = e instanceof Error ? e.message : 'LLM request failed';
		throw error(502, msg);
	}
};
