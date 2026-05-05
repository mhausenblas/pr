<script lang="ts">
	import { EXAMPLE_REPOS } from '$lib/types';
	import type { LLMConfig } from '$lib/types';
	import { PROVIDER_LABELS } from '$lib/types';
	import { loadConfig, loadConfigAsync, saveConfig } from '$lib/config';
	import { parseRepoUrl } from '$lib/utils';
	import Settings from '$lib/components/Settings.svelte';

	import { goto } from '$app/navigation';

	let repoUrl = $state('');
	let error = $state('');
	let settingsOpen = $state(false);
	let config: LLMConfig = $state(loadConfig());
	let ready = $state(false);

	$effect(() => {
		loadConfigAsync().then((c) => {
			config = c;
			ready = true;
		});
	});

	$effect(() => { if (ready) { const c = $state.snapshot(config); saveConfig(c); } });

	function handleSubmit() {
		error = '';
		const info = parseRepoUrl(repoUrl.trim());
		if (!info) { error = 'Please enter a valid GitHub or GitLab repository URL'; return; }
		goto(`/chat?url=${encodeURIComponent(repoUrl.trim())}`);
	}

	function useExample(url: string) {
		repoUrl = url;
		handleSubmit();
	}
</script>

<main class="landing">
	<div class="hero">
		<h1><b>π</b>άντα <b>ῥ</b>εῖ</h1>
		<p class="subtitle">Panta Rhei: Challenge the change log!</p>
	</div>

	<form class="url-form" onsubmit={(e) => { e.preventDefault(); handleSubmit(); }}>
		<label class="url-label" for="repo-url">URL of the repo to explore</label>
		<div class="input-row">
			<input
				id="repo-url"
				type="url"
				bind:value={repoUrl}
				placeholder="https://github.com/owner/repo"
				aria-label="Repository URL"
			/>
			<button type="submit" class="btn-primary" disabled={!repoUrl.trim()}>Explore</button>
		</div>
		{#if error}<p class="error">{error}</p>{/if}
	</form>

	<section class="examples">
		<h2>Try one of these repositories or add your own. We currently support GitHub, GitLab, and Codeberg.</h2>
		<div class="cards">
			{#each EXAMPLE_REPOS as repo}
				<button class="card" onclick={() => useExample(repo.url)}>
					<div class="card-logo-area">
						<img src={repo.logo} alt="{repo.name} logo" class="card-logo" />
					</div>
					<div class="card-body">
						<h3>{repo.name}</h3>
						<p>{repo.description}</p>
					</div>
				</button>
			{/each}
		</div>
	</section>

	<section class="settings-section">
		<button class="btn-settings" onclick={() => (settingsOpen = true)}>LLM Settings ({PROVIDER_LABELS[config.provider]})</button>
	</section>
</main>

<Settings bind:config bind:open={settingsOpen} />

<style>
	.landing { max-width: 900px; margin: 0 auto; padding: 4rem 1.5rem; position: relative; z-index: 1; }
	.hero { text-align: center; margin-bottom: 2.5rem; }
	.hero h1 { font-size: 3.5rem; font-weight: 300; color: var(--text-muted); }
	.subtitle { font-variant: small-caps; letter-spacing: 0.12em; color: var(--text-muted); font-size: 1.75rem; margin-top: 0.25rem; }
	.url-form { margin-bottom: 2.5rem; max-width: 640px; margin-left: auto; margin-right: auto; }
	.url-label { display: block; color: var(--text-muted); font-size: 0.85rem; margin-bottom: 0.5rem; }
	.input-row { display: flex; gap: 0.5rem; }
	.input-row input { flex: 1; }
	.error { color: var(--error); font-size: 0.8rem; margin-top: 0.5rem; }
	.examples { margin-bottom: 2rem; }
	.examples h2 { font-size: 1rem; letter-spacing: 0; color: #ffffff; margin-bottom: 1rem; text-align: center; text-transform: none; font-weight: 400; }
	.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 1rem; }
	.card {
		display: flex; flex-direction: column; align-items: center;
		background: var(--bg-secondary); border: 2px solid var(--border);
		border-radius: 12px; padding: 0; text-align: center; overflow: hidden;
		cursor: pointer; transition: border-color 0.2s, transform 0.15s;
		font-family: var(--font);
	}
	.card:hover { border-color: var(--accent); transform: translateY(-2px); }
	.card-logo-area {
		width: 100%; padding: 1.25rem; display: flex; justify-content: center;
		background: #c0c0c0; border-bottom: 1px solid var(--border);
	}
	.card-logo {
		width: 70px; height: 70px; object-fit: contain; border-radius: 8px;
	}
	.card-body { padding: 1rem; }
	.card-body h3 { font-size: 0.95rem; font-weight: 600; color: var(--text); margin-bottom: 0.35rem; }
	.card-body p { font-size: 0.78rem; color: var(--text-muted); line-height: 1.4; }
	.settings-section { text-align: center; margin-top: 2rem; display: flex; justify-content: center; gap: 0.75rem; }
	.btn-settings {
		font-family: var(--font); font-size: 0.85rem; color: var(--text-muted);
		background: var(--bg-secondary); border: 1px solid var(--border);
		border-radius: var(--radius); padding: 0.5rem 1.25rem; cursor: pointer;
		transition: border-color 0.2s;
	}
	.btn-settings:hover { border-color: var(--accent); }
</style>
