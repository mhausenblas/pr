<script lang="ts">
	import type { LLMConfig, LLMProvider } from '$lib/types';
	import { DEFAULT_MODELS } from '$lib/types';
	import { fade, fly } from 'svelte/transition';

	let { config = $bindable(), open = $bindable(false) }: { config: LLMConfig; open: boolean } = $props();

	const providers: { value: LLMProvider; label: string }[] = [
		{ value: 'bedrock', label: 'Amazon Bedrock' },
		{ value: 'claude', label: 'Claude (Anthropic)' },
		{ value: 'openai', label: 'OpenAI' },
		{ value: 'gemini', label: 'Gemini (Google)' },
		{ value: 'local', label: 'Local LLM' }
	];

	function onProviderChange(p: LLMProvider) {
		config.provider = p;
		config.model = DEFAULT_MODELS[p];
		if (p === 'local') config.baseUrl = config.baseUrl || 'http://127.0.0.1:1234/v1';
		else config.baseUrl = undefined;
		if (p === 'bedrock') config.region = config.region || 'eu-west-1';
	}
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && open) open = false; }} />

{#if open}
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div class="overlay" role="presentation" onclick={() => (open = false)} transition:fade={{ duration: 200 }}>
	<!-- svelte-ignore a11y_interactive_supports_focus a11y_click_events_have_key_events -->
	<div class="panel" role="dialog" aria-label="LLM Settings" onclick={(e) => e.stopPropagation()} transition:fly={{ y: 30, duration: 300 }}>
		<div class="header">
			<h3>LLM Settings</h3>
			<button class="btn-ghost close" onclick={() => (open = false)} aria-label="Close">✕</button>
		</div>

		<label>
			Provider
			<select bind:value={config.provider} onchange={() => onProviderChange(config.provider)}>
				{#each providers as p}
					<option value={p.value}>{p.label}</option>
				{/each}
			</select>
		</label>

		{#if config.provider !== 'local' && config.provider !== 'bedrock'}
			<p class="hint">API key is configured server-side via the LLM_API_KEY environment variable.</p>
		{/if}

		<label>
			Model
			<input type="text" bind:value={config.model} />
		</label>

		{#if config.provider === 'bedrock'}
			<label>
				AWS Region
				<input type="text" bind:value={config.region} placeholder="eu-west-1" />
			</label>
			<p class="hint">Uses ambient AWS credentials (env vars, ~/.aws/credentials, IAM role).</p>
		{/if}

		{#if config.provider === 'local'}
			<label>
				Base URL
				<input type="url" bind:value={config.baseUrl} placeholder="http://127.0.0.1:1234/v1" />
			</label>
		{/if}

		<button class="btn-primary" style="width:100%;margin-top:0.5rem" onclick={() => (open = false)}>Done</button>
	</div>
</div>
{/if}

<style>
	.overlay {
		position: fixed; inset: 0; background: rgba(0,0,0,0.6);
		display: flex; align-items: center; justify-content: center; z-index: 100;
	}
	.panel {
		background: var(--bg-secondary); border: 1px solid var(--border);
		border-radius: 12px; padding: 1.5rem; width: 100%; max-width: 400px;
		display: flex; flex-direction: column; gap: 1rem;
	}
	.header { display: flex; justify-content: space-between; align-items: center; }
	.header h3 { font-size: 1rem; }
	.close { padding: 0.25rem 0.5rem; font-size: 1rem; }
	label { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.8rem; color: var(--text-muted); }
	select {
		font-family: var(--font); background: var(--bg-tertiary); color: var(--text);
		border: 1px solid var(--border); border-radius: var(--radius);
		padding: 0.625rem 0.875rem; font-size: 0.875rem;
	}
	select:focus { outline: none; border-color: var(--accent); }
	.hint { font-size: 0.75rem; color: var(--text-muted); margin: -0.5rem 0 0; }
</style>
