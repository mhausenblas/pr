<script lang="ts">
	interface Release { version: string; date: Date; title: string; }
	interface Marker { pct: number; label: string; }

	let { changelog, onselect }: { changelog: string; onselect: (version: string) => void } = $props();

	function parseReleases(text: string): Release[] {
		const re = /##\s+v?(\d+\.\d+(?:\.\d+)?(?:-[a-zA-Z0-9.]+)?)([^\n]*?)\((\d{4}-\d{2}-\d{2})\)/gm;
		const seen = new Set<string>();
		const releases: Release[] = [];
		let m;
		while ((m = re.exec(text)) !== null) {
			if (seen.has(m[1])) continue;
			seen.add(m[1]);
			const title = m[2].replace(/^[\s—–\-:]+|[\s—–\-:]+$/g, '').trim();
			releases.push({ version: m[1], date: new Date(m[3]), title });
		}
		return releases.sort((a, b) => a.date.getTime() - b.date.getTime());
	}

	function buildMarkers(min: number, max: number): Marker[] {
		const span = max - min;
		if (span <= 0) return [];
		const DAY = 86400000;
		const spanDays = span / DAY;
		let step: 'week' | 'month' | 'year';
		if (spanDays <= 60) step = 'week';
		else if (spanDays <= 730) step = 'month';
		else step = 'year';

		const markers: Marker[] = [];
		const d = new Date(min);
		if (step === 'week') {
			d.setUTCDate(d.getUTCDate() + (7 - d.getUTCDay()) % 7);
			while (d.getTime() <= max) {
				const pct = ((d.getTime() - min) / span) * 100;
				if (pct > 2 && pct < 98) markers.push({ pct, label: `${d.getUTCDate()} ${d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}` });
				d.setUTCDate(d.getUTCDate() + 7);
			}
		} else if (step === 'month') {
			d.setUTCDate(1);
			d.setUTCMonth(d.getUTCMonth() + 1);
			while (d.getTime() <= max) {
				const pct = ((d.getTime() - min) / span) * 100;
				if (pct > 2 && pct < 98) markers.push({ pct, label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' }) });
				d.setUTCMonth(d.getUTCMonth() + 1);
			}
		} else {
			d.setUTCMonth(0, 1);
			d.setUTCFullYear(d.getUTCFullYear() + 1);
			while (d.getTime() <= max) {
				const pct = ((d.getTime() - min) / span) * 100;
				if (pct > 2 && pct < 98) markers.push({ pct, label: String(d.getUTCFullYear()) });
				d.setUTCFullYear(d.getUTCFullYear() + 1);
			}
		}
		return markers;
	}

	// Assign each release a tier (0–3) so nearby labels don't collide.
	// Greedy left-to-right: pick the lowest tier whose last label is far enough away.
	function assignTiers(rels: Release[], spanMs: number, minMs: number): number[] {
		if (!rels.length) return [];
		const MIN_PCT_GAP = 5; // minimum % gap before reusing a tier
		const tierLastPct: number[] = [];
		return rels.map(r => {
			const p = ((r.date.getTime() - minMs) / spanMs) * 100;
			for (let t = 0; t < tierLastPct.length; t++) {
				if (p - tierLastPct[t] >= MIN_PCT_GAP) {
					tierLastPct[t] = p;
					return t;
				}
			}
			const t = tierLastPct.length;
			tierLastPct.push(p);
			return t;
		});
	}

	let releases = $derived(parseReleases(changelog));
	let minT = $derived(releases.length ? releases[0].date.getTime() : 0);
	let maxT = $derived(releases.length ? releases[releases.length - 1].date.getTime() : 0);
	let span = $derived(maxT - minT || 1);
	let markers = $derived(buildMarkers(minT, maxT));
	let tiers = $derived(assignTiers(releases, span, minT));
	let maxTier = $derived(tiers.length ? Math.max(...tiers) : 0);

	const TIER_HEIGHT = 18; // px per tier
	const LABEL_TEXT_H = 10; // approx label text height
	let labelAreaHeight = $derived((maxTier + 1) * TIER_HEIGHT);
	let dotY = $derived(labelAreaHeight + 8); // center of dot line

	function pct(r: Release): number {
		return ((r.date.getTime() - minT) / span) * 100;
	}

	function fmt(d: Date): string {
		return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
	}

	let hovered: Release | null = $state(null);
</script>

{#if releases.length >= 2}
<details class="timeline" open>
	<summary>
		<span class="release-count">{releases.length} releases</span>
		<span class="range">{fmt(releases[0].date)} — {fmt(releases[releases.length - 1].date)}</span>
	</summary>
	<div class="track" style="height:{dotY + 24}px">
		<!-- dotted connector lines + labels -->
		{#each releases as r, i}
			{@const x = pct(r)}
			{@const labelTop = (maxTier - tiers[i]) * TIER_HEIGHT}
			{@const connTop = labelTop + LABEL_TEXT_H}
			<span class="version-label" style="left:{x}%; top:{labelTop}px">{r.version}</span>
			<div class="connector" style="left:{x}%; top:{connTop}px; height:{dotY - connTop}px"></div>
		{/each}

		<!-- dot line -->
		<div class="line" style="top:{dotY}px"></div>

		<!-- time markers -->
		{#each markers as m}
			<div class="marker-tick" style="left:{m.pct}%; top:{dotY}px"></div>
			<span class="marker-label" style="left:{m.pct}%; top:{dotY + 10}px">{m.label}</span>
		{/each}

		<!-- dots -->
		{#each releases as r}
			<button
				class="dot"
				style="left:{pct(r)}%; top:{dotY}px"
				onclick={() => onselect(r.version)}
				onmouseenter={() => (hovered = r)}
				onmouseleave={() => (hovered = null)}
				aria-label="Version {r.version} released {r.date.toISOString().slice(0,10)}"
			></button>
		{/each}

		{#if hovered}
			<div class="tip" style="left:{pct(hovered)}%; top:{dotY + 14}px">
				<strong>v{hovered.version}</strong>{#if hovered.title}<br/>{hovered.title}{/if}<br/><span class="tip-date">{fmt(hovered.date)}</span>
			</div>
		{/if}
	</div>
</details>
{/if}

<style>
	.timeline { border-bottom: 1px solid var(--border); background: var(--bg-secondary); }
	summary {
		display: flex; align-items: baseline; gap: 0.75rem;
		padding: 0.6rem 1rem; cursor: pointer; list-style: none;
	}
	summary::-webkit-details-marker { display: none; }
	summary::before {
		content: '▶'; font-size: 0.78rem; color: var(--accent);
		transition: transform 0.15s; flex-shrink: 0; align-self: center;
	}
	.timeline[open] > summary::before { transform: rotate(90deg); }
	.release-count { font-size: 0.95rem; font-weight: 700; color: var(--text); }
	.range { font-size: 0.7rem; color: var(--text-muted); }
	.track { position: relative; margin: 0 2rem 16px; }
	.line {
		position: absolute; left: 0; right: 0; height: 3px;
		background: var(--border); border-radius: 2px;
	}
	.connector {
		position: absolute; width: 0; transform: translateX(-0.5px);
		border-left: 1px dotted var(--accent); opacity: 0.4;
	}
	.version-label {
		position: absolute; transform: translateX(-50%);
		font-size: 0.6rem; color: var(--accent); white-space: nowrap;
		pointer-events: none; text-align: center; line-height: 1;
	}
	.marker-tick {
		position: absolute; width: 1px; height: 14px;
		background: var(--text-muted); opacity: 0.3; transform: translate(-50%, -50%);
	}
	.marker-label {
		position: absolute; transform: translateX(-50%);
		font-size: 0.6rem; color: var(--text-muted); white-space: nowrap;
	}
	.dot {
		position: absolute; width: 14px; height: 14px; z-index: 1;
		background: var(--accent); border: 2px solid var(--bg-secondary); border-radius: 50%;
		transform: translate(-50%, -50%); cursor: pointer; padding: 0;
		transition: transform 0.15s, background 0.15s;
		box-shadow: 0 0 4px rgba(108,99,255,0.4);
	}
	.dot:hover { transform: translate(-50%, -50%) scale(1.5); background: white; box-shadow: 0 0 8px rgba(108,99,255,0.6); }
	.tip {
		position: absolute; transform: translateX(-50%); z-index: 2;
		background: var(--bg-secondary); border: 1px solid var(--border);
		border-radius: 6px; padding: 0.25rem 0.5rem; font-size: 0.7rem;
		white-space: nowrap; pointer-events: none; text-align: center;
		color: var(--text);
	}
	.tip-date { color: var(--text-muted); }
</style>
