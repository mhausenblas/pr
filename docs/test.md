# Testing

Panta Rhei uses [Vitest](https://vitest.dev/) for unit and integration tests and [Playwright](https://playwright.dev/) for end-to-end tests.

## Prerequisites

```bash
./setup.sh          # installs all dependencies including test tooling
npx playwright install chromium   # needed once for e2e tests
```

## Running Tests

| Command | What it does |
|---------|-------------|
| `npm test` | Run unit + integration tests (single run) |
| `npm run test:watch` | Run tests in watch mode (re-runs on file changes) |
| `npm run test:e2e` | Run Playwright e2e tests (builds the app first) |
| `npm run test:all` | Run everything — unit, integration, and e2e |

## Test Structure

```
src/
├── lib/
│   ├── config.test.ts          # localStorage config load/save
│   ├── types.test.ts           # exported constants and type contracts
│   └── utils.test.ts           # parseRepoUrl, extractRefs, formatRefs,
│                                  extractVersions, slugify, autoLinkRefs
└── routes/api/
    ├── changelog/changelog.test.ts   # /api/changelog endpoint
    ├── chat/chat.test.ts             # /api/chat endpoint (all LLM providers)
    └── enrich/enrich.test.ts         # /api/enrich endpoint
e2e/
└── app.test.ts                 # landing page, navigation, chat page, settings
```

## Unit Tests (`src/lib/*.test.ts`)

Pure function tests with no network calls. Cover:

- **config.ts** — `loadConfig`, `saveConfig`, `loadSourceConfig`, `saveSourceConfig`, SSR fallback (no `localStorage`), invalid JSON handling.
- **types.ts** — `EXAMPLE_REPOS` shape validation, `DEFAULT_MODELS` completeness, `PROVIDER_LABELS`, type shape contracts for `LLMConfig`, `SourceConfig`, `ChatMessage`, `RepoInfo`.
- **utils.ts** — URL parsing for GitHub/GitLab/Codeberg, PR/issue reference extraction and formatting, version extraction and sorting, slug generation, auto-linking of `#ref` patterns.

## Integration Tests (`src/routes/api/**/*.test.ts`)

Test the SvelteKit API route handlers with mocked `fetch`. Each test dynamically imports the route module after setting up mocks, so upstream APIs are never called.

- **changelog** — Missing/invalid URL (400), root `CHANGELOG.md` discovery, GitHub releases fallback, 404 when nothing found, 100k truncation, token forwarding.
- **chat** — Empty messages (400), unknown provider (400), OpenAI/Claude/Gemini/local provider calls with correct headers and body format, `baseUrl` handling for local LLMs, 502 on upstream failure, system prompt content.
- **enrich** — Missing fields (400), non-GitHub passthrough, PR detail fetching, issue fallback, 20-ref rate limit cap, token auth, graceful error handling, body truncation to 2000 chars.

## End-to-End Tests (`e2e/app.test.ts`)

Playwright tests that build the app and run against the preview server. Cover:

- **Landing page** — Hero rendering, URL form validation, submit button state, example repo cards, settings and source modals (open/close via button and Escape key).
- **Navigation** — Form submission navigates to `/chat`, example card click navigates to `/chat`.
- **Chat page** — Loading state, title bar branding, back navigation, provider display, about modal.
- **Settings persistence** — LLM provider choice survives page reload via `localStorage`.

## Writing New Tests

- Unit/integration tests go in the same directory as the source file, named `*.test.ts`.
- E2e tests go in the `e2e/` directory.
- Integration tests should use `vi.resetModules()` + dynamic `import()` to allow per-test `fetch` mocking.
