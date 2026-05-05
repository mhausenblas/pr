import { env } from '$env/dynamic/private';

export function getLLMApiKey(): string {
	return env.LLM_API_KEY || '';
}

export function getGitHubToken(): string {
	return env.GITHUB_TOKEN || '';
}

export function getGitLabToken(): string {
	return env.GITLAB_TOKEN || '';
}

export function getCodebergToken(): string {
	return env.CODEBERG_TOKEN || '';
}
