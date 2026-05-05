<script lang="ts">
	import { fade, fly } from 'svelte/transition';

	let { open = $bindable(false) }: { open: boolean } = $props();

	const providers = [
		{ label: 'GitHub', envVar: 'GITHUB_TOKEN' },
		{ label: 'GitLab', envVar: 'GITLAB_TOKEN' },
		{ label: 'Codeberg', envVar: 'CODEBERG_TOKEN' }
	];
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape' && open) open = false; }} />

{#if open}
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div class="overlay" role="presentation" onclick={() => (open = false)} transition:fade={{ duration: 200 }}>
	<!-- svelte-ignore a11y_interactive_supports_focus a11y_click_events_have_key_events -->
	<div class="panel" role="dialog" aria-label="Source Settings" onclick={(e) => e.stopPropagation()} transition:fly={{ y: 30, duration: 300 }}>
		<div class="header">
			<h3>Source API tokens</h3>
			<button class="btn-ghost close" onclick={() => (open = false)} aria-label="Close">✕</button>
		</div>
		<p class="desc">Optional tokens to increase rate limits and access private repositories.</p>

		{#each providers as p}
			<div class="provider">
				<span class="provider-label">{p.label}</span>
				<p class="hint">Configured server-side via the {p.envVar} environment variable.</p>
			</div>
		{/each}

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
		border-radius: 12px; padding: 1.5rem; width: 100%; max-width: 420px;
		display: flex; flex-direction: column; gap: 1rem;
		max-height: 90vh; overflow-y: auto;
	}
	.header { display: flex; justify-content: space-between; align-items: center; }
	.header h3 { font-size: 1rem; }
	.close { padding: 0.25rem 0.5rem; font-size: 1rem; }
	.desc { font-size: 0.8rem; color: var(--text-muted); margin: -0.5rem 0 0; }
	.hint { font-size: 0.75rem; color: var(--text-muted); margin: -0.5rem 0 0; }
	.provider { display: flex; flex-direction: column; gap: 0.25rem; }
	.provider-label { font-size: 0.8rem; color: var(--text-muted); font-weight: 500; }
</style>
