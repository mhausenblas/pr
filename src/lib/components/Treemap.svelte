<script lang="ts">
	import * as d3 from 'd3';

	type Dimension = 'changes' | 'features' | 'fixes' | 'breaking' | 'references';
	interface ReleaseStats { version: string; changes: number; features: number; fixes: number; breaking: number; references: number; }

	let { changelog, onselect }: { changelog: string; onselect: (version: string) => void } = $props();
	let dimension: Dimension = $state('changes');
	let container: HTMLDivElement | undefined = $state(undefined);

	const LABELS: Record<Dimension, string> = {
		changes: 'Total changes',
		features: 'New features',
		fixes: 'Bug fixes',
		breaking: 'Breaking changes',
		references: 'PR/Issue references',
	};

	function parseStats(text: string): ReleaseStats[] {
		const vPat = '(?:[vV](?:ersion\\s+)?)?';
		const vCap = '(\\d+\\.\\d+(?:\\.\\d+)?(?:-[a-zA-Z0-9.]+)?)';

		let blocks: string[];
		let headingRe: RegExp;

		// Try h1, then h2, then h3 version headings
		const tryLevel = (lvl: string) => {
			const re = new RegExp(`(?=^${lvl}\\s+)`, 'gm');
			const filter = new RegExp(`^${lvl}\\s+${vPat}\\d+\\.\\d+`);
			return text.split(re).filter(b => filter.test(b));
		};
		blocks = tryLevel('#');
		if (blocks.length) { headingRe = new RegExp(`^#\\s+${vPat}${vCap}`); }
		else { blocks = tryLevel('##');
			if (blocks.length) { headingRe = new RegExp(`^##\\s+${vPat}${vCap}`); }
			else { blocks = tryLevel('###');
				if (blocks.length) { headingRe = new RegExp(`^###\\s+${vPat}${vCap}`); }
				else {
					// Fallback: split on --- separators (GitHub releases API with body headings)
					blocks = text.split(/^---$/m).map(s => s.trim()).filter(Boolean);
					headingRe = new RegExp(`^#{1,3}\\s+${vPat}${vCap}`, 'm');
				}
			}
		}
		const seen = new Set<string>();
		return blocks.reduce<ReleaseStats[]>((acc, block) => {
			const vm = block.match(headingRe);
			if (!vm) return acc;
			// Strip download/binary/image table noise (Kubernetes-style changelogs)
			const changesIdx = block.search(/^##+ Changes by Kind/m);
			const relevant = changesIdx >= 0 ? block.slice(changesIdx) : block;
			const lines = relevant.split('\n').filter(l => !/\b(sha512|tar\.gz|registry\.|filename)\b/i.test(l));
			const bullets = lines.filter(l => /^\s*[-*]\s/.test(l)).length;
			// Skip truly empty blocks (heading-only) so a later block with the same version wins
			const hasContent = relevant.split('\n').some(l => l.trim() && !headingRe.test(l));
			if (!bullets && !hasContent && !seen.has(vm[1])) return acc;
			if (seen.has(vm[1])) return acc;
			seen.add(vm[1]);
			const featureLines = lines.filter(l => /added|feature|new/i.test(l) && /^\s*[-*]\s/.test(l)).length;
			const fixLines = lines.filter(l => /fix|bug|patch|resolve/i.test(l) && /^\s*[-*]\s/.test(l)).length;
			const breakingLines = lines.filter(l => /break|deprecat|remov/i.test(l) && /^\s*[-*]\s/.test(l)).length;
			const refs = (block.match(/#\d{2,}/g) || []).length;
			acc.push({ version: vm[1], changes: bullets || 1, features: featureLines, fixes: fixLines, breaking: breakingLines, references: refs });
			return acc;
		}, []);
	}

	let svg: d3.Selection<SVGSVGElement, unknown, null, undefined> | null = null;
	let prevChangelog = '';

	const DUR = 800;

	function draw() {
		if (!container) return;
		const stats = parseStats(changelog);
		if (!stats.length) return;

		const width = container.clientWidth;
		const height = 280;
		const isNew = !svg || prevChangelog !== changelog;
		prevChangelog = changelog;

		const filtered = stats.filter(s => s[dimension] > 0);
		const root = d3.hierarchy<any>({ children: filtered })
			.sum((d: any) => d[dimension] || 0);

		if (!root.leaves().length) {
			if (svg) { svg.remove(); svg = null; }
			container.innerHTML = '<p style="color:var(--text-muted);text-align:center;padding:2rem">No data for this dimension.</p>';
			return;
		}

		d3.treemap<any>().size([width, height]).padding(3).round(true)(root);

		const maxVal = d3.max(root.leaves(), (d: any) => d.value) || 1;
		const color = d3.scaleSequential([0, maxVal], d3.interpolateRgb('#0a2a0a', '#1a8a3a'));
		const leaves = root.leaves();

		if (isNew) {
			container.innerHTML = '';
			svg = d3.select(container).append('svg') as any;
			svg!.attr('width', width).attr('height', height)
				.attr('role', 'img').attr('aria-label', `Treemap of releases by ${LABELS[dimension]}`);
		} else {
			svg!.attr('width', width).attr('height', height);
		}

		// Data join keyed by version
		const groups = svg!.selectAll<SVGGElement, any>('g.leaf')
			.data(leaves, (d: any) => d.data.version);

		// EXIT: fade out removed releases
		groups.exit()
			.transition().duration(DUR)
			.style('opacity', 0)
			.remove();

		// ENTER: new releases
		const enter = groups.enter().append('g').attr('class', 'leaf')
			.style('cursor', 'pointer')
			.style('opacity', 0)
			.attr('transform', (d: any) => `translate(${d.x0},${d.y0})`)
			.on('click', (_: any, d: any) => onselect(d.data.version));

		enter.append('clipPath').attr('id', (d: any) => `clip-${d.data.version.replace(/\./g, '-')}`)
			.append('rect');
		enter.append('rect').attr('class', 'cell').attr('rx', 4)
			.attr('stroke', '#2a7a4a').attr('stroke-width', 0.5).attr('stroke-opacity', 0.3);
		enter.append('text').attr('class', 'label').attr('x', 5).attr('y', 15)
			.attr('fill', '#5cbf7a').attr('font-size', '11px').attr('font-weight', '700').attr('font-family', 'var(--font-mono), monospace');
		enter.append('text').attr('class', 'value').attr('x', 5).attr('y', 28)
			.attr('fill', 'rgba(92,191,122,0.55)').attr('font-size', '10px').attr('font-family', 'var(--font-mono), monospace');
		enter.append('title');

		enter.transition().duration(DUR).style('opacity', 1);

		// MERGE: update all (enter + existing)
		const merged = enter.merge(groups);

		merged.transition().duration(DUR).ease(d3.easeCubicInOut)
			.attr('transform', (d: any) => `translate(${d.x0},${d.y0})`)
			.style('opacity', 1);

		merged.attr('clip-path', (d: any) => `url(#clip-${d.data.version.replace(/\./g, '-')})`);

		merged.select('clipPath rect')
			.transition().duration(DUR).ease(d3.easeCubicInOut)
			.attr('width', (d: any) => d.x1 - d.x0)
			.attr('height', (d: any) => d.y1 - d.y0);

		merged.select('rect.cell')
			.transition().duration(DUR).ease(d3.easeCubicInOut)
			.attr('width', (d: any) => d.x1 - d.x0)
			.attr('height', (d: any) => d.y1 - d.y0)
			.attr('fill', (d: any) => color(d.value));

		merged.select('text.label')
			.text((d: any) => `v${d.data.version}`);

		merged.select('text.value')
			.text((d: any) => String(d.data[dimension]));

		merged.select('title')
			.text((d: any) => `v${d.data.version}: ${d.data[dimension]} ${LABELS[dimension].toLowerCase()}`);
	}

	$effect(() => {
		changelog; dimension; container;
		draw();
	});
</script>

<svelte:window onresize={draw} />

<details class="treemap-wrap" open>
	<summary>
		<span class="treemap-title">Release treemap</span>
		<select class="dim-select" bind:value={dimension} onclick={(e) => e.stopPropagation()}>
			{#each Object.entries(LABELS) as [key, label]}
				<option value={key}>{label}</option>
			{/each}
		</select>
	</summary>
	<div class="treemap-container" bind:this={container}></div>
</details>

<style>
	.treemap-wrap { border-bottom: 1px solid var(--border); background: var(--bg-secondary); }
	summary {
		display: flex; align-items: center; gap: 0.75rem;
		padding: 0.6rem 1rem; cursor: pointer; list-style: none;
	}
	summary::-webkit-details-marker { display: none; }
	summary::before {
		content: '▶'; font-size: 0.78rem; color: var(--accent);
		transition: transform 0.15s; flex-shrink: 0;
	}
	.treemap-wrap[open] > summary::before { transform: rotate(90deg); }
	.treemap-title { font-size: 0.95rem; font-weight: 700; color: var(--text); }
	.dim-select {
		font-family: var(--font); font-size: 0.75rem; padding: 0.2rem 0.5rem;
		background: var(--bg-tertiary); color: var(--text); border: 1px solid var(--border);
		border-radius: var(--radius); cursor: pointer; margin-left: auto;
	}
	.dim-select:focus { outline: none; border-color: var(--accent); }
	.treemap-container { padding: 0.5rem 1rem 1rem; overflow: hidden; width: 80%; margin: 0 auto; }
</style>
