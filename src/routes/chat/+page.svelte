<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { marked, Renderer } from 'marked';
	import DOMPurify from 'dompurify';
	import { fade, fly } from 'svelte/transition';

	const renderer = new Renderer();
	renderer.link = ({ href, text }) =>
		`<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
	marked.use({ renderer });
	import Settings from '$lib/components/Settings.svelte';
	import Treemap from '$lib/components/Treemap.svelte';
	import Timeline from '$lib/components/Timeline.svelte';
	import { EXAMPLE_PROMPTS } from '$lib/types';
	import type { LLMConfig, ChatMessage } from '$lib/types';
	import { PROVIDER_LABELS } from '$lib/types';
	import { loadConfig, loadConfigAsync, saveConfig } from '$lib/config';
	import { extractVersions, slugify, autoLinkRefs } from '$lib/utils';

	let repoUrl = $derived(page.url.searchParams.get('url') || '');
	let changelog = $state('');
	let repoName = $state('');
	let loading = $state(true);
	let loadError = $state('');
	let messages: ChatMessage[] = $state([]);
	let input = $state('');
	let sending = $state(false);
	let settingsOpen = $state(false);
	let renderMarkdown = $state(true);
	let aboutOpen = $state(false);
	let chatContainer: HTMLElement | undefined = $state(undefined);

	let config: LLMConfig = $state(loadConfig());
	let ready = $state(false);

	$effect(() => {
		loadConfigAsync().then((c) => {
			config = c;
			ready = true;
		});
	});

	$effect(() => { if (ready) { const c = $state.snapshot(config); saveConfig(c); } });

	interface TocEntry { id: string; text: string; level: number; }

	let diffFrom = $state('');
	let diffTo = $state('');
	let showDiffPicker = $state(false);

	let versions = $derived(changelog ? extractVersions(changelog) : []);

	function submitDiff() {
		if (!diffFrom || !diffTo) return;
		const prompt = `Compare versions ${diffFrom} and ${diffTo}. Summarize all changes between these two versions, grouped by component or feature area. Highlight breaking changes, new features, deprecations, and important bug fixes. Include links to relevant PRs.`;
		send(prompt);
		showDiffPicker = false;
	}

	function extractToc(md: string): TocEntry[] {
		const entries: TocEntry[] = [];
		const re = /^(#{1,3})\s+(.+)$/gm;
		let m;
		while ((m = re.exec(md)) !== null) {
			entries.push({ id: slugify(m[2]), text: m[2], level: m[1].length });
		}
		return entries;
	}

	function renderMdWithSections(text: string): string {
		const html = marked.parse(autoLinkRefs(text, repoName), { async: false }) as string;
		let hasSection = false;
		const result = html.replace(
			/<h([123])([^>]*)>(.*?)<\/h[123]>/g,
			(_match, level, _attrs, content) => {
				const id = slugify(content.replace(/<[^>]*>/g, ''));
				const close = hasSection ? '</div></details>' : '';
				hasSection = true;
				return `${close}<details open class="section level-${level}"><summary id="${id}">${content}</summary><div class="section-body">`;
			}
		);
		return hasSection ? result + '</div></details>' : result;
	}

	function renderMd(text: string): string {
		return marked.parse(text, { async: false }) as string;
	}

	// Get TOC from the last assistant message
	let lastAssistantMsg = $derived(
		[...messages].reverse().find(m => m.role === 'assistant')
	);
	let toc = $derived(lastAssistantMsg ? extractToc(lastAssistantMsg.content) : []);

	function scrollToSection(id: string) {
		const el = document.getElementById(id);
		if (el) {
			// Open all ancestor <details> elements
			let node: HTMLElement | null = el;
			while (node) {
				if (node.tagName === 'DETAILS') (node as HTMLDetailsElement).open = true;
				node = node.parentElement;
			}
			// Scroll to the element without focusing the summary (which would toggle it)
			requestAnimationFrame(() => {
				el.scrollIntoView({ behavior: 'smooth', block: 'start' });
			});
		}
	}

	async function loadChangelog() {
		if (!repoUrl) { goto('/'); return; }
		loading = true;
		loadError = '';
		try {
			const res = await fetch('/api/changelog', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ url: repoUrl })
			});
			if (!res.ok) {
				const err = await res.json().catch(() => ({ message: res.statusText }));
				throw new Error(err.message || 'Failed to fetch changelog');
			}
			const data = await res.json();
			changelog = data.content;
			repoName = data.repo;

			// Enrich with PR/issue details in the background
			const [owner, repo] = data.repo.split('/');
			fetch('/api/enrich', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ changelog: data.content, owner, repo, platform: data.platform })
			}).then(r => r.ok ? r.json() : null).then(d => {
				if (d?.enriched) changelog = changelog + d.enriched;
			}).catch(() => {});
		} catch (e) {
			loadError = e instanceof Error ? e.message : 'Failed to load changelog';
		} finally {
			loading = false;
		}
	}

	$effect(() => { if (repoUrl) loadChangelog(); });

	function scrollToBottom() {
		requestAnimationFrame(() => {
			if (chatContainer) chatContainer.scrollTop = chatContainer.scrollHeight;
		});
	}

	function scrollToLastUserMsg() {
		requestAnimationFrame(() => {
			if (!chatContainer) return;
			const msgs = chatContainer.querySelectorAll('.msg.user');
			const last = msgs[msgs.length - 1] as HTMLElement | undefined;
			if (last) last.scrollIntoView({ behavior: 'smooth', block: 'start' });
		});
	}

	async function send(text?: string) {
		const msg = (text || input).trim();
		if (!msg || sending) return;
		input = '';
		messages = [...messages, { role: 'user', content: msg }];
		scrollToBottom();
		sending = true;
		try {
			const res = await fetch('/api/chat', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					config: { provider: config.provider, model: config.model, baseUrl: config.baseUrl, region: config.region },
					messages, changelog, repo: repoName
				})
			});
			if (!res.ok) {
				const err = await res.json().catch(() => ({ message: res.statusText }));
				throw new Error(err.message || 'Chat request failed');
			}
			const data = await res.json();
			messages = [...messages, { role: 'assistant', content: data.reply }];
		} catch (e) {
			messages = [...messages, { role: 'assistant', content: `⚠️ Error: ${e instanceof Error ? e.message : 'Request failed'}` }];
		} finally {
			sending = false;
			scrollToLastUserMsg();
		}
	}
</script>

<svelte:window onkeydown={(e) => { if (e.key === 'Escape') aboutOpen = false; }} />

<div class="chat-page">
	<div class="title-bar">
		<button class="title-link" onclick={() => goto('/')}>πάντα ῥεῖ</button>
		<span class="subtitle">Panta Rhei: Challenge the change log!</span>
	</div>
	<header>
		<button class="btn-source" onclick={() => goto('/')}>Source of truth: <span class="mono">{repoName || '...'}</span></button>
		<div class="header-right">
			{#if versions.length >= 2}
				<button class="btn-provider" onclick={() => (showDiffPicker = !showDiffPicker)}>⇄ Diff</button>
			{/if}
			<button class="btn-provider" onclick={() => (settingsOpen = true)}>{PROVIDER_LABELS[config.provider]}</button>
			<button class="btn-about" onclick={() => (aboutOpen = !aboutOpen)} aria-label="About">?</button>
		</div>
	</header>

	{#if showDiffPicker && versions.length >= 2}
		<div class="diff-bar">
			<span class="diff-label">Compare</span>
			<select bind:value={diffFrom}>
				<option value="">From version</option>
				{#each versions as v}<option value={v}>{v}</option>{/each}
			</select>
			<span class="diff-arrow">→</span>
			<select bind:value={diffTo}>
				<option value="">To version</option>
				{#each versions as v}<option value={v}>{v}</option>{/each}
			</select>
			<button class="btn-primary" disabled={!diffFrom || !diffTo || diffFrom === diffTo || sending} onclick={submitDiff}>Compare</button>
		</div>
	{/if}

	{#if !loading && changelog}
		<Timeline {changelog} onselect={(v) => send(`What changed in version ${v}?`)} />
		<Treemap {changelog} onselect={(v) => send(`Summarize the key changes in version ${v}`)} />
	{/if}

	{#if loading}
		<div class="status">Loading changelog...</div>
	{:else if loadError}
		<div class="status error">{loadError}</div>
	{:else}
		<div class="content-area">
			{#if toc.length > 0}
				<nav class="toc" aria-label="Table of contents">
					<h4>Contents</h4>
					<ul>
						{#each toc as entry}
							<li class="toc-{entry.level}">
								<button onclick={() => scrollToSection(entry.id)}>{entry.text}</button>
							</li>
						{/each}
					</ul>
				</nav>
			{/if}

			<div class="main-col">
				<div class="messages" bind:this={chatContainer}>
					{#if messages.length === 0}
						<div class="empty">
							<p>Ask anything about the <code>{repoName}</code> changelog</p>
							<div class="suggestions">
								{#each EXAMPLE_PROMPTS as prompt}
									<button class="btn-ghost suggestion" onclick={() => send(prompt)}>{prompt}</button>
								{/each}
							</div>
						</div>
					{/if}
					{#each messages as msg}
						<div class="msg {msg.role}">
							{#if msg.role === 'assistant'}
								<div class="bubble-wrap">
									<div class="tabs">
										<button class="tab" class:active={renderMarkdown} onclick={() => (renderMarkdown = true)}>Rendered</button>
										<button class="tab" class:active={!renderMarkdown} onclick={() => (renderMarkdown = false)}>Raw</button>
									</div>
									{#if renderMarkdown}
										<div class="bubble rendered">{@html DOMPurify.sanitize(renderMdWithSections(msg.content))}</div>
									{:else}
										<div class="bubble">{msg.content}</div>
									{/if}
								</div>
							{:else}
								<div class="bubble">{msg.content}</div>
							{/if}
						</div>
					{/each}
					{#if sending}
																								<div class="msg assistant"><div class="bubble spinner-wrap"><div class="spinner"></div></div></div>
					{/if}
				</div>

				<form class="input-bar" onsubmit={(e) => { e.preventDefault(); send(); }}>
					<input bind:value={input} placeholder="Ask about the changelog..." disabled={sending} />
					<button type="submit" class="btn-primary" disabled={!input.trim() || sending}>Ask</button>
				</form>
			</div>
		</div>
	{/if}
</div>

{#if aboutOpen}
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div class="about-overlay" role="presentation" onclick={() => (aboutOpen = false)} transition:fade={{ duration: 200 }}>
	<!-- svelte-ignore a11y_interactive_supports_focus a11y_click_events_have_key_events -->
	<div class="about-modal" role="dialog" aria-label="About Panta Rhei" onclick={(e) => e.stopPropagation()} transition:fly={{ y: 30, duration: 300 }}>
		<div class="about-header">
			<h3>About πάντα ῥεῖ</h3>
			<button class="btn-ghost about-close" onclick={() => (aboutOpen = false)} aria-label="Close">✕</button>
		</div>
		<p>Panta Rhei (PR) is an AI-powered interactive changelog explorer. Point it at any GitHub or GitLab repository, and it discovers the project's changelog automatically. You can then query it in natural language, for example, ask about recent releases, breaking changes, specific features, or filter by component and time period. PR supports multiple LLM providers including Amazon Bedrock, Claude, OpenAI, Gemini, and local models.</p>
		<h4 class="kudos-title">🎉 Kudos</h4>
		<p class="kudos-name">Pierre Tessier</p>
		<p class="kudos-name">Juraci Paixão Kröhling</p>
	</div>
</div>
{/if}

<Settings bind:config bind:open={settingsOpen} />

<style>
	.chat-page { display: flex; flex-direction: column; height: 100vh; max-width: 1100px; margin: 0 auto; position: relative; z-index: 1; }
	.title-bar {
		text-align: center; padding: 0.6rem 1rem; font-size: 1.8rem;
		font-weight: 300; letter-spacing: 0.08em; color: var(--text-muted);
		border-bottom: 1px solid var(--border);
		display: flex; flex-direction: column; align-items: center; gap: 0.15rem;
	}
	.title-link {
		background: none; border: none; color: inherit; font: inherit;
		font-size: 1.8rem; font-weight: 300; letter-spacing: 0.08em;
		cursor: pointer; padding: 0;
	}
	.title-link:hover { color: var(--text); }
	.subtitle {
		font-size: 0.7rem; font-variant: small-caps; letter-spacing: 0.12em;
		color: var(--text-muted); font-weight: 400;
	}
	.header-right { display: flex; align-items: stretch; gap: 0.5rem; }
	.btn-about {
		width: auto; height: auto; padding: 0 0.75rem; font-size: 0.8rem; font-weight: 600;
		border-radius: var(--radius); background: var(--bg-tertiary); color: var(--text-muted);
		border: 1px solid var(--accent); display: inline-flex;
		align-items: center; justify-content: center;
	}
	.btn-about:hover { color: var(--text); border-color: var(--accent); }
	.about-overlay {
		position: fixed; inset: 0; background: rgba(0,0,0,0.6);
		display: flex; align-items: center; justify-content: center; z-index: 100;
	}
	.about-modal {
		background: var(--bg-secondary); border: 1px solid var(--border);
		border-radius: 12px; padding: 2rem 2.5rem; max-width: 320px; width: 90%; min-height: 480px;
		display: flex; flex-direction: column; gap: 1rem;
	}
	.about-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; }
	.about-header h3 { font-size: 1rem; font-weight: 600; }
	.about-close { padding: 0.25rem 0.5rem; font-size: 1rem; }
	.about-modal p { font-size: 0.85rem; color: var(--text-muted); line-height: 1.6; }
	.kudos-title {
		font-size: 0.85rem; color: var(--accent); margin-top: 1rem; margin-bottom: 0.4rem; font-weight: 600;
		background: rgba(108,99,255,0.1); padding: 0.4rem 0.6rem; border-radius: 6px; display: block; text-align: center;
	}
	.kudos-name { font-size: 0.85rem; color: var(--text); font-weight: 500; }
	header {
		display: flex; align-items: center; justify-content: space-between;
		padding: 0.75rem 1rem; border-bottom: 1px solid var(--border); gap: 0.5rem;
	}
	.btn-source {
		background: var(--accent); color: white; font-weight: 600;
		font-size: 0.9rem; padding: 0.5rem 1rem; border-radius: var(--radius);
		white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 60%;
		opacity: 0.6;
	}
	.btn-source:hover { background: var(--accent-hover); }
	.btn-source .mono { font-family: var(--font-mono); font-size: 0.85rem; }
	.btn-provider {
		background: var(--bg-tertiary); color: var(--text); font-weight: 500;
		border: 1px solid var(--accent); font-size: 0.8rem; padding: 0.4rem 0.75rem;
	}
	.btn-provider:hover { background: var(--accent); color: white; }

	.content-area { display: flex; flex: 1; overflow: hidden; background: var(--bg); border-radius: 0 0 8px 8px; }

	.diff-bar {
		display: flex; align-items: center; gap: 0.5rem;
		padding: 0.5rem 1rem; border-bottom: 1px solid var(--border); background: var(--bg-secondary);
	}
	.diff-label { font-size: 0.8rem; color: var(--text-muted); font-weight: 500; }
	.diff-arrow { color: var(--text-muted); font-size: 0.9rem; }
	.diff-bar select {
		font-family: var(--font); background: var(--bg-tertiary); color: var(--text);
		border: 1px solid var(--border); border-radius: var(--radius);
		padding: 0.35rem 0.5rem; font-size: 0.8rem; min-width: 120px;
	}
	.diff-bar select:focus { outline: none; border-color: var(--accent); }
	.diff-bar .btn-primary { padding: 0.35rem 0.75rem; font-size: 0.8rem; }

	/* TOC sidebar */
	.toc {
		width: 220px; min-width: 220px; padding: 1rem 0.75rem;
		border-right: 1px solid var(--border); overflow-y: auto;
	}
	.toc h4 { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); margin-bottom: 0.5rem; }
	.toc ul { list-style: none; padding: 0; margin: 0; }
	.toc li button {
		background: none; border: none; color: var(--text-muted); font-size: 0.78rem;
		padding: 0.25rem 0; text-align: left; width: 100%; cursor: pointer;
		line-height: 1.3; display: block;
		overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
	}
	.toc li button:hover { color: var(--accent); }
	.toc .toc-2 { padding-left: 0.5rem; }
	.toc .toc-3 { padding-left: 1rem; }

	/* Main column */
	.main-col { flex: 1; display: flex; flex-direction: column; overflow: hidden; }

	.status { padding: 3rem; text-align: center; color: var(--text-muted); }
	.status.error { color: var(--error); }
	.messages { flex: 1; overflow-y: auto; padding: 1rem; display: flex; flex-direction: column; gap: 0.75rem; }
	.empty { display: flex; flex-direction: column; align-items: center; justify-content: center; flex: 1; gap: 1.5rem; color: var(--text-muted); }
	.empty p { font-size: 1.3rem; color: white; font-weight: 600; text-align: center; }
	.empty p code { font-family: var(--font-mono); font-size: 1.1rem; background: var(--bg-tertiary); padding: 0.1rem 0.4rem; border-radius: 4px; }
	.suggestions { display: flex; flex-wrap: wrap; gap: 0.5rem; justify-content: center; max-width: 500px; }
	.suggestion { font-size: 0.8rem; }
	.msg { display: flex; }
	.msg.user { justify-content: flex-end; }
	.msg.assistant { justify-content: flex-start; }
	.bubble {
		max-width: 100%; padding: 0.75rem 1rem; border-radius: 12px;
		font-size: 0.875rem; line-height: 1.6; white-space: pre-wrap;
	}
	.msg.user .bubble { background: #33305a; color: white; border-bottom-right-radius: 4px; max-width: 80%; }
	.msg.assistant .bubble { background: var(--bg-secondary); border: 1px solid var(--border); border-bottom-left-radius: 4px; }

	.bubble-wrap { max-width: 100%; }
	.tabs { display: flex; gap: 0; margin-bottom: -1px; }
	.tab {
		font-size: 0.7rem; padding: 0.3rem 0.75rem;
		background: transparent; color: var(--text-muted);
		border: 1px solid var(--border); border-bottom: none;
		border-radius: 6px 6px 0 0; cursor: pointer;
	}
	.tab.active { background: var(--bg-secondary); color: var(--text); }
	.bubble-wrap .bubble { border-top-left-radius: 0; }

	/* Collapsible sections */
	.rendered { white-space: normal; }
	.rendered :global(details) { margin: 0.25rem 0; }
	.rendered :global(summary) {
		cursor: pointer; font-weight: 600; font-size: 1rem;
		padding: 0.5rem 0; list-style: none; display: flex; align-items: center; gap: 0.4rem;
		color: white; border-bottom: 1px solid var(--border); margin-bottom: 0.4rem;
	}
	.rendered :global(summary::before) { content: '▶'; font-size: 0.9rem; transition: transform 0.15s; color: var(--accent); display: inline-flex; align-items: center; justify-content: center; width: 1.4rem; height: 1.4rem; background: var(--bg-tertiary); border-radius: 4px; flex-shrink: 0; }
	.rendered :global(details[open] > summary::before) { transform: rotate(90deg); }
	.rendered :global(summary::-webkit-details-marker) { display: none; }
	.rendered :global(.section-body) { padding-left: 0.75rem; }
	.rendered :global(.level-1 > summary) { font-size: 1.15rem; color: var(--accent); }
	.rendered :global(.level-3 > summary) { font-size: 0.9rem; color: var(--text); border-bottom: none; }
	.rendered :global(p) { margin: 0.4rem 0; }
	.rendered :global(ul),
	.rendered :global(ol) { padding-left: 1.25rem; margin: 0.4rem 0; }
	.rendered :global(li) { margin: 0.2rem 0; }
	.rendered :global(code) {
		background: var(--bg-tertiary); padding: 0.1rem 0.35rem;
		border-radius: 4px; font-family: var(--font-mono); font-size: 0.8rem;
	}
	.rendered :global(pre) {
		background: var(--bg-tertiary); padding: 0.75rem;
		border-radius: 6px; overflow-x: auto; margin: 0.5rem 0;
	}
	.rendered :global(pre code) { background: none; padding: 0; }
	.rendered :global(strong) { font-weight: 600; }
	.rendered :global(a) { color: var(--accent); text-decoration: none; }
	.rendered :global(a:hover) { text-decoration: underline; }
	.rendered :global(hr) { border: none; border-top: 1px solid var(--border); margin: 0.75rem 0; }
	.spinner-wrap { display: flex; align-items: center; justify-content: center; padding: 1rem 2rem; background: none !important; border: none !important; }
	.spinner {
		width: 28px; height: 28px; border: 3px solid var(--border);
		border-top-color: var(--accent); border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}
	@keyframes spin { to { transform: rotate(360deg); } }
	.input-bar { display: flex; gap: 0.5rem; padding: 0.75rem 1rem; border-top: 1px solid var(--border); }
	.input-bar input { flex: 1; }

	@media (max-width: 700px) {
		.toc { display: none; }
	}
</style>
