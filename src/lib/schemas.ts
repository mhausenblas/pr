import { z } from 'zod';

export const ChatRequestSchema = z.object({
	config: z.object({
		provider: z.enum(['bedrock', 'claude', 'openai', 'gemini', 'local']),
		model: z.string().min(1).max(200),
		baseUrl: z.string().url().max(500).optional(),
		region: z.string().max(50).optional()
	}),
	messages: z.array(
		z.object({
			role: z.enum(['user', 'assistant']),
			content: z.string().min(1).max(100_000)
		})
	).min(1).max(100),
	changelog: z.string().max(500_000),
	repo: z.string().min(1).max(500)
});

export const ChangelogRequestSchema = z.object({
	url: z.string().url().min(1).max(1000)
});

export const EnrichRequestSchema = z.object({
	changelog: z.string().min(1).max(500_000),
	owner: z.string().min(1).max(200),
	repo: z.string().min(1).max(200),
	platform: z.string().max(50).optional()
});
