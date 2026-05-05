# Panta Rhei: Architecture

## System Overview

Panta Rhei (PR) is a SvelteKit application that fetches changelogs from GitHub/GitLab repositories and lets users query them interactively via LLM-powered natural language processing.

### High-Level Architecture

```mermaid
graph TB
    subgraph Browser["Browser (Client)"]
        LP["Landing Page<br/><small>+page.svelte</small>"]
        CP["Chat Page<br/><small>chat/+page.svelte</small>"]
        TL["Release Timeline<br/><small>Timeline.svelte</small>"]
        Settings["Settings Modal<br/><small>Settings.svelte</small>"]
        MD["Markdown Renderer<br/><small>marked</small>"]
    end

    subgraph Server["SvelteKit Server"]
        CL_API["/api/changelog<br/><small>GET ?url=...</small>"]
        EN_API["/api/enrich<br/><small>POST</small>"]
        CHAT_API["/api/chat<br/><small>POST</small>"]
    end

    subgraph Sources["Changelog Sources"]
        GH_RAW["GitHub Raw Content<br/><small>raw.githubusercontent.com</small>"]
        GH_API["GitHub API<br/><small>api.github.com</small>"]
        GL_API["GitLab API<br/><small>gitlab.com/api/v4</small>"]
    end

    subgraph LLM["LLM Providers"]
        BR["Amazon Bedrock<br/><small>Converse API</small>"]
        CL["Claude<br/><small>Anthropic API</small>"]
        OA["OpenAI<br/><small>Chat Completions</small>"]
        GE["Gemini<br/><small>Google AI API</small>"]
        LO["Local LLM<br/><small>OpenAI-compatible</small>"]
    end

    LP -->|"select repo"| CP
    CP -->|"fetch changelog"| CL_API
    CP -->|"enrich refs"| EN_API
    CP -->|"send question"| CHAT_API
    CP --- TL
    CP --- Settings
    CP --- MD

    CL_API -->|"1. CHANGELOG dir"| GH_API
    CL_API -->|"2. Root files"| GH_RAW
    CL_API -->|"3. Releases API"| GH_API
    CL_API -->|"GitLab repos"| GL_API

    EN_API -->|"PR/issue details"| GH_API

    CHAT_API -->|"default"| BR
    CHAT_API --> CL
    CHAT_API --> OA
    CHAT_API --> GE
    CHAT_API --> LO

    style BR fill:#6c63ff,color:#fff
    style Browser fill:#1a1d27,color:#e4e6eb
    style Server fill:#252836,color:#e4e6eb
```

### Request Flow

```
User → Landing Page → Chat Page → /api/changelog → GitHub/GitLab/Codeberg
                          │                              ↓
                          │                     Changelog content
                          │                              ↓
                          ├──── /api/enrich ──→ GitHub API (PR/issue details)
                          │                              ↓
                          │                     Enriched changelog
                          │                              ↓
                          │              Release Timeline (parsed dates)
                          │                              ↓
                          ├──── /api/chat ──→ LLM Provider (Bedrock/Claude/OpenAI/Gemini/Local)
                          │                              ↓
                          │                        LLM response
                          │                              ↓
                          ←── marked renderer ← auto-link refs ← collapsible sections ← TOC
```

## Components

### Client-Side

| Component | File | Purpose |
|---|---|---|
| **Landing Page** | `src/routes/+page.svelte` | Repository URL input, project cards with logos and descriptions |
| **Chat Page** | `src/routes/chat/+page.svelte` | Interactive chat UI, TOC sidebar, version diff picker, collapsible sections, Rendered/Raw toggle |
| **Release Timeline** | `src/lib/components/Timeline.svelte` | Visual timeline of releases parsed from changelog; click a release to query it |
| **Settings Modal** | `src/lib/components/Settings.svelte` | LLM provider selection, API key input, model/region configuration |
| **Types & Constants** | `src/lib/types.ts` | Shared TypeScript types, example repos, example prompts, default models |
| **Root Layout** | `src/routes/+layout.svelte` | Global CSS import, font loading |
| **Global Styles** | `src/app.css` | Dark theme variables, animated water background, base element styles |

### Server-Side (API Routes)

| Route | File | Purpose |
|---|---|---|
| **GET /api/changelog** | `src/routes/api/changelog/+server.ts` | Discovers and fetches changelogs from GitHub/GitLab/Codeberg |
| **POST /api/enrich** | `src/routes/api/enrich/+server.ts` | Fetches PR/issue details from GitHub for referenced `#1234` numbers |
| **POST /api/chat** | `src/routes/api/chat/+server.ts` | Routes user queries to the configured LLM provider |

### Changelog Discovery Strategy

The `/api/changelog` endpoint uses a prioritized discovery strategy:

1. **CHANGELOG directory**: checks `CHANGELOG/` via the GitHub Contents API, fetches the 3 most recent versioned `.md` files sorted by version number (handles repos like Kubernetes)
2. **Root-level files**: tries `CHANGELOG.md`, `CHANGES.md`, `HISTORY.md`, `changelog.md`, `CHANGELOG.rst` from raw content; skips stub files under 200 characters
3. **Releases API**: falls back to the GitHub/GitLab Releases API, fetching the 20 most recent releases and formatting them as markdown

Content is truncated to 100K characters to stay within LLM context limits. Per-file changelogs from directories are capped at 30K characters each.

### LLM Provider Routing

The `/api/chat` endpoint constructs a system prompt containing the full changelog and routes to the configured provider:

| Provider | API | Auth | Default Model |
|---|---|---|---|
| **Amazon Bedrock** (default) | AWS SDK Converse API | Ambient AWS credentials | `eu.anthropic.claude-sonnet-4-6` |
| **Claude** | Anthropic Messages API | API key | `claude-sonnet-4-20250514` |
| **OpenAI** | Chat Completions API | API key | `gpt-4o` |
| **Gemini** | Google GenerativeAI API | API key | `gemini-pro` |
| **Local LLM** | OpenAI-compatible API | None | `llama3` |

The system prompt instructs the LLM to:
- Write natural language prose grouped by component/feature
- Include 🔗 links to PRs, issues, and commits
- Support filtering by time period, component, change type, or keyword

### Client-Side Processing

After receiving the LLM response, the chat page:

1. **Auto-links** bare `#1234` references to GitHub PR URLs
2. **Renders markdown** via `marked` with a custom renderer that opens all links in new tabs
3. **Wraps headings** in collapsible `<details>` elements
4. **Extracts a TOC** from headings for the sidebar navigation

### Release Timeline

When the changelog is loaded, the `Timeline` component parses version headers with dates (e.g. `## v1.2.3 ... (2025-01-15)`) and renders a horizontal timeline strip between the header and the chat area. Each release appears as a dot positioned proportionally by date. Hovering shows the version and date; clicking a release sends a pre-filled question ("What changed in version X.Y.Z?") to the LLM. The timeline only renders when at least 2 dated releases are found.

### Changelog Enrichment

After the changelog is fetched, the chat page fires a background request to `/api/enrich`, which extracts `#1234`-style references from the changelog text and fetches their titles, labels, and descriptions from the GitHub API (capped at 20 refs). The enriched PR/issue details are appended to the changelog context so the LLM can provide more informed answers.

## Dependencies

### Runtime

| Package | Version | Purpose |
|---|---|---|
| `@aws-sdk/client-bedrock-runtime` | ^3.1034.0 | Amazon Bedrock Converse API client |
| `marked` | ^18.0.2 | Markdown to HTML rendering |

### Dev / Framework

| Package | Version | Purpose |
|---|---|---|
| `@sveltejs/kit` | ^2.57.0 | Full-stack web framework |
| `svelte` | ^5.55.2 | UI component framework (runes mode) |
| `vite` | ^8.0.7 | Build tool and dev server |
| `typescript` | ^6.0.2 | Type checking |
| `svelte-check` | ^4.4.6 | Svelte-specific diagnostics |
| `@sveltejs/adapter-auto` | ^7.0.1 | Auto-detecting deployment adapter |
| `@sveltejs/vite-plugin-svelte` | ^7.0.0 | Svelte integration for Vite |

## Project Structure

```
panta-rhei/
├── src/
│   ├── app.html                         # Shell HTML with animated water background
│   ├── app.css                          # Global styles, CSS variables, water animation
│   ├── app.d.ts                         # SvelteKit type declarations
│   ├── lib/
│   │   ├── types.ts                     # Shared types, example repos, default models
│   │   └── components/
│   │       ├── Settings.svelte          # LLM provider configuration modal
│   │       └── Timeline.svelte          # Visual release timeline strip
│   └── routes/
│       ├── +layout.svelte               # Root layout, font imports
│       ├── +page.svelte                 # Landing page with repo cards
│       ├── chat/
│       │   └── +page.svelte             # Interactive chat interface
│       └── api/
│           ├── changelog/+server.ts     # Changelog discovery & fetching
│           ├── enrich/+server.ts        # PR/issue detail enrichment
│           └── chat/+server.ts          # LLM provider routing
├── docs/
│   ├── walkthrough.md                   # User walkthrough with screenshots
│   ├── architecture.md                  # This file
│   └── *.png                            # Screenshots
├── static/                              # Static assets
├── package.json
├── svelte.config.js
├── tsconfig.json
├── vite.config.ts
├── setup.sh                             # Install script
└── launch.sh                            # Dev server launcher
```
